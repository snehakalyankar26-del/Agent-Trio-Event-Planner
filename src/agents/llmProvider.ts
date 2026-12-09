export interface LLMCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  temperature?: number;
}

export interface LLMProvider {
  readonly name: string;
  completeJson(req: LLMCompletionRequest): Promise<unknown>;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 2;

/**
 * Extracts and parses a JSON payload from raw LLM text (handling optional code fences).
 */
export function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as unknown;
    }
    throw new Error('LLM returned malformed JSON output.');
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a fetch call with timeout and exponential backoff retry.
 */
async function fetchJsonWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<unknown> {
  let lastError: Error = new Error('LLM request failed.');

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
          await sleep(400 * 2 ** attempt);
          continue;
        }
        throw new Error(`LLM upstream returned HTTP ${response.status}.`);
      }

      return (await response.json()) as unknown;
    } catch (error) {
      clearTimeout(timer);
      const isAbort = error instanceof Error && error.name === 'AbortError';
      lastError = isAbort
        ? new Error(`LLM request timed out after ${timeoutMs}ms.`)
        : error instanceof Error
          ? error
          : new Error('Unknown LLM network error.');

      if (attempt < MAX_RETRIES) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
    }
  }

  throw lastError;
}

/**
 * Creates a Google Gemini REST API provider (API key passed in header, never query string).
 */
export function createGeminiProvider(
  apiKey: string,
  model: string = 'gemini-2.5-flash',
): LLMProvider {
  return {
    name: `gemini:${model}`,
    async completeJson(req: LLMCompletionRequest): Promise<unknown> {
      const safeModel = encodeURIComponent(model);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;

      const payload = (await fetchJsonWithRetry(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: req.systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: req.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: req.temperature ?? 0.3,
            maxOutputTokens: req.maxTokens,
            responseMimeType: 'application/json',
          },
        }),
      })) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('Gemini returned an empty completion.');
      }
      return extractJsonPayload(text);
    },
  };
}

/**
 * Creates an Anthropic Messages API provider.
 */
export function createAnthropicProvider(
  apiKey: string,
  model: string = 'claude-3-5-haiku-latest',
): LLMProvider {
  return {
    name: `anthropic:${model}`,
    async completeJson(req: LLMCompletionRequest): Promise<unknown> {
      const payload = (await fetchJsonWithRetry('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens,
          temperature: req.temperature ?? 0.3,
          system: req.systemPrompt,
          messages: [{ role: 'user', content: req.userPrompt }],
        }),
      })) as {
        content?: Array<{ type?: string; text?: string }>;
      };

      const text = payload.content?.find((c) => c.type === 'text')?.text;
      if (!text) {
        throw new Error('Anthropic returned an empty completion.');
      }
      return extractJsonPayload(text);
    },
  };
}

/**
 * Creates an OpenAI-compatible Chat Completions JSON provider.
 */
export function createOpenAIProvider(apiKey: string, model: string = 'gpt-4o-mini'): LLMProvider {
  return {
    name: `openai:${model}`,
    async completeJson(req: LLMCompletionRequest): Promise<unknown> {
      const payload = (await fetchJsonWithRetry('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens,
          temperature: req.temperature ?? 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: req.systemPrompt },
            { role: 'user', content: req.userPrompt },
          ],
        }),
      })) as {
        choices?: Array<{ message?: { content?: string } }>;
      };

      const text = payload.choices?.[0]?.message?.content;
      if (!text) {
        throw new Error('OpenAI returned an empty completion.');
      }
      return extractJsonPayload(text);
    },
  };
}

/**
 * Instantiates an LLMProvider from server-side environment variables, or null for demo mode.
 */
export function createProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): LLMProvider | null {
  const apiKey = env.LLM_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_api_key_here') {
    return null;
  }

  const explicitProvider = env.LLM_PROVIDER?.trim().toLowerCase();
  const model = env.LLM_MODEL?.trim();

  if (explicitProvider === 'anthropic' || model?.toLowerCase().startsWith('claude')) {
    return createAnthropicProvider(apiKey, model || 'claude-3-5-haiku-latest');
  }
  if (explicitProvider === 'openai' || model?.toLowerCase().startsWith('gpt')) {
    return createOpenAIProvider(apiKey, model || 'gpt-4o-mini');
  }
  return createGeminiProvider(apiKey, model || 'gemini-2.5-flash');
}

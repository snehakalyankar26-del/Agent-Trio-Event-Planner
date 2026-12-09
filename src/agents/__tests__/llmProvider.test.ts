import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAnthropicProvider,
  createGeminiProvider,
  createOpenAIProvider,
  createProviderFromEnv,
} from '../llmProvider';

describe('LLM Providers (Gemini, Anthropic, OpenAI)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls Gemini API with x-goog-api-key header and parses JSON response', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"summary":"ok"}' }] } }],
        }),
        { status: 200 },
      ),
    );

    const gemini = createGeminiProvider('gemini-secret', 'gemini-2.5-flash');
    const result = await gemini.completeJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxTokens: 500,
    });

    expect(result).toEqual({ summary: 'ok' });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(typeof url === 'string' ? url : '').not.toContain('gemini-secret');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('gemini-secret');
  });

  it('retries on 429 rate-limit and succeeds for Anthropic provider', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"approved":true}' }],
          }),
          { status: 200 },
        ),
      );

    const anthropic = createAnthropicProvider('anth-secret');
    const res = await anthropic.completeJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxTokens: 400,
    });

    expect(res).toEqual({ approved: true });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('parses OpenAI response and throws cleanly on non-retryable 400 error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"stepId":"step-1"}' } }],
        }),
        { status: 200 },
      ),
    );

    const openai = createOpenAIProvider('oa-secret');
    expect(
      await openai.completeJson({ systemPrompt: 's', userPrompt: 'u', maxTokens: 300 }),
    ).toEqual({ stepId: 'step-1' });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('bad request', { status: 400 }));
    await expect(
      openai.completeJson({ systemPrompt: 's', userPrompt: 'u', maxTokens: 300 }),
    ).rejects.toThrow(/HTTP 400/);
  });

  it('auto-detects provider from model name when LLM_PROVIDER is omitted', () => {
    expect(
      createProviderFromEnv({ LLM_API_KEY: 'k', LLM_MODEL: 'claude-3-5-sonnet' })?.name,
    ).toContain('anthropic');
    expect(createProviderFromEnv({ LLM_API_KEY: 'k', LLM_MODEL: 'gpt-4o-mini' })?.name).toContain(
      'openai',
    );
    expect(createProviderFromEnv({ LLM_API_KEY: 'your_api_key_here' })).toBeNull();
  });
});

import { createEventInputSchema, extractZodFieldErrors } from '../../src/lib/schemas';
import { createProviderFromEnv, type LLMProvider } from '../../src/agents/llmProvider';
import { runAgentTrio } from '../../src/agents/orchestrator';
import type { EventInput } from '../../src/types/event';
import { createRateLimiter, type RateLimiter } from './rateLimit';

const MAX_BODY_BYTES = 16 * 1024; // 16 KB limit

const DEFAULT_RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 12;
const DEFAULT_RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;
const defaultRateLimiter = createRateLimiter(DEFAULT_RATE_LIMIT_MAX, DEFAULT_RATE_LIMIT_WINDOW_MS);

export interface HandlerDependencies {
  rateLimiter?: RateLimiter;
  provider?: LLMProvider | null;
  referenceDate?: string;
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Resource-Policy': 'same-origin',
      ...extraHeaders,
    },
  });
}

function extractClientIp(request: Request): string {
  const nfIp = request.headers.get('x-nf-client-connection-ip');
  if (nfIp) return nfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0];
    if (first) return first.trim();
  }
  return 'unknown';
}

/**
 * Core request handler for /api/plan-event (testable with injected dependencies).
 */
export async function handlePlanEventRequest(
  request: Request,
  deps: HandlerDependencies = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed. Use POST.' }, { Allow: 'POST' });
  }

  const limiter = deps.rateLimiter ?? defaultRateLimiter;
  const clientIp = extractClientIp(request);
  const rateStatus = limiter.check(clientIp);
  if (!rateStatus.allowed) {
    return jsonResponse(
      429,
      { error: 'Too many planning requests. Please wait a moment and try again.' },
      {
        'Retry-After': String(rateStatus.retryAfterSeconds),
        'X-RateLimit-Remaining': '0',
      },
    );
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return jsonResponse(415, { error: 'Content-Type must be application/json.' });
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader && Number(contentLengthHeader) > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: 'Request payload exceeds 16 KB limit.' });
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse(400, { error: 'Unable to read request body.' });
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: 'Request payload exceeds 16 KB limit.' });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText) as unknown;
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const schema = createEventInputSchema(deps.referenceDate);
  const validation = schema.safeParse(parsedJson);
  if (!validation.success) {
    const fieldErrors = extractZodFieldErrors(validation.error);
    return jsonResponse(400, {
      error: 'Validation failed. Please check your event details.',
      fieldErrors,
    });
  }

  const cleanInput: EventInput = {
    eventType: validation.data.eventType,
    date: validation.data.date,
    budget: validation.data.budget,
    guests: validation.data.guests,
    venueType: validation.data.venueType || undefined,
    startTime: validation.data.startTime || undefined,
    specialNotes: validation.data.specialNotes || undefined,
  };

  try {
    const provider =
      deps.provider !== undefined ? deps.provider : createProviderFromEnv(process.env);
    const plan = await runAgentTrio(cleanInput, {
      provider,
      referenceDate: deps.referenceDate,
    });

    return jsonResponse(200, { plan }, { 'X-RateLimit-Remaining': String(rateStatus.remaining) });
  } catch (error) {
    // Detailed diagnostics stay server-side only; client receives a generic safe message
    console.error('[plan-event] Orchestration failed:', error);
    return jsonResponse(500, {
      error: 'Unable to generate your event plan right now. Please try again.',
    });
  }
}

export default async function handler(request: Request): Promise<Response> {
  return handlePlanEventRequest(request);
}

import { describe, expect, it, vi } from 'vitest';
import handler, { handlePlanEventRequest } from '../plan-event';
import { createRateLimiter } from '../rateLimit';
import type { LLMProvider } from '../../../src/agents/llmProvider';

const REF_TODAY = '2026-12-09';

function makeRequest(
  body: unknown,
  options: { method?: string; contentType?: string; ip?: string } = {},
): Request {
  return new Request('https://example.netlify.app/api/plan-event', {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': options.contentType ?? 'application/json',
      'x-nf-client-connection-ip': options.ip ?? '203.0.113.10',
    },
    body:
      options.method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Netlify Serverless Function: plan-event', () => {
  it('rejects non-POST methods, wrong content-type, invalid JSON, and oversized payloads', async () => {
    const limiter = createRateLimiter(20, 60_000);

    const getRes = await handlePlanEventRequest(makeRequest({}, { method: 'GET' }), {
      rateLimiter: limiter,
      referenceDate: REF_TODAY,
    });
    expect(getRes.status).toBe(405);

    const wrongType = await handlePlanEventRequest(makeRequest({}, { contentType: 'text/plain' }), {
      rateLimiter: limiter,
      referenceDate: REF_TODAY,
    });
    expect(wrongType.status).toBe(415);

    const badJson = await handlePlanEventRequest(makeRequest('{broken json'), {
      rateLimiter: limiter,
      referenceDate: REF_TODAY,
    });
    expect(badJson.status).toBe(400);

    const hugeNotes = 'x'.repeat(20_000);
    const oversized = await handlePlanEventRequest(
      makeRequest({
        eventType: 'Workshop',
        date: '2026-12-20',
        budget: 10000,
        guests: 20,
        specialNotes: hugeNotes,
      }),
      { rateLimiter: limiter, referenceDate: REF_TODAY },
    );
    expect(oversized.status).toBe(413);
  });

  it('validates event fields server-side and returns structured fieldErrors without stack traces', async () => {
    const limiter = createRateLimiter(20, 60_000);

    const res = await handlePlanEventRequest(
      makeRequest({
        eventType: 'Workshop',
        date: '2025-01-01',
        budget: -50,
        guests: 10001,
      }),
      { rateLimiter: limiter, referenceDate: REF_TODAY },
    );

    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string; fieldErrors: Record<string, string[]> };
    expect(data.fieldErrors.date).toBeDefined();
    expect(data.fieldErrors.budget).toBeDefined();
    expect(data.fieldErrors.guests).toBeDefined();
    expect(JSON.stringify(data)).not.toContain('at ');
  });

  it('enforces per-IP rate limiting and returns 429 with Retry-After', async () => {
    const limiter = createRateLimiter(2, 60_000);
    const validBody = {
      eventType: 'Birthday Party',
      date: '2026-12-20',
      budget: 15000,
      guests: 25,
    };

    const res1 = await handlePlanEventRequest(makeRequest(validBody, { ip: '198.51.100.5' }), {
      rateLimiter: limiter,
      provider: null,
      referenceDate: REF_TODAY,
    });
    expect(res1.status).toBe(200);

    const res2 = await handlePlanEventRequest(makeRequest(validBody, { ip: '198.51.100.5' }), {
      rateLimiter: limiter,
      provider: null,
      referenceDate: REF_TODAY,
    });
    expect(res2.status).toBe(200);

    const res3 = await handlePlanEventRequest(makeRequest(validBody, { ip: '198.51.100.5' }), {
      rateLimiter: limiter,
      provider: null,
      referenceDate: REF_TODAY,
    });
    expect(res3.status).toBe(429);
    expect(res3.headers.get('Retry-After')).toBeTruthy();
  });

  it('never leaks LLM API keys in responses even when provider fails', async () => {
    const secretKey = 'SUPER_SECRET_TEST_KEY_DO_NOT_LEAK';
    const limiter = createRateLimiter(10, 60_000);

    const leakyProvider: LLMProvider = {
      name: 'test-provider',
      completeJson: vi
        .fn<LLMProvider['completeJson']>()
        .mockRejectedValue(new Error(`Upstream error with ${secretKey}`)),
    };

    const res = await handlePlanEventRequest(
      makeRequest({
        eventType: 'Workshop',
        date: '2026-12-20',
        budget: 30000,
        guests: 60,
      }),
      {
        rateLimiter: limiter,
        provider: leakyProvider,
        referenceDate: REF_TODAY,
      },
    );

    const text = await res.text();
    expect(res.status).toBe(200); // Graceful fallback to deterministic demo engine
    expect(text).not.toContain(secretKey);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
  });

  it('rejects oversized Content-Length header, prunes expired rate-limit buckets, and runs default handler', async () => {
    const oversizedHeaderReq = new Request('https://example.netlify.app/api/plan-event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': '50000',
        'x-forwarded-for': '198.51.100.99, 10.0.0.1',
      },
      body: JSON.stringify({ eventType: 'Workshop', date: '2026-12-20', budget: 1000, guests: 10 }),
    });

    const res413 = await handlePlanEventRequest(oversizedHeaderReq, {
      rateLimiter: createRateLimiter(10, 60_000),
      referenceDate: REF_TODAY,
    });
    expect(res413.status).toBe(413);

    // Exercise rate limiter pruning (>500 expired buckets) and reset
    const limiter = createRateLimiter(5, 1000);
    for (let i = 0; i < 510; i += 1) {
      limiter.check(`10.0.${Math.floor(i / 255)}.${i % 255}`, 1000);
    }
    expect(limiter.check('10.1.1.1', 3000).allowed).toBe(true);
    limiter.reset();
    expect(limiter.check('10.0.0.1', 3000).remaining).toBe(4);

    // Default Netlify export handler
    const futureReq = new Request('https://example.netlify.app/api/plan-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.50' },
      body: JSON.stringify({
        eventType: 'Workshop',
        date: '2099-12-25',
        budget: 25000,
        guests: 40,
      }),
    });
    const handlerRes = await handler(futureReq);
    expect(handlerRes.status).toBe(200);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, buildUrl, formatApiError, isForbidden } from './client';

function stubFetch(status: number, body: string, headers: Record<string, string> = {}) {
  const spy = vi.fn(async () => new Response(body, { status, headers }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

describe('api client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('prefixes gateway paths with /api and sends the tenant header', async () => {
    const spy = stubFetch(200, '{"ok":true}');
    const out = await api<{ ok: boolean }>('/v1/usage', { tenant: 'TEN-100001' });
    expect(out.ok).toBe(true);
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/usage');
    expect((init.headers as Record<string, string>)['X-Tenant-Id']).toBe('TEN-100001');
    expect(init.method).toBe('GET');
  });

  it('sends a JSON body with POST and the content type', async () => {
    const spy = stubFetch(200, '{}');
    await api('/v1/completions', { method: 'POST', body: { prompt: 'x' }, tenant: 'TEN-100002' });
    const [, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"prompt":"x"}');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('calls root paths unchanged when root is set', async () => {
    const spy = stubFetch(200, '{}');
    await api('/openapi.json', { root: true });
    expect((spy.mock.calls[0] as unknown as [string])[0]).toBe('/openapi.json');
    expect(buildUrl('/docs', true)).toBe('/docs');
  });

  it('turns the {code, message} error envelope into ApiError', async () => {
    stubFetch(429, '{"code":"TENANT_TOKEN_BUDGET_EXCEEDED","message":"budget would be exceeded"}');
    const err = await api('/v1/completions', { method: 'POST', body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(429);
    expect((err as ApiError).code).toBe('TENANT_TOKEN_BUDGET_EXCEEDED');
    expect(formatApiError(err)).toContain('TENANT_TOKEN_BUDGET_EXCEEDED (HTTP 429)');
  });

  it('uses a generic code when the error body is not JSON', async () => {
    stubFetch(502, '<html>bad gateway</html>', {});
    const err = (await api('/v1/usage').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('http_error');
    expect(err.message).toBe('Request failed');
  });

  it('returns null for an empty successful body', async () => {
    stubFetch(200, '');
    expect(await api('/health/live')).toBeNull();
  });

  it('recognises 403 and formats other errors', () => {
    expect(isForbidden(new ApiError(403, 'TENANT_UNKNOWN', 'no'))).toBe(true);
    expect(isForbidden(new ApiError(429, 'x', 'no'))).toBe(false);
    expect(formatApiError(new Error('plain'))).toBe('plain');
    expect(formatApiError('other')).toBe('Request failed');
  });
});

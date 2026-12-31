import type { ErrorEnvelope } from './types';

/** The browser only calls this origin. Vite (dev and preview) forwards /api to the gateway API. */
export const API_PREFIX = '/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  /** Tenant for the X-Tenant-Id header (the platform edge layer sets it in production). */
  tenant?: string;
  /** Call the path as given (for /openapi.json and /docs) instead of under /api. */
  root?: boolean;
}

/** Builds the URL for a gateway path such as /v1/usage. */
export function buildUrl(path: string, root = false): string {
  return root ? path : `${API_PREFIX}${path}`;
}

/** JSON request helper. Non-2xx responses throw ApiError carrying the {code, message} envelope. */
export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.tenant) headers['X-Tenant-Id'] = opts.tenant;
  const res = await fetch(buildUrl(path, opts.root), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const env = (data ?? {}) as Partial<ErrorEnvelope>;
    throw new ApiError(res.status, env.code ?? 'http_error', env.message ?? (res.statusText || 'Request failed'));
  }
  return data as T;
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiError) return `${err.code} (HTTP ${err.status}): ${err.message}`;
  if (err instanceof Error) return err.message;
  return 'Request failed';
}

export function isForbidden(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403;
}

// Minimal HTTP client for the future API provider. Base URL comes from VITE_API_BASE_URL only.
import { env } from '@/config/env';
import { apiEndpoints, type EndpointKey } from '@/config/apiEndpoints';

export class DataSourceNotConfiguredError extends Error {
  constructor(public readonly resource: string) {
    super(
      `The real-data source is selected (VITE_DATA_SOURCE=api) but "${resource}" has no endpoint configured. ` +
      'Set VITE_API_BASE_URL and the path in src/config/apiEndpoints.ts. Seed data is NOT substituted.',
    );
    this.name = 'DataSourceNotConfiguredError';
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); this.name = 'ApiError'; }
}

function resolve(key: EndpointKey, params?: Record<string, string>): string {
  const path = apiEndpoints[key];
  if (!env.apiBaseUrl || !path) throw new DataSourceNotConfiguredError(key);
  let p: string = path;
  Object.entries(params ?? {}).forEach(([k, v]) => { p = p.replace(`:${k}`, encodeURIComponent(v)); });
  return env.apiBaseUrl.replace(/\/$/, '') + '/' + p.replace(/^\//, '');
}

export async function apiRequest<T>(key: EndpointKey, opts: { params?: Record<string, string>; query?: Record<string, string | undefined>; method?: 'GET' | 'POST' | 'PUT' | 'PATCH'; body?: unknown } = {}): Promise<T> {
  const url = new URL(resolve(key, opts.params));
  Object.entries(opts.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== '') url.searchParams.set(k, v); });
  const res = await fetch(url.toString(), {
    method: opts.method ?? 'GET',
    headers: { Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'include',
  });
  if (!res.ok) throw new ApiError(res.status, `${key}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

// Single place that reads build-time environment variables. Nothing else touches import.meta.env.
export type DataSource = 'seed' | 'api';

const raw = import.meta.env;
const source = String(raw.VITE_DATA_SOURCE ?? 'seed').toLowerCase();

export const env = {
  dataSource: (source === 'api' ? 'api' : 'seed') as DataSource,
  apiBaseUrl: String(raw.VITE_API_BASE_URL ?? '').trim(),
  assistantApiUrl: String(raw.VITE_ASSISTANT_API_URL ?? '').trim(),
  seedLatencyMs: Number(raw.VITE_SEED_LATENCY_MS ?? 120) || 0,
};

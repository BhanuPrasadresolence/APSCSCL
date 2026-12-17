// Composition root for data access. The ONLY place that decides seed vs API.
import { env } from '@/config/env';
import type { DataProviders } from './providers/interfaces';
import { createSeedProvider } from './seed/seedProvider';
import { createApiProvider } from './api/apiProvider';

let instance: DataProviders | null = null;

export function getProviders(): DataProviders {
  if (!instance) instance = env.dataSource === 'api' ? createApiProvider() : createSeedProvider();
  return instance;
}

/** Test hook: inject a fake provider set. */
export function setProviders(p: DataProviders): void { instance = p; }

export type { DataProviders } from './providers/interfaces';

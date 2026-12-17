// Adapters translate raw API payloads (future PostgreSQL-backed services) into the app's domain types.
// Today they are identity mappings that only stamp provenance; when the real API contract is known,
// put the field mapping here — never in components or domain services.
import type { ProvId } from '@/types/domain';

/** Provenance id stamped on records that arrive from the live API. Register it in the provenance list. */
export const LIVE_PROV: ProvId = 'live-api';

export function stampLive<T extends object>(rows: T[]): (T & { prov: ProvId })[] {
  return rows.map((r) => ({ ...r, prov: (r as { prov?: ProvId }).prov ?? LIVE_PROV }));
}

/** Example of where a real mapping goes. Replace `any` with the API's DTO type when it exists. */
export const adapters = {
  district: (dto: any) => stampLive([dto])[0],
  godown: (dto: any) => stampLive([dto])[0],
};

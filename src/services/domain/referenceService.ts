// Reference data used everywhere (districts, mandals, periods, provenance registry).
import { getProviders } from '@/services/data';
import type { Cycle, District, Mandal, Period, Provenance } from '@/types/domain';

export interface ReferenceData {
  districts: District[];
  mandals: Mandal[];
  periods: Period[];
  cycles: Cycle[];
  provenance: Provenance[];
  districtById: Map<string, District>;
  mandalById: Map<string, Mandal>;
  provById: Map<string, Provenance>;
  currentPeriod: Period;
}

let pending: Promise<ReferenceData> | null = null;

export function loadReferenceData(): Promise<ReferenceData> {
  if (!pending) {
    const p = getProviders();
    pending = Promise.all([p.master.getDistricts(), p.master.getMandals(), p.master.getPeriods(), p.master.getProvenance()])
      .then(([districts, mandals, { periods, cycles }, provenance]) => {
        const currentPeriod = periods.find((x) => x.current) ?? periods[0];
        if (!currentPeriod) throw new Error('No reporting periods available from the data source.');
        return {
          districts: [...districts].sort((a, b) => a.name.localeCompare(b.name)),
          mandals: [...mandals].sort((a, b) => a.name.localeCompare(b.name)),
          periods, cycles, provenance, currentPeriod,
          districtById: new Map(districts.map((d) => [d.id, d])),
          mandalById: new Map(mandals.map((m) => [m.id, m])),
          provById: new Map(provenance.map((x) => [x.id, x])),
        };
      })
      .catch((e) => { pending = null; throw e; });
  }
  return pending;
}

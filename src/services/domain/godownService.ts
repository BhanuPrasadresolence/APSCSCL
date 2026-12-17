// Godown-level joins and calculations (capacity, utilisation, free space).
import { getProviders } from '@/services/data';
import type { GeoFilter, GodownDetail, GodownFilters } from '@/types/domain';
import { indexBy, sumBy } from '@/utils/collections';
import { loadReferenceData } from './referenceService';

/** Utilisation % = held ÷ capacity × 100 (reference: "Held now 3,121 MT · 86%" uses usable capacity; the
 *  estate-level KPIs use total capacity — see utilisationPct vs usableUtilisationPct). */
export const utilisation = (heldMt: number, capacityMt: number) => (capacityMt > 0 ? (heldMt / capacityMt) * 100 : 0);

export function capacityStatusOf(pct: number): NonNullable<GodownFilters['capacityStatus']> {
  if (pct <= 0.0001) return 'empty';
  if (pct < 50) return 'under-50';
  if (pct <= 80) return '50-80';
  return 'over-80';
}
export const capacityStatusLabels: Record<NonNullable<GodownFilters['capacityStatus']>, string> = {
  empty: 'Empty', 'under-50': 'Below 50%', '50-80': '50–80%', 'over-80': 'Above 80%',
};

export async function loadGodownDetails(filters: GodownFilters = {}): Promise<GodownDetail[]> {
  const p = getProviders();
  const geo: GeoFilter = { districtId: filters.districtId, mandalId: filters.mandalId };
  const [ref, godowns, stock, rents, ht, conditions, sidings] = await Promise.all([
    loadReferenceData(),
    p.godowns.getGodowns(filters),
    p.stock.getStockPositions(geo),
    p.storage.getRents(geo),
    p.storage.getHtRates(geo),
    p.godowns.getConditions(geo),
    p.godowns.getRailSidings(geo),
  ]);
  const stockBy = indexBy(stock, (s) => s.godownId);
  const rentBy = indexBy(rents, (s) => s.godownId);
  const htBy = indexBy(ht, (s) => s.godownId);
  const condBy = indexBy(conditions, (s) => s.godownId);
  const sidingBy = indexBy(sidings, (s) => s.godownId);
  let rows: GodownDetail[] = godowns.map((g) => {
    const heldMt = stockBy.get(g.id)?.heldMt ?? 0;
    return {
      ...g,
      heldMt,
      freeMt: Math.max(0, g.usableMt - heldMt),
      utilisationPct: utilisation(heldMt, g.capacityMt),
      rent: rentBy.get(g.id) ?? { godownId: g.id, basis: 'Not available', rentPerMtMonth: 0, annualRent: 0, prov: g.prov },
      ht: htBy.get(g.id) ?? { godownId: g.id, contractor: 'Not available', loadOutPerMt: 0, stackInPerMt: 0, receiveCmrPerMt: 0, wagonInPerMt: 0, wagonOutPerMt: 0, rateSource: 'Not available', prov: g.prov },
      condition: condBy.get(g.id) ?? { godownId: g.id, condition: 'Fair', lastInspected: '', roof: '—', flooring: '—', fumigationDue: false, prov: g.prov },
      siding: sidingBy.get(g.id) ?? { godownId: g.id, hasSiding: false, nearestRailheadKm: NaN, railheadName: '—', prov: g.prov },
      districtName: ref.districtById.get(g.districtId)?.name ?? 'Unknown district',
      mandalName: ref.mandalById.get(g.mandalId)?.name ?? 'Unknown mandal',
    };
  });
  if (filters.capacityStatus) rows = rows.filter((r) => capacityStatusOf(r.utilisationPct) === filters.capacityStatus);
  return rows;
}

export interface GodownSummary {
  count: number; operational: number; capacityMt: number; usableMt: number; heldMt: number; freeMt: number;
  hiredCapacityMt: number; ownedCapacityMt: number; utilisationPct: number; compartments: number;
}
export function summariseGodowns(rows: GodownDetail[]): GodownSummary {
  const capacityMt = sumBy(rows, (r) => r.capacityMt); const heldMt = sumBy(rows, (r) => r.heldMt);
  return {
    count: rows.length,
    operational: rows.filter((r) => r.status === 'Operational').length,
    capacityMt, usableMt: sumBy(rows, (r) => r.usableMt), heldMt, freeMt: sumBy(rows, (r) => r.freeMt),
    hiredCapacityMt: sumBy(rows.filter((r) => r.ownership === 'Hired'), (r) => r.capacityMt),
    ownedCapacityMt: sumBy(rows.filter((r) => r.ownership === 'Owned'), (r) => r.capacityMt),
    utilisationPct: utilisation(heldMt, capacityMt),
    compartments: sumBy(rows, (r) => r.compartments),
  };
}

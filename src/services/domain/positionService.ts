// District / mandal stock position: requirement, surplus-deficit, coverage and status.
// Formulas (from the reference):
//   requirement   = monthly target + buffer            (Inter-District: "Government target plus a contingency buffer")
//   buffer        = monthly target × buffer months
//   surplus/def.  = stock − requirement                (Overview: 4.28 − 3.10 = +1.18)
// Assumptions (docs/ASSUMPTIONS.md):
//   coverage days = stock ÷ (monthly target ÷ 30)
//   status band   = ±businessRules.statusBandMt around zero
import { businessRules } from '@/config/businessRules';
import { getProviders } from '@/services/data';
import type { DistrictMetrics, Period } from '@/types/domain';
import { groupBy, indexBy, sumBy } from '@/utils/collections';
import { loadGodownDetails, utilisation } from './godownService';
import { loadReferenceData } from './referenceService';

export type PositionStatus = 'Surplus' | 'Adequate' | 'Deficit';

export const requirementFor = (monthlyTargetMt: number, bufferMonths: number) => monthlyTargetMt * (1 + bufferMonths);
export const coverageDaysFor = (stockMt: number, monthlyTargetMt: number) => (monthlyTargetMt > 0 ? stockMt / (monthlyTargetMt / 30) : NaN);
export function statusFor(surplusMt: number, band = businessRules.statusBandMt): PositionStatus {
  if (surplusMt > band) return 'Surplus';
  if (surplusMt < -band) return 'Deficit';
  return 'Adequate';
}

export interface DistrictPosition {
  districtId: string; name: string; mapKey: string; region: string;
  stockMt: number; monthlyTargetMt: number; bufferMt: number; requirementMt: number; surplusMt: number;
  coverageDays: number; status: PositionStatus;
  capacityMt: number; heldNowMt: number; utilisationPct: number; godowns: number; operationalGodowns: number;
  hiredGodowns: number; ownedGodowns: number;
  millsOutputMt: number; acknowledgedMt: number; nonNfsaShare: number;
  metrics: DistrictMetrics | undefined;
  prev?: { stockMt: number; surplusMt: number; millsOutputMt: number; acknowledgedMt: number; status: PositionStatus };
  prov: string[];
}

export interface PositionResult {
  period: Period; previousPeriod?: Period; bufferMonths: number;
  rows: DistrictPosition[];
  totals: {
    stockMt: number; requirementMt: number; surplusMt: number; coverageDays: number; capacityMt: number; heldNowMt: number;
    utilisationPct: number; millsOutputMt: number; acknowledgedMt: number; monthlyTargetMt: number;
    surplus: number; adequate: number; deficit: number;
    prevStatusCounts?: { surplus: number; adequate: number; deficit: number };
    prevMillsOutputMt?: number; prevAcknowledgedMt?: number;
  };
  prov: string[];
}

export async function loadDistrictPositions(periodId: string, bufferMonths: number = businessRules.defaultBufferMonths): Promise<PositionResult> {
  const p = getProviders();
  const ref = await loadReferenceData();
  const period = ref.periods.find((x) => x.id === periodId) ?? ref.currentPeriod;
  // "vs last year" compares the same season one financial year earlier.
  const previousPeriod = ref.periods.find((x) => x.season === period.season && x.fy === prevFy(period.fy));
  const [snaps, prevSnaps, metrics, godowns] = await Promise.all([
    p.stock.getDistrictSnapshots(period.id),
    previousPeriod ? p.stock.getDistrictSnapshots(previousPeriod.id) : Promise.resolve([]),
    p.stock.getDistrictMetrics(),
    loadGodownDetails(),
  ]);
  if (!snaps.length) throw new Error(`No district snapshot for ${period.label}.`);
  const metricsBy = indexBy(metrics, (m) => m.districtId);
  const prevBy = indexBy(prevSnaps, (s) => s.districtId);
  const gBy = groupBy(godowns, (g) => g.districtId);

  const rows: DistrictPosition[] = snaps.map((s) => {
    const d = ref.districtById.get(s.districtId);
    const gs = gBy.get(s.districtId) ?? [];
    const bufferMt = s.monthlyAllocationMt * bufferMonths;
    const requirementMt = requirementFor(s.monthlyAllocationMt, bufferMonths);
    const surplusMt = s.stockMt - requirementMt;
    const capacityMt = sumBy(gs, (g) => g.capacityMt);
    const heldNowMt = sumBy(gs, (g) => g.heldMt);
    const prev = prevBy.get(s.districtId);
    const prevSurplus = prev ? prev.stockMt - requirementFor(prev.monthlyAllocationMt, bufferMonths) : NaN;
    return {
      districtId: s.districtId, name: d?.name ?? s.districtId, mapKey: d?.mapKey ?? '', region: d?.region ?? '',
      stockMt: s.stockMt, monthlyTargetMt: s.monthlyAllocationMt, bufferMt, requirementMt, surplusMt,
      coverageDays: coverageDaysFor(s.stockMt, s.monthlyAllocationMt), status: statusFor(surplusMt),
      capacityMt, heldNowMt, utilisationPct: utilisation(heldNowMt, capacityMt), godowns: gs.length,
      operationalGodowns: gs.filter((g) => g.status === 'Operational').length,
      hiredGodowns: gs.filter((g) => g.ownership === 'Hired').length, ownedGodowns: gs.filter((g) => g.ownership === 'Owned').length,
      millsOutputMt: s.millsOutputMt, acknowledgedMt: s.acknowledgedMt,
      nonNfsaShare: metricsBy.get(s.districtId)?.nonNfsaShare ?? NaN,
      metrics: metricsBy.get(s.districtId),
      prev: prev ? { stockMt: prev.stockMt, surplusMt: prevSurplus, millsOutputMt: prev.millsOutputMt, acknowledgedMt: prev.acknowledgedMt, status: statusFor(prevSurplus) } : undefined,
      prov: [...new Set([s.prov, d?.prov ?? '', ...(gs[0] ? [gs[0].prov] : [])].filter(Boolean))],
    };
  });

  const stockMt = sumBy(rows, (r) => r.stockMt); const monthlyTargetMt = sumBy(rows, (r) => r.monthlyTargetMt);
  const capacityMt = sumBy(rows, (r) => r.capacityMt); const heldNowMt = sumBy(rows, (r) => r.heldNowMt);
  const count = (st: PositionStatus, key: 'status' | 'prev' = 'status') => rows.filter((r) => (key === 'status' ? r.status : r.prev?.status) === st).length;
  const hasPrev = rows.some((r) => r.prev);
  return {
    period, previousPeriod, bufferMonths, rows,
    totals: {
      stockMt, requirementMt: sumBy(rows, (r) => r.requirementMt), surplusMt: sumBy(rows, (r) => r.surplusMt),
      coverageDays: coverageDaysFor(stockMt, monthlyTargetMt), capacityMt, heldNowMt, utilisationPct: utilisation(heldNowMt, capacityMt),
      millsOutputMt: sumBy(rows, (r) => r.millsOutputMt), acknowledgedMt: sumBy(rows, (r) => r.acknowledgedMt), monthlyTargetMt,
      surplus: count('Surplus'), adequate: count('Adequate'), deficit: count('Deficit'),
      prevStatusCounts: hasPrev ? { surplus: count('Surplus', 'prev'), adequate: count('Adequate', 'prev'), deficit: count('Deficit', 'prev') } : undefined,
      prevMillsOutputMt: hasPrev ? sumBy(rows, (r) => r.prev?.millsOutputMt ?? 0) : undefined,
      prevAcknowledgedMt: hasPrev ? sumBy(rows, (r) => r.prev?.acknowledgedMt ?? 0) : undefined,
    },
    prov: [...new Set(rows.flatMap((r) => r.prov))],
  };
}

function prevFy(fy: string): string {
  const [a] = fy.split('-').map(Number);
  return `${a - 1}-${String(a).slice(-2)}`;
}

/** Mandal view: stock and capacity aggregate from godowns. Allocation is held at district level only,
 *  so requirement / surplus are NOT shown per mandal (no figure is invented). */
export interface MandalPosition {
  mandalId: string; name: string; districtId: string; districtName: string;
  godowns: number; capacityMt: number; heldMt: number; freeMt: number; utilisationPct: number; prov: string[];
}
export async function loadMandalPositions(districtId?: string): Promise<MandalPosition[]> {
  const [ref, godowns] = await Promise.all([loadReferenceData(), loadGodownDetails({ districtId })]);
  const by = groupBy(godowns, (g) => g.mandalId);
  return ref.mandals.filter((m) => !districtId || m.districtId === districtId).map((m) => {
    const gs = by.get(m.id) ?? [];
    const capacityMt = sumBy(gs, (g) => g.capacityMt); const heldMt = sumBy(gs, (g) => g.heldMt);
    return { mandalId: m.id, name: m.name, districtId: m.districtId, districtName: ref.districtById.get(m.districtId)?.name ?? '', godowns: gs.length, capacityMt, heldMt, freeMt: sumBy(gs, (g) => g.freeMt), utilisationPct: utilisation(heldMt, capacityMt), prov: [m.prov, ...(gs[0] ? [gs[0].prov] : [])] };
  });
}

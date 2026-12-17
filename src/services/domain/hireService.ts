// Hire or De-hire: whether a district (or the state) needs more space, less, or a different location.
// Reference rule: answer = capacity after consolidation − peak requirement
//   (18,50,030 held → 14,92,767 after consolidation; 13,08,679 Mar peak requirement → "De-hire 1,84,088 MT").
// Godown economics (assumption — the reference shows the columns but not the formula):
//   cost per MT handled = (annual rent + annual throughput × (load-out + stack-in rate)) ÷ annual throughput
//   verdict / recommendation thresholds live in businessRules.godownEconomics.
import { businessRules } from '@/config/businessRules';
import type { GodownDetail } from '@/types/domain';
import { groupBy, median, sumBy } from '@/utils/collections';
import { loadRationalisation } from './rationalisationService';
import { loadSeasonalModel } from './seasonalService';
import { loadReferenceData } from './referenceService';

export type HireAnswer = 'Hire' | 'De-hire' | 'Hold';
export interface GodownEconomics {
  godown: GodownDetail; costPerMtHandled: number; vsMedianPct: number; verdict: 'Keep' | 'Review';
  recommendation: 'Keep' | 'Consolidate' | 'Swap'; reason: string;
}
export interface DistrictCapacityRow {
  districtId: string; name: string; requirementMt: number; heldMt: number; gapMt: number; hiredMt: number; godowns: number; utilisationPct: number; status: 'Surplus' | 'Deficit';
}
export interface HireResult {
  scopeName: string; answer: HireAnswer; answerMt: number; holdingMt: number; peakRequirementMt: number; peakMonth: string; afterConsolidationMt: number;
  kpis: { godowns: number; capacityMt: number; aboveRequirementPct: number; utilisationPct: number; districtsBelowNorm: number; districtsShort: number; shortMt: number; districtsOver: number; overMt: number; againstCeilingMt: number; hiredMt: number };
  lowestUtilised: { districtId: string; name: string; utilisationPct: number; godowns: number }[];
  economics: GodownEconomics[]; medianCostPerMt: number;
  districts: DistrictCapacityRow[];
  prov: string[];
}

export const costPerMtHandled = (g: GodownDetail) =>
  g.annualThroughputMt > 0 ? (g.rent.annualRent + g.annualThroughputMt * (g.ht.loadOutPerMt + g.ht.stackInPerMt)) / g.annualThroughputMt : NaN;

export async function loadHireDehire(districtId?: string): Promise<HireResult> {
  const [ref, rat, seasonal, seasonalAll] = await Promise.all([
    loadReferenceData(), loadRationalisation({ districtId }), loadSeasonalModel({ districtId }), loadSeasonalModel(),
  ]);
  const godowns = rat.godowns.map((g) => g.godown);
  const peakRequirementMt = seasonal.kpis.statewidePeakMt / seasonal.fillLimit;
  const holdingMt = rat.kpis.capacityMt;
  const after = rat.retain.afterReleaseMt;
  let answer: HireAnswer; let answerMt: number;
  if (holdingMt < peakRequirementMt) { answer = 'Hire'; answerMt = peakRequirementMt - holdingMt; }
  else if (after > peakRequirementMt + 1) { answer = 'De-hire'; answerMt = after - peakRequirementMt; }
  else { answer = 'Hold'; answerMt = 0; }

  const costs = godowns.map(costPerMtHandled).filter(Number.isFinite);
  const med = median(costs);
  const rules = businessRules.godownEconomics;
  const economics: GodownEconomics[] = godowns.map((g): GodownEconomics => {
    const c = costPerMtHandled(g); const vs = med ? ((c - med) / med) * 100 : 0;
    const poor = g.condition.condition !== 'Good';
    const recommendation: GodownEconomics['recommendation'] =
      g.ownership === 'Hired' && vs > rules.swapAboveMedianPct && poor ? 'Swap'
        : g.utilisationPct < rules.consolidateBelowUtilisationPct && g.ownership === 'Hired' ? 'Consolidate' : 'Keep';
    const reason = recommendation === 'Swap'
      ? `Costs ${Math.round(vs)}% above the estate median per MT handled and is in ${g.condition.condition.toLowerCase()} condition — a cheaper hired godown nearby would serve the same stock.`
      : recommendation === 'Consolidate'
        ? `Only ${Math.round(g.utilisationPct)}% used. Stock can be packed into fewer compartments and the rest handed back at renewal.`
        : 'Cost and use are within the normal range for the estate.';
    return { godown: g, costPerMtHandled: c, vsMedianPct: vs, verdict: vs > rules.reviewAboveMedianPct || poor ? 'Review' : 'Keep', recommendation, reason };
  }).sort((a, b) => b.vsMedianPct - a.vsMedianPct);

  // District capacity position always shows every district (statewide context) unless a district is chosen.
  const byD = groupBy(godowns, (g) => g.districtId);
  const districts: DistrictCapacityRow[] = (districtId ? seasonal.districts : seasonalAll.districts).map((d) => {
    const gs = byD.get(d.districtId) ?? [];
    const heldCap = d.capacityTodayMt;
    const stock = districtId ? sumBy(gs, (g) => g.heldMt) : NaN;
    return {
      districtId: d.districtId, name: d.name, requirementMt: d.capacityNeededMt, heldMt: heldCap, gapMt: heldCap - d.capacityNeededMt,
      hiredMt: NaN, godowns: districtId ? gs.length : NaN, utilisationPct: districtId ? (stock / Math.max(1, heldCap)) * 100 : NaN,
      status: heldCap - d.capacityNeededMt >= 0 ? 'Surplus' : 'Deficit',
    };
  });
  if (!districtId) {
    // fill per-district godown stats from a statewide godown load
    const all = await loadRationalisation({});
    const allBy = groupBy(all.godowns.map((g) => g.godown), (g) => g.districtId);
    districts.forEach((r) => {
      const gs = allBy.get(r.districtId) ?? [];
      r.godowns = gs.length; r.utilisationPct = (sumBy(gs, (g) => g.heldMt) / Math.max(1, sumBy(gs, (g) => g.capacityMt))) * 100;
      r.hiredMt = sumBy(gs.filter((g) => g.ownership === 'Hired'), (g) => g.capacityMt);
    });
  } else districts.forEach((r) => { r.hiredMt = sumBy((byD.get(r.districtId) ?? []).filter((g) => g.ownership === 'Hired'), (g) => g.capacityMt); });

  const byDistrictUtil = [...byD.entries()].map(([id, gs]) => ({ districtId: id, name: ref.districtById.get(id)?.name ?? id, godowns: gs.length, utilisationPct: (sumBy(gs, (g) => g.heldMt) / Math.max(1, sumBy(gs, (g) => g.capacityMt))) * 100 }))
    .sort((a, b) => a.utilisationPct - b.utilisationPct);

  return {
    scopeName: districtId ? ref.districtById.get(districtId)?.name ?? 'District' : 'Andhra Pradesh',
    answer, answerMt, holdingMt, peakRequirementMt, peakMonth: seasonal.kpis.statewidePeakMonth, afterConsolidationMt: after,
    kpis: {
      godowns: godowns.length, capacityMt: holdingMt, aboveRequirementPct: peakRequirementMt ? ((holdingMt - peakRequirementMt) / peakRequirementMt) * 100 : NaN,
      utilisationPct: rat.kpis.utilisationPct, districtsBelowNorm: rat.kpis.districtsBelowNorm, districtsShort: rat.kpis.districtsShort, shortMt: rat.kpis.shortMt,
      districtsOver: rat.kpis.districtsOver, overMt: rat.kpis.overMt, againstCeilingMt: rat.kpis.againstCeilingMt, hiredMt: rat.kpis.hiredCapacityMt,
    },
    lowestUtilised: byDistrictUtil.slice(0, 3),
    economics, medianCostPerMt: med,
    districts: districts.sort((a, b) => b.gapMt - a.gapMt),
    prov: rat.prov,
  };
}

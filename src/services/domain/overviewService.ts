// Overview / statewide KPIs and the rule-based "Actions" recommendations.
// Est. annual storage cost (assumption): rent on hired space + handling on annual throughput
//   (throughput × (load-out + stack-in)). The reference shows the figure, not its formula.
import { businessRules } from '@/config/businessRules';
import { sumBy } from '@/utils/collections';
import { loadGodownDetails, summariseGodowns, type GodownSummary } from './godownService';
import { loadDistrictPositions, type PositionResult } from './positionService';
import { loadSeasonalModel } from './seasonalService';

export interface Recommendation {
  id: string; priority: 'High' | 'Medium' | 'Low'; category: 'General' | 'AI Recommended';
  title: string; detail: string; impact: string; timeline: string; valueLabel: string; value: string;
  link: { to: string; districtId?: string };
}
export interface OverviewData {
  positions: PositionResult; godowns: GodownSummary;
  storageCost: number; prevStorageCost: number | null;
  network: { mills: number; millsOperational: number; mlsPoints: number; fps: number; fpsUnderWatch: number; inTransitMt: number; trucks: number; delayed: number };
  compliance: { compliantPct: number; minorPct: number; nonCompliantPct: number; incidents: number; anomalies: number };
  recommendations: Recommendation[];
  prov: string[];
}

export async function loadOverview(periodId: string, districtId?: string): Promise<OverviewData> {
  const [positions, godownRows, seasonal] = await Promise.all([
    loadDistrictPositions(periodId, businessRules.defaultBufferMonths), loadGodownDetails({ districtId }), loadSeasonalModel(),
  ]);
  const rows = districtId ? positions.rows.filter((r) => r.districtId === districtId) : positions.rows;
  const scoped: PositionResult = districtId ? { ...positions, rows, totals: { ...positions.totals,
    stockMt: sumBy(rows, (r) => r.stockMt), requirementMt: sumBy(rows, (r) => r.requirementMt), surplusMt: sumBy(rows, (r) => r.surplusMt),
    coverageDays: rows[0]?.coverageDays ?? NaN, capacityMt: sumBy(rows, (r) => r.capacityMt), heldNowMt: sumBy(rows, (r) => r.heldNowMt),
    utilisationPct: rows[0]?.utilisationPct ?? NaN, millsOutputMt: sumBy(rows, (r) => r.millsOutputMt), acknowledgedMt: sumBy(rows, (r) => r.acknowledgedMt),
    monthlyTargetMt: sumBy(rows, (r) => r.monthlyTargetMt),
    surplus: rows.filter((r) => r.status === 'Surplus').length, adequate: rows.filter((r) => r.status === 'Adequate').length, deficit: rows.filter((r) => r.status === 'Deficit').length,
    prevMillsOutputMt: rows[0]?.prev ? sumBy(rows, (r) => r.prev?.millsOutputMt ?? 0) : undefined,
    prevAcknowledgedMt: rows[0]?.prev ? sumBy(rows, (r) => r.prev?.acknowledgedMt ?? 0) : undefined,
  } } : positions;

  const storageCost = sumBy(godownRows, (g) => g.rent.annualRent + g.annualThroughputMt * (g.ht.loadOutPerMt + g.ht.stackInPerMt));
  const m = rows.map((r) => r.metrics).filter((x): x is NonNullable<typeof x> => !!x);
  const avg = (f: (x: (typeof m)[number]) => number) => (m.length ? sumBy(m, f) / m.length : NaN);

  // ---- rule-based recommendations (demo) ----
  const recs: Recommendation[] = [];
  const seasonalBy = new Map(seasonal.districts.map((d) => [d.districtId, d]));
  const deficits = [...positions.rows].filter((r) => r.status === 'Deficit').sort((a, b) => a.surplusMt - b.surplusMt);
  const surpluses = [...positions.rows].filter((r) => r.status === 'Surplus').sort((a, b) => b.surplusMt - a.surplusMt);
  deficits.slice(0, 2).forEach((d, i) => {
    const s = seasonalBy.get(d.districtId);
    if (s && s.differenceMt < 0) recs.push({ id: `hire-${d.districtId}`, priority: 'High', category: 'AI Recommended', title: `Hire additional storage in ${d.name}`, detail: `Capacity falls ${Math.round(-s.differenceMt).toLocaleString('en-IN')} MT short of the ${s.peakMonth} peak. Current utilisation ${Math.round(d.utilisationPct)}%.`, impact: `+${Math.round(-s.differenceMt).toLocaleString('en-IN')} MT capacity`, timeline: `Before ${s.peakMonth}`, valueLabel: 'Position', value: `${Math.round(d.surplusMt).toLocaleString('en-IN')} MT`, link: { to: '/hire', districtId: d.districtId } });
    const src = surpluses[i];
    if (src) recs.push({ id: `move-${src.districtId}-${d.districtId}`, priority: i === 0 ? 'High' : 'Medium', category: 'AI Recommended', title: `Move stock from ${src.name} to ${d.name}`, detail: `${d.name} is ${Math.round(-d.surplusMt).toLocaleString('en-IN')} MT below requirement; ${src.name} holds ${Math.round(src.surplusMt).toLocaleString('en-IN')} MT above.`, impact: `${Math.round(Math.min(-d.surplusMt, src.surplusMt)).toLocaleString('en-IN')} MT movement`, timeline: 'Next movement plan', valueLabel: 'Coverage now', value: `${Math.round(d.coverageDays)} days`, link: { to: '/inter-district' } });
  });
  const lowUse = [...positions.rows].filter((r) => r.utilisationPct < 60).sort((a, b) => a.utilisationPct - b.utilisationPct)[0];
  if (lowUse) recs.push({ id: `dehire-${lowUse.districtId}`, priority: 'Medium', category: 'AI Recommended', title: `Consider de-hiring space in ${lowUse.name}`, detail: `Godowns are ${Math.round(lowUse.utilisationPct)}% used. Consolidate and hand back hired compartments at renewal.`, impact: 'Rent saving', timeline: 'At next renewal', valueLabel: 'Utilisation', value: `${Math.round(lowUse.utilisationPct)}%`, link: { to: '/rationalisation', districtId: lowUse.districtId } });
  const millGap = [...positions.rows].map((r) => ({ r, gap: r.millsOutputMt - r.acknowledgedMt })).sort((a, b) => b.gap - a.gap)[0];
  if (millGap) recs.push({ id: `mill-${millGap.r.districtId}`, priority: 'Medium', category: 'General', title: `Review CMR acknowledgement in ${millGap.r.name}`, detail: `${Math.round(millGap.gap).toLocaleString('en-IN')} MT of milled rice not yet acknowledged at buffer godowns.`, impact: 'Risk reduction', timeline: 'Immediate', valueLabel: 'Pending', value: `${Math.round(millGap.gap).toLocaleString('en-IN')} MT`, link: { to: '/intra-district/cmr', districtId: millGap.r.districtId } });
  const under = seasonal.districts.filter((d) => d.verdict === 'Under-capacity');
  if (under.length) recs.push({ id: 'seasonal-under', priority: 'Low', category: 'General', title: `Prepare for the peak in ${under.length} under-capacity district${under.length > 1 ? 's' : ''}`, detail: `${under.map((d) => d.name).slice(0, 3).join(', ')}${under.length > 3 ? '…' : ''} cannot hold their peak month at the working fill limit.`, impact: 'Seasonal readiness', timeline: 'Before peak', valueLabel: 'Shortfall', value: `${Math.round(-sumBy(under, (d) => d.differenceMt)).toLocaleString('en-IN')} MT`, link: { to: '/seasonal' } });
  recs.push({ id: 'assessment', priority: 'Low', category: 'General', title: 'Clear the inspection queue', detail: 'Godowns waiting on self-assessment block DM and IO inspections.', impact: 'Assessment coverage', timeline: 'This cycle', valueLabel: 'Module', value: 'Assessment', link: { to: '/assessment' } });

  return {
    positions: scoped, godowns: summariseGodowns(godownRows), storageCost, prevStorageCost: null,
    network: {
      mills: sumBy(m, (x) => x.mills.total), millsOperational: sumBy(m, (x) => x.mills.operational), mlsPoints: sumBy(m, (x) => x.mlsPoints),
      fps: sumBy(m, (x) => x.fps), fpsUnderWatch: sumBy(m, (x) => x.fpsUnderWatch), inTransitMt: sumBy(m, (x) => x.inTransitMt), trucks: sumBy(m, (x) => x.trucksInTransit), delayed: sumBy(m, (x) => x.trucksDelayed),
    },
    compliance: { compliantPct: avg((x) => x.compliance.compliantPct), minorPct: avg((x) => x.compliance.minorPct), nonCompliantPct: avg((x) => x.compliance.nonCompliantPct), incidents: sumBy(m, (x) => x.compliance.incidents), anomalies: sumBy(m, (x) => x.compliance.anomalies) },
    recommendations: recs,
    prov: [...new Set([...positions.prov, ...seasonal.prov])],
  };
}

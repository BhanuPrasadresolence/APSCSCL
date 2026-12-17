// Intra-district movement chain: RSK → CMR (mill) → Buffer → MLS → FPS.
// Aggregations only; every figure is a simple sum / weighted average of the district records.
import { getProviders } from '@/services/data';
import type { IntraDistrictData } from '@/types/domain';
import { sumBy } from '@/utils/collections';

export type IntraStage = 'rsk' | 'cmr' | 'buffer' | 'fps';
export const INTRA_STAGES: { id: IntraStage; label: string }[] = [
  { id: 'rsk', label: 'RSK → CMR' }, { id: 'cmr', label: 'CMR → Buffer' }, { id: 'buffer', label: 'Buffer → MLS' }, { id: 'fps', label: 'MLS → FPS' },
];

let cache: Promise<IntraDistrictData> | null = null;
export const loadIntraDistrict = () => (cache ??= getProviders().intraDistrict.getIntraDistrict().catch((e) => { cache = null; throw e; }));

const wavg = <T>(rows: T[], v: (r: T) => number, w: (r: T) => number) => { const W = sumBy(rows, w); return W ? sumBy(rows, (r) => v(r) * w(r)) / W : NaN; };

export function intraKpis(data: IntraDistrictData, stage: IntraStage, districtId?: string) {
  const f = <T extends { districtId: string }>(rows: T[]) => (districtId ? rows.filter((r) => r.districtId === districtId) : rows);
  if (stage === 'rsk') {
    const r = f(data.rsk);
    const procured = sumBy(r, (x) => x.procuredMt); const target = sumBy(r, (x) => x.targetMt); const lying = sumBy(r, (x) => x.paddyLyingMt);
    return [
      { label: 'Procured vs Target', value: `${target ? ((procured / target) * 100).toFixed(1) : '—'}%`, sub: `${Math.round(procured).toLocaleString('en-IN')} of ${Math.round(target).toLocaleString('en-IN')} MT`, tone: 'green' },
      { label: 'Paddy Lying at RSKs', value: `${Math.round(lying).toLocaleString('en-IN')} MT`, sub: `${procured ? ((lying / procured) * 100).toFixed(1) : '—'}% not yet dispatched`, tone: 'blue' },
      { label: 'Paid Within 24h', value: `${wavg(r, (x) => x.paidWithin24hPct, (x) => x.procuredMt).toFixed(1)}%`, sub: `₹${sumBy(r, (x) => x.pendingPaymentCr).toFixed(2)} Cr pending`, tone: 'orange' },
      { label: 'Open Incidents', value: String(sumBy(r, (x) => x.openIncidents)), sub: `${sumBy(r, (x) => x.criticalIncidents)} critical · ${sumBy(r, (x) => x.escalated)} escalated`, tone: 'purple' },
    ];
  }
  if (stage === 'cmr') {
    const r = f(data.cmr); const due = sumBy(r, (x) => x.cmrDueMt); const del = sumBy(r, (x) => x.deliveredMt);
    return [
      { label: 'CMR Delivered vs Due', value: `${due ? ((del / due) * 100).toFixed(1) : '—'}%`, sub: `${Math.round(del).toLocaleString('en-IN')} of ${Math.round(due).toLocaleString('en-IN')} MT`, tone: 'green' },
      { label: 'CMR Pending', value: `${Math.round(due - del).toLocaleString('en-IN')} MT`, sub: `${sumBy(r, (x) => x.mills)} mills`, tone: 'blue' },
      { label: 'Bank Guarantee Locked', value: `₹${sumBy(r, (x) => x.bgLockedCr).toFixed(2)} Cr`, sub: 'against undelivered CMR', tone: 'orange' },
      { label: 'Rejected Lots', value: String(sumBy(r, (x) => x.rejectedLots)), sub: `${wavg(r, (x) => x.acceptedPct, (x) => x.deliveredMt).toFixed(1)}% accepted`, tone: 'purple' },
    ];
  }
  if (stage === 'buffer') {
    const r = f(data.bufferMls); const veh = sumBy(r, (x) => x.vehiclesTotal); const act = sumBy(r, (x) => x.vehiclesActive);
    return [
      { label: 'Total Quantity Moved', value: `${(sumBy(r, (x) => x.quantityMovedMt) / 100000).toFixed(2)} LMT`, sub: 'Reported quantity moved', tone: 'green' },
      { label: 'Vehicles Active', value: String(act), sub: `${veh ? ((act / veh) * 100).toFixed(1) : '—'}% of ${veh} vehicles`, tone: 'blue' },
      { label: 'Trips', value: sumBy(r, (x) => x.trips).toLocaleString('en-IN'), sub: `${sumBy(r, (x) => x.inTransit)} trucks in transit`, tone: 'purple' },
      { label: 'Open Incidents', value: sumBy(r, (x) => x.openIncidents).toLocaleString('en-IN'), sub: `${sumBy(r, (x) => x.critical)} critical`, tone: 'red' },
    ];
  }
  const r = f(data.mlsFps); const veh = sumBy(r, (x) => x.vehiclesTotal); const act = sumBy(r, (x) => x.vehiclesActive);
  return [
    { label: 'Total Quantity Delivered', value: `${(sumBy(r, (x) => x.quantityDeliveredMt) / 100000).toFixed(2)} LMT`, sub: 'Reported quantity delivered', tone: 'green' },
    { label: 'Vehicles Active', value: String(act), sub: `${veh ? ((act / veh) * 100).toFixed(1) : '—'}% of ${veh} vehicles`, tone: 'blue' },
    { label: 'Trips', value: sumBy(r, (x) => x.trips).toLocaleString('en-IN'), sub: `${sumBy(r, (x) => x.inTransit)} trucks in transit`, tone: 'purple' },
    { label: 'FPS Served', value: sumBy(r, (x) => x.fpsServed).toLocaleString('en-IN'), sub: `${sumBy(r, (x) => x.openIncidents)} open incidents`, tone: 'red' },
  ];
}

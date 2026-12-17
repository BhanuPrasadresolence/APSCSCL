// Storage rationalisation: how much capacity to keep, which hired compartments can be handed back,
// and when. Rules from the reference:
//   • "Capacity to retain" (seasonal model) = statewide peak stock ÷ working fill limit; shown as a
//     multiple of the stock held today ("held × 1.19").  Manual mode: held × chosen multiple.
//   • "Nothing is released below this line" — releases stop once capacity after release would fall
//     below the capacity to retain.
//   • "Rent is charged on the hired compartment, not the rice inside it" — consolidating stock into
//     fewer compartments empties hired compartments whose rent is then freed.
//   • "A compartment is returnable only at renewal; one month's notice applies."
// Consolidation ordering (assumption): within a godown keep owned compartments and the fullest hired
// ones; across the estate release the highest-rent-per-MT-moved compartments first.
import { getProviders } from '@/services/data';
import type { Compartment, GodownDetail } from '@/types/domain';
import { groupBy, sumBy } from '@/utils/collections';
import { loadGodownDetails } from './godownService';
import { loadSeasonalModel, MONTHS } from './seasonalService';
import { loadReferenceData } from './referenceService';
import { businessRules } from '@/config/businessRules';

export type RetainMode = 'seasonal' | 'manual';

export interface ReleaseItem {
  compartment: Compartment; godown: GodownDetail; moveMt: number; moveCost: number; rentPerYear: number;
  noticeBy: string | null; handBackOn: string | null; month: string | null;
}
export interface GodownRelease {
  godown: GodownDetail; compartments: number; release: ReleaseItem[]; releaseCount: number; releaseMt: number;
  moveMt: number; moveCost: number; savingPerYear: number; why: string;
}
export interface MonthHold { month: string; stockMt: number; capacityMt: number; committedMt: number; compartments: number; action: string; isPeak: boolean }

export interface RationalisationResult {
  kpis: {
    godowns: number; districts: number; capacityMt: number; hiredCapacityMt: number; heldMt: number; utilisationPct: number;
    districtsBelowNorm: number; districtsShort: number; shortMt: number; districtsOver: number; overMt: number;
    againstCeilingMt: number; hiredCeilingMt: number; compartments: number; hiredCompartments: number; ownedCompartments: number;
    standingEmpty: number; partFullSlackMt: number; rentBill: number; releasable: number; releasableMt: number; rentFreed: number;
  };
  retain: { mode: RetainMode; peakMonth: string; peakStockMt: number; heldMt: number; multiplier: number; retainMt: number; afterReleaseMt: number; coverPct: number; adequate: boolean; fillLimit: number };
  worth: { savedPerYear: number; savedPct: number; compartments: number; districts: number; renewalRisk: number; renewalCompartments: number; renewalDistricts: number; moveMt: number; moveCost: number };
  godowns: GodownRelease[];
  schedule: ReleaseItem[];
  monthly: MonthHold[];
  prov: string[];
}

const addDays = (iso: string, days: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

export async function loadRationalisation(opts: { districtId?: string; mode?: RetainMode; manualMultiplier?: number; fillLimit?: number } = {}): Promise<RationalisationResult> {
  const p = getProviders();
  const [ref, godowns, comps, rateCard, seasonal] = await Promise.all([
    loadReferenceData(),
    loadGodownDetails({ districtId: opts.districtId }),
    p.storage.getCompartments({ districtId: opts.districtId }),
    p.storage.getRateCard(),
    loadSeasonalModel({ districtId: opts.districtId, fillLimit: opts.fillLimit }),
  ]);
  const fill = seasonal.fillLimit;
  const compsBy = groupBy(comps, (c) => c.godownId);
  const capacityMt = sumBy(godowns, (g) => g.capacityMt);
  const heldMt = sumBy(godowns, (g) => g.heldMt);

  // ---- capacity to retain ----
  const mode = opts.mode ?? 'seasonal';
  const seasonalRetain = seasonal.kpis.statewidePeakMt / fill;
  const multiplier = mode === 'seasonal' ? (heldMt > 0 ? seasonalRetain / heldMt : NaN) : (opts.manualMultiplier ?? 1.2);
  const retainMt = mode === 'seasonal' ? seasonalRetain : heldMt * multiplier;

  // ---- consolidation candidates per godown ----
  const candidates: ReleaseItem[] = [];
  godowns.forEach((g) => {
    const cs = compsBy.get(g.id) ?? [];
    const needed = Math.ceil(g.heldMt / rateCard.compartmentSizeMt);
    // keep owned first, then the fullest hired compartments
    const ordered = [...cs].sort((a, b) => (a.tenure === b.tenure ? b.heldMt - a.heldMt : a.tenure === 'Owned' ? -1 : 1));
    const releasable = ordered.slice(needed).filter((c) => c.tenure === 'Hired');
    releasable.forEach((c) => {
      const moveCost = c.heldMt * (g.ht.loadOutPerMt + g.ht.stackInPerMt);
      const handBackOn = c.leaseRenewalDate;
      candidates.push({ compartment: c, godown: g, moveMt: c.heldMt, moveCost, rentPerYear: c.rentPerYear, handBackOn, noticeBy: handBackOn ? addDays(handBackOn, -(c.noticeDays ?? 30)) : null, month: handBackOn ? handBackOn.slice(0, 7) : null });
    });
  });
  // estate-wide: best net saving first; stop at the retain line
  candidates.sort((a, b) => (b.rentPerYear - b.moveCost) - (a.rentPerYear - a.moveCost));
  const released: ReleaseItem[] = []; let after = capacityMt;
  for (const c of candidates) {
    if (after - c.compartment.capacityMt < retainMt) continue;
    after -= c.compartment.capacityMt; released.push(c);
  }
  const relBy = groupBy(released, (r) => r.godown.id);
  const godownRows: GodownRelease[] = godowns.map((g) => {
    const rel = relBy.get(g.id) ?? [];
    const releaseMt = sumBy(rel, (r) => r.compartment.capacityMt);
    return {
      godown: g, compartments: g.compartments, release: rel, releaseCount: rel.length, releaseMt,
      moveMt: sumBy(rel, (r) => r.moveMt), moveCost: sumBy(rel, (r) => r.moveCost), savingPerYear: sumBy(rel, (r) => r.rentPerYear),
      why: rel.length
        ? `${g.compartments} compartments hold ${Math.round(g.heldMt).toLocaleString('en-IN')} MT — that fits in ${Math.ceil(g.heldMt / rateCard.compartmentSizeMt)}. Moving ${Math.round(sumBy(rel, (r) => r.moveMt)).toLocaleString('en-IN')} MT inside the godown empties ${rel.length} hired compartment${rel.length > 1 ? 's' : ''}, freeing ${Math.round(sumBy(rel, (r) => r.rentPerYear)).toLocaleString('en-IN')} ₹/year of rent.`
        : 'Nothing to release: stock already fills the compartments, they are owned, or releasing them would cut below the capacity to retain.',
    };
  }).sort((a, b) => b.savingPerYear - a.savingPerYear);

  // ---- KPIs ----
  const hired = comps.filter((c) => c.tenure === 'Hired');
  const rentBill = sumBy(hired, (c) => c.rentPerYear);
  const rentFreed = sumBy(released, (r) => r.rentPerYear);
  const byDistrict = groupBy(godowns, (g) => g.districtId);
  const districtsBelowNorm = [...byDistrict.values()].filter((gs) => (sumBy(gs, (g) => g.heldMt) / Math.max(1, sumBy(gs, (g) => g.capacityMt))) * 100 < rateCard.utilisationNormPct).length;
  const short = seasonal.districts.filter((d) => d.differenceMt < 0);
  const over = seasonal.districts.filter((d) => d.differenceMt >= 0);
  const hiredCapacityMt = sumBy(godowns.filter((g) => g.ownership === 'Hired'), (g) => g.capacityMt);
  const lookahead = new Date(ref.currentPeriod.asOf + 'T00:00:00Z'); lookahead.setUTCMonth(lookahead.getUTCMonth() + businessRules.renewalLookaheadMonths);
  const renewSoon = released.filter((r) => r.handBackOn && new Date(r.handBackOn + 'T00:00:00Z') <= lookahead);

  // ---- month by month compartments to hold (statewide seasonal stock) ----
  const peakMonth = seasonal.kpis.statewidePeakMonth;
  let prevComps: number | null = null;
  const monthly: MonthHold[] = seasonal.months.map((m) => {
    const cap = m.closingMt / fill;
    const n = Math.ceil(cap / rateCard.compartmentSizeMt);
    const action = prevComps === null ? 'hold' : n > prevComps ? `hire ${n - prevComps}` : n < prevComps ? `release ${prevComps - n}` : 'hold';
    prevComps = n;
    return { month: m.month, stockMt: m.closingMt, capacityMt: cap, committedMt: n * rateCard.compartmentSizeMt, compartments: n, action, isPeak: m.month === peakMonth };
  });
  // first month compares with December (cyclic year)
  const last = monthly[monthly.length - 1]; const first = monthly[0];
  first.action = first.compartments > last.compartments ? `hire ${first.compartments - last.compartments}` : first.compartments < last.compartments ? `release ${last.compartments - first.compartments}` : 'hold';

  return {
    kpis: {
      godowns: godowns.length, districts: byDistrict.size, capacityMt, hiredCapacityMt, heldMt, utilisationPct: capacityMt ? (heldMt / capacityMt) * 100 : 0,
      districtsBelowNorm, districtsShort: short.length, shortMt: -sumBy(short, (d) => d.differenceMt), districtsOver: over.length, overMt: sumBy(over, (d) => d.differenceMt),
      againstCeilingMt: hiredCapacityMt - rateCard.hiredCeilingMt, hiredCeilingMt: rateCard.hiredCeilingMt,
      compartments: comps.length, hiredCompartments: hired.length, ownedCompartments: comps.length - hired.length,
      standingEmpty: comps.filter((c) => c.heldMt <= 0).length,
      partFullSlackMt: sumBy(comps.filter((c) => c.heldMt > 0 && c.heldMt < c.capacityMt), (c) => c.capacityMt - c.heldMt),
      rentBill, releasable: released.length, releasableMt: sumBy(released, (r) => r.compartment.capacityMt), rentFreed,
    },
    retain: { mode, peakMonth, peakStockMt: seasonal.kpis.statewidePeakMt, heldMt, multiplier, retainMt, afterReleaseMt: after, coverPct: retainMt > 0 ? (after / retainMt) * 100 : NaN, adequate: after >= retainMt, fillLimit: fill },
    worth: {
      savedPerYear: rentFreed, savedPct: rentBill ? (rentFreed / rentBill) * 100 : 0, compartments: released.length,
      districts: new Set(released.map((r) => r.godown.districtId)).size,
      renewalRisk: sumBy(renewSoon, (r) => r.rentPerYear), renewalCompartments: renewSoon.length, renewalDistricts: new Set(renewSoon.map((r) => r.godown.districtId)).size,
      moveMt: sumBy(released, (r) => r.moveMt), moveCost: sumBy(released, (r) => r.moveCost),
    },
    godowns: godownRows,
    schedule: [...released].sort((a, b) => (a.handBackOn ?? '').localeCompare(b.handBackOn ?? '')),
    monthly,
    prov: [...new Set([...seasonal.prov, ...(comps[0] ? [comps[0].prov] : []), rateCard.prov])],
  };
}

export const monthLabel = (yyyyMm: string) => { const [y, m] = yyyyMm.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

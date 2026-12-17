// Seasonal capacity model. Formulas from the reference ("How X MT is arrived at"):
//   1. closing = opening + rice arriving − consumed ± inter-district      (monthly stock balance)
//   2. peak    = fullest month's closing stock
//   3. capacity needed = peak ÷ working fill limit (0.85)
//   4. difference      = capacity today − capacity needed  (+ over-capacity, − under-capacity)
// Season filter: restricts the months considered to the Kharif / Rabi window and recomputes the peak
// within that window (documented in docs/ASSUMPTIONS.md).
import { businessRules } from '@/config/businessRules';
import { getProviders } from '@/services/data';
import type { MonthName, SeasonalBalance } from '@/types/domain';
import { groupBy, sumBy } from '@/utils/collections';
import { loadGodownDetails } from './godownService';
import { loadReferenceData } from './referenceService';

export const MONTHS: MonthName[] = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export type Season = 'All seasons' | 'Kharif' | 'Rabi';
export const monthsForSeason = (season: Season): MonthName[] =>
  season === 'All seasons' ? MONTHS : MONTHS.filter((m) => businessRules.seasonWindows[season].includes(m));

export const capacityNeeded = (peakMt: number, fillLimit: number) => (fillLimit > 0 ? peakMt / fillLimit : NaN);
/** Months from the cycle month forward to the peak month (0 = this month). */
export function monthsUntil(peak: MonthName, from: MonthName): number {
  const a = MONTHS.indexOf(from); const b = MONTHS.indexOf(peak);
  return (b - a + 12) % 12;
}

export interface MonthRow {
  month: MonthName; openingMt: number; arrivingMt: number; consumedMt: number; interDistrictMt: number; closingMt: number;
  capacityMt: number; utilisationPct: number;
}
export interface DistrictSeasonRow {
  districtId: string; name: string; monthlyConsumedMt: number; peakMonth: MonthName; peakStockMt: number; leanStockMt: number;
  capacityNeededMt: number; capacityTodayMt: number; differenceMt: number; monthsToPeak: number;
  timeToAct: string; verdict: 'Over-capacity' | 'Under-capacity'; months: MonthRow[];
}
export interface SeasonalModel {
  season: Season; fillLimit: number; months: MonthRow[]; districts: DistrictSeasonRow[];
  kpis: { capacityTodayMt: number; capacityNeededMt: number; differenceMt: number; differencePct: number; over: number; under: number; peakMonths: MonthName[]; godowns: number; statewidePeakMonth: MonthName; statewidePeakMt: number };
  prov: string[];
}

function monthRows(rows: SeasonalBalance[], capacityMt: number): MonthRow[] {
  const byMonth = groupBy(rows, (r) => r.month);
  return MONTHS.map((m) => {
    const rs = byMonth.get(m) ?? [];
    const closingMt = sumBy(rs, (r) => r.closingMt);
    return {
      month: m, openingMt: sumBy(rs, (r) => r.openingMt), arrivingMt: sumBy(rs, (r) => r.arrivingMt), consumedMt: sumBy(rs, (r) => r.consumedMt),
      interDistrictMt: sumBy(rs, (r) => r.interDistrictMt), closingMt, capacityMt, utilisationPct: capacityMt > 0 ? (closingMt / capacityMt) * 100 : NaN,
    };
  });
}

export async function loadSeasonalModel(opts: { season?: Season; districtId?: string; fillLimit?: number } = {}): Promise<SeasonalModel> {
  const season = opts.season ?? 'All seasons';
  const p = getProviders();
  const [ref, balance, godowns, rateCard] = await Promise.all([
    loadReferenceData(), p.seasonal.getSeasonalBalance({ districtId: opts.districtId }), loadGodownDetails({ districtId: opts.districtId }), p.storage.getRateCard(),
  ]);
  const fillLimit = opts.fillLimit ?? rateCard.workingFillLimit;
  const window = monthsForSeason(season);
  const capBy = groupBy(godowns, (g) => g.districtId);
  const balBy = groupBy(balance, (b) => b.districtId);

  const districts: DistrictSeasonRow[] = [...balBy.entries()].map(([districtId, rows]): DistrictSeasonRow => {
    const capacityTodayMt = sumBy(capBy.get(districtId) ?? [], (g) => g.capacityMt);
    const months = monthRows(rows, capacityTodayMt);
    const inWindow = months.filter((m) => window.includes(m.month));
    const peak = inWindow.reduce((a, b) => (b.closingMt > a.closingMt ? b : a), inWindow[0]);
    const lean = inWindow.reduce((a, b) => (b.closingMt < a.closingMt ? b : a), inWindow[0]);
    const needed = capacityNeeded(peak.closingMt, fillLimit);
    const diff = capacityTodayMt - needed;
    const monthsToPeak = monthsUntil(peak.month, MONTHS[Number(ref.currentPeriod.asOf.slice(5, 7)) - 1]);
    return {
      districtId, name: ref.districtById.get(districtId)?.name ?? districtId,
      monthlyConsumedMt: sumBy(months, (m) => m.consumedMt) / 12,
      peakMonth: peak.month, peakStockMt: peak.closingMt, leanStockMt: lean.closingMt,
      capacityNeededMt: needed, capacityTodayMt, differenceMt: diff, monthsToPeak,
      timeToAct: diff >= 0 ? 'no action' : monthsToPeak === 0 ? 'this month' : `${monthsToPeak} month${monthsToPeak > 1 ? 's' : ''}`,
      verdict: diff >= 0 ? 'Over-capacity' : 'Under-capacity', months,
    };
  }).sort((a, b) => b.differenceMt - a.differenceMt);

  const capacityTodayMt = sumBy(godowns, (g) => g.capacityMt);
  const months = monthRows(balance, capacityTodayMt);
  const capacityNeededMt = sumBy(districts, (d) => d.capacityNeededMt);
  const differenceMt = capacityTodayMt - capacityNeededMt;
  const swMonths = months.filter((m) => window.includes(m.month));
  const swPeak = swMonths.reduce((a, b) => (b.closingMt > a.closingMt ? b : a), swMonths[0]);
  return {
    season, fillLimit, months, districts,
    kpis: {
      capacityTodayMt, capacityNeededMt, differenceMt, differencePct: capacityNeededMt > 0 ? (differenceMt / capacityNeededMt) * 100 : NaN,
      over: districts.filter((d) => d.verdict === 'Over-capacity').length, under: districts.filter((d) => d.verdict === 'Under-capacity').length,
      peakMonths: [...new Set(districts.map((d) => d.peakMonth))].sort((a, b) => MONTHS.indexOf(a) - MONTHS.indexOf(b)),
      godowns: godowns.length, statewidePeakMonth: swPeak.month, statewidePeakMt: swPeak.closingMt,
    },
    prov: [...new Set([...balance.slice(0, 1).map((b) => b.prov), ...godowns.slice(0, 1).map((g) => g.prov), rateCard.prov])],
  };
}

// Inter-district transfers. Rules from the reference:
//   • requirement = monthly target + buffer; position = stock − requirement (short < 0 < spare)
//   • "AAY and PHH are statutory. The direct-movement envelope applies to the non-statutory share"
//     → a district can send at most min(position, stock × non-NFSA share)
//   • "System decides": pair spare districts with short ones, "taking the cheapest lane first each time"
//   • "Handling is priced per godown" → the godown pair is resolved before the move is costed
//   • road = 2 touches; rail = out of stack, (road leg to rail-head), into wagon, out of wagon, into stack;
//     rail only at or above the rake minimum.
import { getProviders } from '@/services/data';
import type { District, GodownDetail, MovementLine, MovementPlan, RateCard, TransportMode } from '@/types/domain';
import { groupBy } from '@/utils/collections';
import { haversineKm } from '@/utils/geo';
import { loadGodownDetails } from './godownService';
import { loadDistrictPositions, type DistrictPosition } from './positionService';
import { loadReferenceData } from './referenceService';

export interface TransferContext {
  positions: DistrictPosition[]; bufferMonths: number; rateCard: RateCard;
  godownsByDistrict: Map<string, GodownDetail[]>; districtById: Map<string, District>;
  totals: { short: number; shortMt: number; spare: number; spareMt: number; discretionarySharePct: number };
}

export async function loadTransferContext(bufferMonths: number): Promise<TransferContext> {
  const [ref, pos, godowns, rateCard] = await Promise.all([
    loadReferenceData(), loadDistrictPositions((await loadReferenceData()).currentPeriod.id, bufferMonths), loadGodownDetails(), getProviders().storage.getRateCard(),
  ]);
  const short = pos.rows.filter((r) => r.surplusMt < 0); const spare = pos.rows.filter((r) => r.surplusMt > 0);
  const totalStock = pos.rows.reduce((a, r) => a + r.stockMt, 0);
  return {
    positions: pos.rows, bufferMonths, rateCard,
    godownsByDistrict: groupBy(godowns.filter((g) => g.status === 'Operational'), (g) => g.districtId), districtById: ref.districtById,
    totals: {
      short: short.length, shortMt: -short.reduce((a, r) => a + r.surplusMt, 0), spare: spare.length, spareMt: spare.reduce((a, r) => a + sendable(r), 0),
      discretionarySharePct: totalStock ? (pos.rows.reduce((a, r) => a + r.stockMt * r.nonNfsaShare, 0) / totalStock) * 100 : NaN,
    },
  };
}

/** What a district may send: its spare position, capped by the non-statutory share of its stock. */
export const sendable = (r: DistrictPosition) => Math.max(0, Math.min(r.surplusMt, r.stockMt * (Number.isFinite(r.nonNfsaShare) ? r.nonNfsaShare : 0)));

export const laneKm = (a: District, b: District, rc: RateCard) => Math.max(5, haversineKm(a, b) * rc.roadDistanceFactor);

export interface PairCost {
  send: GodownDetail; recv: GodownDetail; quantityMt: number; distanceKm: number; mode: TransportMode; touches: number;
  road: { freight: number; handling: number; total: number; chain: [string, number][] };
  rail: { freight: number; handling: number; total: number; chain: [string, number][]; touches: number; allowed: boolean; reason: string };
  totalCost: number; costPerMt: number;
}

export function costPair(send: GodownDetail, recv: GodownDetail, qty: number, km: number, rc: RateCard): PairCost {
  const roadChain: [string, number][] = [[`out of ${send.name} stack`, send.ht.loadOutPerMt], [`into ${recv.name} stack`, recv.ht.stackInPerMt]];
  const roadHandlingPerMt = roadChain.reduce((a, [, v]) => a + v, 0);
  const roadFreight = qty * (rc.roadFreightBasePerMt + rc.roadFreightPerMtKm * km);
  const road = { freight: roadFreight, handling: qty * roadHandlingPerMt, total: roadFreight + qty * roadHandlingPerMt, chain: roadChain };

  const railChain: [string, number][] = [[`out of ${send.name} stack`, send.ht.loadOutPerMt]];
  if (!send.siding.hasSiding) railChain.push([`road leg ${send.siding.nearestRailheadKm.toFixed(0)} km to the rail-head`, send.siding.nearestRailheadKm * rc.roadLegToRailheadPerMtKm]);
  railChain.push(['into the wagon', send.ht.wagonInPerMt], ['out of the wagon', recv.ht.wagonOutPerMt]);
  if (!recv.siding.hasSiding) railChain.push([`road leg ${recv.siding.nearestRailheadKm.toFixed(0)} km from the rail-head`, recv.siding.nearestRailheadKm * rc.roadLegToRailheadPerMtKm]);
  railChain.push([`into ${recv.name} stack`, recv.ht.stackInPerMt]);
  const railHandlingPerMt = railChain.reduce((a, [, v]) => a + v, 0);
  const railFreight = qty * (rc.railFreightBasePerMt + rc.railFreightPerMtKm * km);
  const allowed = qty >= rc.rakeMinimumMt;
  const rail = {
    freight: railFreight, handling: qty * railHandlingPerMt, total: railFreight + qty * railHandlingPerMt, chain: railChain,
    touches: 4 + (send.siding.hasSiding ? 0 : 1) + (recv.siding.hasSiding ? 0 : 1), allowed,
    reason: allowed ? '' : `Road only. The quantity is below the rake minimum of ${rc.rakeMinimumMt.toLocaleString('en-IN')} MT.`,
  };
  const useRail = allowed && rail.total < road.total;
  const totalCost = useRail ? rail.total : road.total;
  return { send, recv, quantityMt: qty, distanceKm: km, mode: useRail ? 'Rail' : 'Road', touches: useRail ? rail.touches : 2, road, rail, totalCost, costPerMt: qty ? totalCost / qty : NaN };
}

/** Resolve the cheapest sending/receiving godown pair for a district-to-district move. */
export function choosePair(ctx: TransferContext, fromId: string, toId: string, qty: number): { best: PairCost | null; alternatives: PairCost[] } {
  const from = ctx.districtById.get(fromId); const to = ctx.districtById.get(toId);
  if (!from || !to) return { best: null, alternatives: [] };
  const km = laneKm(from, to, ctx.rateCard);
  const senders = (ctx.godownsByDistrict.get(fromId) ?? []).filter((g) => g.heldMt > 0).sort((a, b) => b.heldMt - a.heldMt).slice(0, 6);
  const receivers = (ctx.godownsByDistrict.get(toId) ?? []).filter((g) => g.freeMt > 0).sort((a, b) => b.freeMt - a.freeMt).slice(0, 6);
  const options: PairCost[] = [];
  senders.forEach((s) => receivers.forEach((r) => {
    const q = Math.min(qty, s.heldMt, r.freeMt);
    if (q > 0) options.push(costPair(s, r, q, km, ctx.rateCard));
  }));
  // prefer pairs that carry the full quantity, then cheapest per MT
  options.sort((a, b) => (b.quantityMt >= qty ? 1 : 0) - (a.quantityMt >= qty ? 1 : 0) || a.costPerMt - b.costPerMt);
  return { best: options[0] ?? null, alternatives: options.slice(0, 6) };
}

let lineSeq = 0;
export function toLine(fromId: string, toId: string, pc: PairCost): MovementLine {
  lineSeq += 1;
  return {
    id: `L${Date.now().toString(36)}${lineSeq}`, fromDistrictId: fromId, toDistrictId: toId, fromGodownId: pc.send.id, toGodownId: pc.recv.id,
    quantityMt: Math.round(pc.quantityMt), distanceKm: Math.round(pc.distanceKm), mode: pc.mode, touches: pc.touches,
    freightCost: pc.mode === 'Rail' ? pc.rail.freight : pc.road.freight, handlingCost: pc.mode === 'Rail' ? pc.rail.handling : pc.road.handling,
    totalCost: pc.totalCost, costPerMt: pc.costPerMt, roadCost: pc.road.total, railCost: pc.rail.allowed ? pc.rail.total : null,
  };
}

/** "System decides": greedy, cheapest lane first, until no spare or no shortfall remains. */
export function buildSystemPlan(ctx: TransferContext): MovementLine[] {
  const avail = new Map(ctx.positions.filter((r) => sendable(r) > 1).map((r) => [r.districtId, sendable(r)]));
  const need = new Map(ctx.positions.filter((r) => r.surplusMt < -1).map((r) => [r.districtId, -r.surplusMt]));
  const held = new Map<string, number>(); const free = new Map<string, number>();
  ctx.godownsByDistrict.forEach((gs) => gs.forEach((g) => { held.set(g.id, g.heldMt); free.set(g.id, g.freeMt); }));
  const lines: MovementLine[] = [];
  for (let guard = 0; guard < 200 && avail.size && need.size; guard++) {
    let best: { f: string; t: string; km: number } | null = null;
    avail.forEach((_, f) => need.forEach((__, t) => {
      const km = laneKm(ctx.districtById.get(f)!, ctx.districtById.get(t)!, ctx.rateCard);
      if (!best || km < best.km) best = { f, t, km };
    }));
    if (!best) break;
    const { f, t } = best as { f: string; t: string; km: number };
    const qty = Math.min(avail.get(f)!, need.get(t)!);
    // live copies of godown positions so successive lines don't double-book space
    const live = (id: string) => (ctx.godownsByDistrict.get(id) ?? []).map((g) => ({ ...g, heldMt: held.get(g.id) ?? 0, freeMt: free.get(g.id) ?? 0 }));
    const { best: pc } = choosePair({ ...ctx, godownsByDistrict: new Map([[f, live(f)], [t, live(t)]]) }, f, t, qty);
    if (!pc || pc.quantityMt < 1) { need.delete(t); continue; }
    lines.push(toLine(f, t, pc));
    held.set(pc.send.id, (held.get(pc.send.id) ?? 0) - pc.quantityMt); free.set(pc.recv.id, (free.get(pc.recv.id) ?? 0) - pc.quantityMt);
    const a = avail.get(f)! - pc.quantityMt; const n = need.get(t)! - pc.quantityMt;
    if (a < 1) avail.delete(f); else avail.set(f, a);
    if (n < 1) need.delete(t); else need.set(t, n);
  }
  return lines;
}

export function newPlan(lines: MovementLine[], mode: MovementPlan['mode'], bufferMonths: number, note?: string): MovementPlan {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return { id: `MP-${stamp}-${d.getTime().toString().slice(-4)}`, createdOn: d.toISOString(), mode, bufferMonths, status: 'Created for approval', note, lines, prov: 'user-local' };
}

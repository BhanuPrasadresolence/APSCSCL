// SEED data provider — the current implementation of every provider interface.
// Reads the generated JSON in src/data/seed (all flagged DEMO / SIMULATED) and adds a small
// artificial latency so loading states are exercised. User-created records are kept in
// localStorage (see localStore.ts) and tagged provenance "user-local".
import type {
  AssessmentRecord, Compartment, GeoFilter, Godown, GodownFilters, MovementPlan, ReportRecord, StageKey,
  StageSubmission, TransferRequest, TransferStatus, Questionnaire,
} from '@/types/domain';
import type { DataProviders } from '../providers/interfaces';
import { env } from '@/config/env';
import { localStore } from './localStore';

const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), env.seedLatencyMs));

// Lazy-load each seed file once (keeps the initial bundle small).
const cache = new Map<string, Promise<any>>();
const load = <T = any>(name: string, loader: () => Promise<any>): Promise<T> => {
  if (!cache.has(name)) cache.set(name, loader().then((m) => m.default ?? m));
  return cache.get(name)!;
};
const seed = {
  provenance: () => load('provenance', () => import('@/data/seed/provenance.json')),
  districts: () => load('districts', () => import('@/data/seed/districts.json')),
  mandals: () => load('mandals', () => import('@/data/seed/mandals.json')),
  periods: () => load('periods', () => import('@/data/seed/periods.json')),
  godowns: () => load('godowns', () => import('@/data/seed/godowns.json')),
  compartments: () => load('compartments', () => import('@/data/seed/compartments.json')),
  stock: () => load('stock', () => import('@/data/seed/stock-positions.json')),
  rents: () => load('rents', () => import('@/data/seed/rents.json')),
  ht: () => load('ht', () => import('@/data/seed/ht-rates.json')),
  conditions: () => load('conditions', () => import('@/data/seed/godown-conditions.json')),
  sidings: () => load('sidings', () => import('@/data/seed/railway-sidings.json')),
  metrics: () => load('metrics', () => import('@/data/seed/district-metrics.json')),
  snapshots: () => load('snapshots', () => import('@/data/seed/district-snapshots.json')),
  seasonal: () => load('seasonal', () => import('@/data/seed/seasonal-balance.json')),
  rateCard: () => load('rateCard', () => import('@/data/seed/rate-card.json')),
  questionnaire: () => load('questionnaire', () => import('@/data/seed/questionnaire.json')),
  assessments: () => load('assessments', () => import('@/data/seed/assessments.json')),
  intra: () => load('intra', () => import('@/data/seed/intra-district.json')),
  transfers: () => load('transfers', () => import('@/data/seed/transfers.json')),
  notifications: () => load('notifications', () => import('@/data/seed/notifications.json')),
  reports: () => load('reports', () => import('@/data/seed/report-history.json')),
};

async function godownGeo(): Promise<Map<string, Godown>> {
  const g = await seed.godowns();
  return new Map((g.records as Godown[]).map((x) => [x.id, x]));
}
/** Filter satellite records keyed by godownId with a district / mandal filter. */
async function byGeo<T extends { godownId: string }>(rows: T[], filter?: GeoFilter): Promise<T[]> {
  if (!filter?.districtId && !filter?.mandalId) return rows;
  const geo = await godownGeo();
  return rows.filter((r) => {
    const g = geo.get(r.godownId);
    if (!g) return false;
    if (filter.districtId && g.districtId !== filter.districtId) return false;
    if (filter.mandalId && g.mandalId !== filter.mandalId) return false;
    return true;
  });
}

const ASSESS_KEY = 'assessment-overrides';
const PLAN_KEY = 'movement-plans';
const TRANSFER_KEY = 'transfer-status';
const REPORT_KEY = 'report-history';
const NOTIF_KEY = 'notifications-read';

export function createSeedProvider(): DataProviders {
  return {
    kind: 'seed',
    master: {
      async getDistricts() { return delay((await seed.districts()).records); },
      async getMandals(filter) {
        const rows = (await seed.mandals()).records;
        return delay(filter?.districtId ? rows.filter((m: any) => m.districtId === filter.districtId) : rows);
      },
      async getPeriods() { const p = await seed.periods(); return delay({ periods: p.records, cycles: p.cycles }); },
      async getProvenance() { return delay((await seed.provenance()).records); },
    },
    godowns: {
      async getGodowns(filters?: GodownFilters) {
        let rows: Godown[] = (await seed.godowns()).records;
        if (filters?.districtId) rows = rows.filter((g) => g.districtId === filters.districtId);
        if (filters?.mandalId) rows = rows.filter((g) => g.mandalId === filters.mandalId);
        if (filters?.ownership) rows = rows.filter((g) => g.ownership === filters.ownership);
        if (filters?.type) rows = rows.filter((g) => g.type === filters.type);
        if (filters?.search) { const q = filters.search.toLowerCase(); rows = rows.filter((g) => g.name.toLowerCase().includes(q) || g.code.includes(q)); }
        return delay(rows);
      },
      async getGodownById(id) { return delay(((await seed.godowns()).records as Godown[]).find((g) => g.id === id) ?? null); },
      async getConditions(filter) { return delay(await byGeo((await seed.conditions()).records, filter)); },
      async getRailSidings(filter) { return delay(await byGeo((await seed.sidings()).records, filter)); },
    },
    storage: {
      async getCompartments(filter) {
        let rows: Compartment[] = (await seed.compartments()).records;
        if (filter?.godownId) rows = rows.filter((c) => c.godownId === filter.godownId);
        return delay(await byGeo(rows, filter));
      },
      async getRents(filter) { return delay(await byGeo((await seed.rents()).records, filter)); },
      async getHtRates(filter) { return delay(await byGeo((await seed.ht()).records, filter)); },
      async getRateCard() { return delay((await seed.rateCard()).record); },
    },
    stock: {
      async getStockPositions(filter) { return delay(await byGeo((await seed.stock()).records, filter)); },
      async getDistrictSnapshots(periodId) { return delay((await seed.snapshots()).records.filter((s: any) => s.periodId === periodId)); },
      async getDistrictMetrics() { return delay((await seed.metrics()).records); },
    },
    seasonal: {
      async getSeasonalBalance(filter) {
        const rows = (await seed.seasonal()).records;
        return delay(filter?.districtId ? rows.filter((r: any) => r.districtId === filter.districtId) : rows);
      },
    },
    assessment: {
      async getQuestionnaire(): Promise<Questionnaire> {
        const q = await seed.questionnaire();
        return delay({ questions: q.records, maxScore: q.maxScore, stages: q.stages });
      },
      async getAssessments(cycleId, filter) {
        const overrides = localStore.read<Record<string, AssessmentRecord>>(ASSESS_KEY, {});
        let rows: AssessmentRecord[] = (await seed.assessments()).records.filter((a: AssessmentRecord) => a.cycleId === cycleId);
        rows = rows.map((r) => overrides[`${cycleId}|${r.godownId}`] ?? r);
        return delay(await byGeo(rows, filter));
      },
      async saveStage(cycleId, godownId, stage: StageKey, submission: StageSubmission) {
        const overrides = localStore.read<Record<string, AssessmentRecord>>(ASSESS_KEY, {});
        const key = `${cycleId}|${godownId}`;
        const base: AssessmentRecord = overrides[key]
          ?? (await seed.assessments()).records.find((a: AssessmentRecord) => a.cycleId === cycleId && a.godownId === godownId)
          ?? { cycleId, godownId, stages: {}, prov: 'user-local' };
        const next: AssessmentRecord = { ...base, prov: 'user-local', stages: { ...base.stages, [stage]: submission } };
        overrides[key] = next;
        localStore.write(ASSESS_KEY, overrides);
        return delay(next);
      },
    },
    transfers: {
      async getTransferRequests() {
        const status = localStore.read<Record<string, TransferStatus>>(TRANSFER_KEY, {});
        return delay(((await seed.transfers()).approvals as TransferRequest[]).map((t) => (status[t.id] ? { ...t, status: status[t.id], prov: 'user-local' } : t)));
      },
      async updateTransferStatus(id, next) {
        const status = localStore.read<Record<string, TransferStatus>>(TRANSFER_KEY, {});
        status[id] = next; localStore.write(TRANSFER_KEY, status);
        const t = ((await seed.transfers()).approvals as TransferRequest[]).find((x) => x.id === id);
        if (!t) throw new Error(`Transfer ${id} not found`);
        return delay({ ...t, status: next, prov: 'user-local' });
      },
      async getMovementPlans() { return delay(localStore.read<MovementPlan[]>(PLAN_KEY, [])); },
      async saveMovementPlan(plan) {
        const plans = localStore.read<MovementPlan[]>(PLAN_KEY, []);
        const saved = { ...plan, prov: 'user-local' };
        localStore.write(PLAN_KEY, [saved, ...plans.filter((p) => p.id !== plan.id)].slice(0, 25));
        return delay(saved);
      },
    },
    intraDistrict: {
      async getIntraDistrict() { const d = await seed.intra(); return delay({ rsk: d.rsk, rskMandal: d.rskMandal, cmr: d.cmr, bufferMls: d.bufferMls, mlsFps: d.mlsFps }); },
    },
    reports: {
      async getReportHistory() {
        const local = localStore.read<ReportRecord[]>(REPORT_KEY, []);
        return delay([...local, ...(await seed.reports()).records]);
      },
      async addReportRecord(record) {
        const local = localStore.read<ReportRecord[]>(REPORT_KEY, []);
        localStore.write(REPORT_KEY, [{ ...record, prov: 'user-local' }, ...local].slice(0, 30));
        return delay(record);
      },
    },
    notifications: {
      async getNotifications() {
        const read = localStore.read<string[]>(NOTIF_KEY, []);
        return delay((await seed.notifications()).records.map((n: any) => ({ ...n, unread: n.unread && !read.includes(n.id) })));
      },
      async markRead(id) {
        const read = localStore.read<string[]>(NOTIF_KEY, []);
        if (!read.includes(id)) localStore.write(NOTIF_KEY, [...read, id]);
        return delay(undefined);
      },
    },
  };
}

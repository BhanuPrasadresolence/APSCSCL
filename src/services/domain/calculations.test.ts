/// <reference types="node" />
// Checks that the business formulas hold and that screens stay consistent with one another.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setProviders } from '@/services/data';
import { createSeedProvider } from '@/services/data/seed/seedProvider';
import { createApiProvider } from '@/services/data/api/apiProvider';
import { loadReferenceData } from './referenceService';
import { loadGodownDetails, summariseGodowns } from './godownService';
import { loadDistrictPositions, statusFor } from './positionService';
import { capacityNeeded, loadSeasonalModel } from './seasonalService';
import { loadRationalisation } from './rationalisationService';
import { buildSystemPlan, loadTransferContext } from './transferService';
import { loadAssessmentOverview } from './assessmentService';

beforeAll(() => {
  // serve the data/ files from disk, as a static host would
  globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/${String(url).replace(/^.*?data\//, 'data/')}`, 'utf8'))) as typeof fetch;
  const memory = new Map<string, string>();
  (globalThis as any).window = { localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) } };
  setProviders(createSeedProvider());
});

describe('formulas', () => {
  it('capacity needed = peak ÷ working fill limit', () => expect(capacityNeeded(85, 0.85)).toBeCloseTo(100));
  it('status bands', () => {
    expect(statusFor(9000, 8000)).toBe('Surplus');
    expect(statusFor(-9000, 8000)).toBe('Deficit');
    expect(statusFor(0, 8000)).toBe('Adequate');
  });
});

describe('one dataset behind every screen', () => {
  it('monthly balance reconciles and the cycle month equals godown stock', async () => {
    const ref = await loadReferenceData();
    const [model, godowns, positions] = await Promise.all([loadSeasonalModel(), loadGodownDetails(), loadDistrictPositions(ref.currentPeriod.id)]);
    model.months.forEach((m) => expect(m.closingMt).toBe(m.openingMt + m.arrivingMt - m.consumedMt + m.interDistrictMt));
    const held = summariseGodowns(godowns).heldMt;
    expect(positions.totals.stockMt).toBe(held);
    const cycleMonth = model.months[Number(ref.currentPeriod.asOf.slice(5, 7)) - 1];
    expect(Math.abs(cycleMonth.closingMt - held) / held).toBeLessThan(0.02);
    expect(positions.totals.surplus + positions.totals.adequate + positions.totals.deficit).toBe(ref.districts.length);
  });

  it('no godown or compartment is over capacity', async () => {
    (await loadGodownDetails()).forEach((g) => expect(g.heldMt).toBeLessThanOrEqual(g.capacityMt));
  });

  it('rationalisation never releases below the retain line', async () => {
    const r = await loadRationalisation();
    expect(r.retain.afterReleaseMt).toBeGreaterThanOrEqual(r.retain.retainMt);
    expect(r.kpis.rentFreed).toBeLessThanOrEqual(r.kpis.rentBill);
    expect(r.godowns.reduce((a, g) => a + g.releaseCount, 0)).toBe(r.kpis.releasable);
  });

  it('district filter narrows the model', async () => {
    const ref = await loadReferenceData();
    const one = await loadSeasonalModel({ districtId: ref.districts[0].id });
    expect(one.districts).toHaveLength(1);
    expect(one.kpis.capacityTodayMt).toBe(one.districts[0].capacityTodayMt);
  });

  it('movement plan never sends more than a district can spare or needs', async () => {
    const ctx = await loadTransferContext(1);
    const lines = buildSystemPlan(ctx);
    expect(lines.length).toBeGreaterThan(0);
    ctx.positions.forEach((p) => {
      const sent = lines.filter((l) => l.fromDistrictId === p.districtId).reduce((a, l) => a + l.quantityMt, 0);
      const got = lines.filter((l) => l.toDistrictId === p.districtId).reduce((a, l) => a + l.quantityMt, 0);
      expect(sent).toBeLessThanOrEqual(Math.max(0, p.surplusMt) + 50);
      expect(got).toBeLessThanOrEqual(Math.max(0, -p.surplusMt) + 50);
    });
  });

  it('assessment stages are submitted in order', async () => {
    const a = await loadAssessmentOverview('2026-08');
    a.rows.forEach((r) => {
      const s = r.record?.stages;
      if (s?.DM) expect(s.OWNER?.submittedOn! <= s.DM.submittedOn).toBe(true);
      if (s?.IO1) expect(s.DM).toBeDefined();
    });
  });
});

describe('API mode', () => {
  it('fails loudly instead of returning seed data', async () => {
    await expect((async () => createApiProvider().godowns.getGodowns())()).rejects.toThrow(/no endpoint configured/);
  });
});

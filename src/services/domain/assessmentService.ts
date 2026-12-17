// Godown assessment chain. Rules from the reference:
//   • four stages: Owner (self-assessment) → DM → IO-1 → IO-2; "a stage cannot start until the one before it has been submitted"
//   • the governing score is the latest submitted stage (IO-2 > IO-1 > DM > Owner)
//   • "Threshold breaches — fail whatever they score": a threshold question answered at its lowest option
//   • "Owner vs inspection": governing score − owner score; flagged when more than 5% apart
// Score bands other than "Fails minimum" are an assumption (businessRules.scoreBands).
import { businessRules } from '@/config/businessRules';
import { getProviders } from '@/services/data';
import type { AssessmentRecord, GodownDetail, Question, Questionnaire, StageKey, StageSubmission } from '@/types/domain';
import { indexBy } from '@/utils/collections';
import { loadGodownDetails } from './godownService';

export const STAGES: StageKey[] = ['OWNER', 'DM', 'IO1', 'IO2'];
export const STAGE_LABEL: Record<StageKey, { short: string; long: string }> = {
  OWNER: { short: 'Owner', long: 'Self-assessment' },
  DM: { short: 'DM', long: 'District Manager' },
  IO1: { short: 'IO-1', long: 'First Inspection Officer' },
  IO2: { short: 'IO-2', long: 'Second Inspection Officer' },
};

export function scoreOf(sub: StageSubmission | undefined, q: Questionnaire): number {
  if (!sub) return 0;
  return q.questions.reduce((a, question, i) => { const idx = sub.answers[i]; return a + (idx === null || idx === undefined || idx < 0 ? 0 : question.options[idx]?.score ?? 0); }, 0);
}
export function isBreach(question: Question, idx: number | null | undefined): boolean {
  if (!question.threshold || idx === null || idx === undefined || idx < 0) return false;
  const min = Math.min(...question.options.map((o) => o.score));
  return question.options[idx]?.score === min;
}
export const breachesOf = (sub: StageSubmission | undefined, q: Questionnaire) =>
  sub ? q.questions.filter((question, i) => isBreach(question, sub.answers[i])) : [];
export function bandFor(pct: number, breached: boolean): string {
  if (breached) return 'Fails minimum';
  return businessRules.scoreBands.find((b) => pct >= b.minPct)?.label ?? 'Fails minimum';
}
export const governingStage = (r: AssessmentRecord | undefined): StageKey | null =>
  r ? ([...STAGES].reverse().find((s) => r.stages[s]?.submitted) ?? null) : null;
export const openStage = (r: AssessmentRecord | undefined): StageKey | null =>
  STAGES.find((s) => !r?.stages[s]?.submitted) ?? null;

export interface AssessmentRow {
  godown: GodownDetail; record: AssessmentRecord | undefined;
  stageScores: Record<StageKey, number | 'Open' | null>; governing: StageKey | null; governingScore: number | null; scorePct: number | null;
  ownerScore: number | null; ownerGap: number | null; ownerGapPct: number | null; breaches: number; band: string | null;
  status: 'Open' | 'Complete'; rank: number | null;
}
export interface AssessmentOverview {
  questionnaire: Questionnaire; rows: AssessmentRow[];
  kpis: { godowns: number; ownerComplete: number; dmComplete: number; io1Complete: number; io2Complete: number; breaches: number; ownerGapFlagged: number };
  chain: { stage: StageKey; done: number; waiting: number; pct: number }[];
  prov: string[];
}

export function buildRow(godown: GodownDetail, record: AssessmentRecord | undefined, q: Questionnaire): AssessmentRow {
  const stageScores = {} as AssessmentRow['stageScores'];
  const open = openStage(record);
  STAGES.forEach((s) => { stageScores[s] = record?.stages[s]?.submitted ? scoreOf(record.stages[s], q) : s === open ? 'Open' : null; });
  const gov = governingStage(record);
  const govSub = gov ? record!.stages[gov] : undefined;
  const governingScore = gov ? scoreOf(govSub, q) : null;
  const ownerScore = record?.stages.OWNER?.submitted ? scoreOf(record.stages.OWNER, q) : null;
  const ownerGap = gov && gov !== 'OWNER' && ownerScore !== null && governingScore !== null ? governingScore - ownerScore : null;
  const breaches = breachesOf(govSub, q).length;
  const scorePct = governingScore !== null ? (governingScore / q.maxScore) * 100 : null;
  return {
    godown, record, stageScores, governing: gov, governingScore, scorePct, ownerScore, ownerGap,
    ownerGapPct: ownerGap !== null && ownerScore ? (Math.abs(ownerGap) / ownerScore) * 100 : null,
    breaches, band: scorePct === null ? null : bandFor(scorePct, breaches > 0), status: open ? 'Open' : 'Complete', rank: null,
  };
}

export async function loadAssessmentOverview(cycleId: string, districtId?: string): Promise<AssessmentOverview> {
  const p = getProviders();
  const [questionnaire, records, godowns] = await Promise.all([
    p.assessment.getQuestionnaire(), p.assessment.getAssessments(cycleId, { districtId }), loadGodownDetails({ districtId }),
  ]);
  const recBy = indexBy(records, (r) => r.godownId);
  const rows = godowns.map((g) => buildRow(g, recBy.get(g.id), questionnaire));
  // rank: highest governing % first, breaches last
  const ranked = rows.filter((r) => r.scorePct !== null).sort((a, b) => (a.breaches > 0 ? 1 : 0) - (b.breaches > 0 ? 1 : 0) || (b.scorePct! - a.scorePct!));
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const done = (s: StageKey) => records.filter((r) => r.stages[s]?.submitted).length;
  const chain = STAGES.map((s, i) => {
    const d = done(s);
    const waiting = i === 0 ? godowns.length - d : done(STAGES[i - 1]) - d;
    return { stage: s, done: d, waiting, pct: godowns.length ? (d / godowns.length) * 100 : 0 };
  });
  return {
    questionnaire, rows: rows.sort((a, b) => (b.breaches - a.breaches) || ((b.scorePct ?? -1) - (a.scorePct ?? -1))),
    kpis: {
      godowns: godowns.length, ownerComplete: done('OWNER'), dmComplete: done('DM'), io1Complete: done('IO1'), io2Complete: done('IO2'),
      breaches: rows.filter((r) => r.breaches > 0).length,
      ownerGapFlagged: rows.filter((r) => (r.ownerGapPct ?? 0) > businessRules.ownerGapFlagPct).length,
    },
    chain, prov: [...new Set([...(records[0] ? [records[0].prov] : []), ...(godowns[0] ? [godowns[0].prov] : []), ...questionnaire.questions.map((q) => q.prov)])],
  };
}

export interface GapLine { question: Question; index: number; owner: number | null; inspection: number | null; diff: number | null }
export function gapAnalysis(record: AssessmentRecord | undefined, q: Questionnaire): { stage: StageKey | null; lines: GapLine[]; byCategory: { category: string; count: number; diff: number }[] } {
  const gov = governingStage(record);
  const own = record?.stages.OWNER; const insp = gov && gov !== 'OWNER' ? record!.stages[gov] : undefined;
  const val = (sub: StageSubmission | undefined, i: number, question: Question) => { const idx = sub?.answers[i]; return idx === null || idx === undefined || idx < 0 ? null : question.options[idx]?.score ?? null; };
  const lines = q.questions.map((question, i) => { const o = val(own, i, question); const s = val(insp, i, question); return { question, index: i, owner: o, inspection: s, diff: o !== null && s !== null ? s - o : null }; });
  const cats = [...new Set(q.questions.map((x) => x.category))];
  return {
    stage: insp ? gov : null, lines,
    byCategory: cats.map((c) => { const ls = lines.filter((l) => l.question.category === c && (l.diff ?? 0) !== 0); return { category: c, count: ls.length, diff: ls.reduce((a, l) => a + (l.diff ?? 0), 0) }; }),
  };
}

export async function loadGodownHistory(godownId: string, cycleIds: string[]): Promise<{ cycleId: string; stage: StageKey | null; pct: number | null; breaches: number }[]> {
  const p = getProviders();
  const q = await p.assessment.getQuestionnaire();
  return Promise.all(cycleIds.map(async (c) => {
    const rec = (await p.assessment.getAssessments(c)).find((r) => r.godownId === godownId);
    const gov = governingStage(rec);
    return { cycleId: c, stage: gov, pct: gov ? (scoreOf(rec!.stages[gov], q) / q.maxScore) * 100 : null, breaches: gov ? breachesOf(rec!.stages[gov], q).length : 0 };
  }));
}

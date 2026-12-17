import { useEffect, useState } from 'react';
import { useAssessmentOverview, useGodownHistory } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { STAGES, STAGE_LABEL, gapAnalysis, isBreach, openStage, scoreOf, breachesOf, type AssessmentOverview, type AssessmentRow } from '@/services/domain/assessmentService';
import { getProviders } from '@/services/data';
import type { StageKey, StageSubmission } from '@/types/domain';
import { Async, Chip, Empty, Meter, PageHead, Panel, ProvenanceNote, Select, useToast } from '@/components/common/ui';
import { GodownProfile } from '@/components/profiles/GodownProfile';
import { fmtDate, fmtNum, fmtSigned } from '@/utils/format';

type Tab = 'Assessment' | 'Gap Analysis' | 'History';
type Filter = 'All' | 'Unanswered' | 'Threshold breaches' | 'Differs from inspection';

export default function GodownAssessmentPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const cycle = ref.cycles.some((c) => c.id === geo.get('cycle')) ? geo.get('cycle') : ref.cycles[0].id;
  const [version, setVersion] = useState(0);
  const state = useAssessmentOverview(cycle, geo.districtId || undefined, version);
  return (
    <div className="page">
      <PageHead title="Godown Assessment" subtitle="APSCSCL's questionnaire — four stages, scored, photographed and ranked">
        <Select label="Cycle" value={cycle} onChange={(v) => geo.set({ cycle: v })} options={ref.cycles.map((c) => ({ value: c.id, label: c.label }))} />
        <Select label="District" value={geo.districtId} onChange={(v) => geo.set({ district: v, godown: null })} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => geo.reset()}>↻ Reset</button>
      </PageHead>
      <Async state={state}>{(a) => {
        const list = [...a.rows].sort((x, y) => x.godown.name.localeCompare(y.godown.name));
        const row = a.rows.find((r) => r.godown.id === geo.get('godown')) ?? a.rows[0];
        if (!row) return <Empty>No godowns in this district.</Empty>;
        return <Workspace key={`${cycle}|${row.godown.id}`} a={a} row={row} cycle={cycle} version={version}
          picker={<Select label="Godown" value={row.godown.id} onChange={(v) => geo.set({ godown: v })} options={list.map((r) => ({ value: r.godown.id, label: `${r.godown.name}${r.scorePct !== null ? ` · ${Math.round(r.scorePct)}%` : ''}` }))} />}
          onSaved={() => { geo.set({ godown: row.godown.id }); setVersion((v) => v + 1); }} />;
      }}</Async>
    </div>
  );
}

function Workspace({ a, row, cycle, picker, onSaved, version }: { a: AssessmentOverview; row: AssessmentRow; cycle: string; picker: React.ReactNode; onSaved: () => void; version: number }) {
  const ref = useReference();
  const toast = useToast();
  const q = a.questionnaire;
  const open = openStage(row.record);
  const [stage, setStage] = useState<StageKey>(open ?? 'IO2');
  const [tab, setTab] = useState<Tab>('Assessment');
  const [category, setCategory] = useState(q.questions[0].category);
  const [filter, setFilter] = useState<Filter>('All');
  const [profile, setProfile] = useState(false);
  const submitted = row.record?.stages[stage];
  const editable = stage === open;
  const draftKey = `apscscl-demo:draft:${cycle}:${row.godown.id}:${stage}`;
  const blank = () => q.questions.map(() => null as number | null);
  const load = (): { answers: (number | null)[]; remarks: Record<string, string>; photos: Record<string, string> } => {
    if (submitted) return { answers: submitted.answers, remarks: submitted.remarks ?? {}, photos: {} };
    try { const d = JSON.parse(localStorage.getItem(draftKey) ?? 'null'); if (d) return d; } catch { /* ignore a corrupt draft */ }
    return { answers: blank(), remarks: {}, photos: {} };
  };
  const [form, setForm] = useState(load);
  useEffect(() => { setForm(load()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [stage, submitted]);
  const update = (next: typeof form) => { setForm(next); if (editable) localStorage.setItem(draftKey, JSON.stringify(next)); };

  const current: StageSubmission = { submitted: false, submittedOn: '', by: '', answers: form.answers };
  const score = scoreOf(current, q);
  const answered = form.answers.filter((x) => x !== null && x >= 0).length;
  const breaches = breachesOf(current, q).length;
  const gap = gapAnalysis(row.record, q);
  const history = useGodownHistory(row.godown.id, ref.cycles.map((c) => c.id), version);
  const differs = new Set(gap.lines.filter((l) => (l.diff ?? 0) !== 0).map((l) => l.index));
  const categories = [...new Set(q.questions.map((x) => x.category))];
  const shown = q.questions.map((question, i) => ({ question, i })).filter(({ question, i }) => question.category === category && (
    filter === 'All' ? true : filter === 'Unanswered' ? form.answers[i] === null : filter === 'Threshold breaches' ? isBreach(question, form.answers[i]) : differs.has(i)));

  const submit = async () => {
    if (answered < q.questions.length) { toast(`Answer all ${q.questions.length} questions first — ${q.questions.length - answered} left.`); setFilter('Unanswered'); const first = form.answers.findIndex((x) => x === null); setCategory(q.questions[first].category); return; }
    try {
      await getProviders().assessment.saveStage(cycle, row.godown.id, stage, { submitted: true, submittedOn: new Date().toISOString().slice(0, 10), by: STAGE_LABEL[stage].long, answers: form.answers, remarks: form.remarks });
      localStorage.removeItem(draftKey);
      toast(`${STAGE_LABEL[stage].long} submitted (saved in this browser only).`);
      onSaved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save'); }
  };

  return (
    <>
      <Panel>
        <div className="filters" style={{ justifyContent: 'space-between' }}>
          <div><button type="button" className="link" onClick={() => setProfile(true)}>{row.godown.name}</button><span className="sub">{row.godown.mandalName} · {row.godown.typeLabel} · {fmtNum(row.godown.capacityMt)} MT · {row.godown.compartments} compartments</span></div>
          <div><span className="sub">{STAGE_LABEL[stage].short} score</span><b>{fmtNum(score)} / {q.maxScore}</b></div>
          <div><span className="sub">Status</span>{row.breaches ? <Chip value="bad" label="Needs attention" /> : <Chip value={row.status} />}</div>
          <div><span className="sub">Rank</span><b>{row.rank ? `${row.rank} of ${a.kpis.godowns}` : '—'}</b></div>
          <div><span className="sub">Governed by</span><b>{row.governing ? STAGE_LABEL[row.governing].short : '—'}</b></div>
          {picker}
        </div>
      </Panel>
      <div className="stagebar">
        {STAGES.map((s, i) => {
          const done = row.record?.stages[s]?.submitted; const locked = !done && s !== open;
          return (
            <button type="button" key={s} className={`stage ${stage === s ? 'current' : ''} ${done ? 'done' : ''}`} disabled={locked} onClick={() => setStage(s)}>
              <span className="n">{done ? '✓' : i + 1}</span>
              <span><b>{STAGE_LABEL[s].long}</b><span className="sub">{done ? `Submitted ${fmtDate(row.record!.stages[s]!.submittedOn)}` : locked ? 'Locked' : 'Open'}</span></span>
            </button>
          );
        })}
      </div>
      <div className="tabs" role="tablist">{(['Assessment', 'Gap Analysis', 'History'] as Tab[]).map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === 'Assessment' && (
        <>
          <div className="filters">{categories.map((c) => {
            const idx = q.questions.map((x, i) => (x.category === c ? i : -1)).filter((i) => i >= 0);
            return <button type="button" key={c} className={`btn ${category === c ? 'primary' : ''}`} onClick={() => setCategory(c)}>{c} {idx.filter((i) => form.answers[i] !== null).length}/{idx.length}</button>;
          })}</div>
          <div className="filters">{(['All', 'Unanswered', 'Threshold breaches', 'Differs from inspection'] as Filter[]).map((f) => <button type="button" key={f} className={`btn sm ${filter === f ? 'primary' : ''}`} onClick={() => setFilter(f)}>{f}</button>)}</div>
          {!editable && <div className="callout">This stage has been submitted and is read-only.</div>}
          {!shown.length && <Empty>No questions match this filter in {category}.</Empty>}
          {shown.map(({ question, i }) => (
            <div key={question.id} className="question">
              <h3>{i + 1}. {question.text}</h3>
              <span className="chip info">{question.tag}</span> <span className="note">max {question.maxScore}</span>{' '}
              {question.threshold && <span className="chip warn">threshold</span>}{' '}
              {form.answers[i] === null && <span className="neg">not answered</span>}{' '}
              {isBreach(question, form.answers[i]) && <span className="chip bad">threshold breach</span>}
              <div className="options" role="radiogroup" aria-label={question.text}>
                {question.options.map((o, oi) => (
                  <label key={o.label} className={`option ${form.answers[i] === oi ? 'selected' : ''}`}>
                    <input type="radio" name={`${question.id}-${stage}`} disabled={!editable} checked={form.answers[i] === oi}
                      onChange={() => { const answers = [...form.answers]; answers[i] = oi; update({ ...form, answers }); }} />
                    {o.label}<b>{o.score}</b>
                  </label>
                ))}
              </div>
              <div className="filters">
                <input className="input" style={{ flex: 1 }} placeholder="Remark – optional" aria-label={`Remark for question ${i + 1}`} disabled={!editable} value={form.remarks[question.id] ?? ''} onChange={(e) => update({ ...form, remarks: { ...form.remarks, [question.id]: e.target.value } })} />
                {editable && <label className="btn">📷 {form.photos[question.id] ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) update({ ...form, photos: { ...form.photos, [question.id]: f.name } }); }} /></label>}
                {form.photos[question.id] && <span className="note">{form.photos[question.id]} (name kept locally; not uploaded)</span>}
              </div>
            </div>
          ))}
          <div className="scorebar">
            <div><span className="sub">{STAGE_LABEL[stage].short} score</span><b style={{ fontSize: '1.2rem' }}>{fmtNum(score)} / {q.maxScore}</b></div>
            <div style={{ flex: 1, minWidth: 140 }}><Meter pct={(answered / q.questions.length) * 100} /></div>
            <span className="note">{answered} of {q.questions.length} answered · {breaches ? `${breaches} threshold breach(es)` : 'no threshold breaches'}</span>
            <button type="button" className="btn green" disabled={!editable} onClick={submit}>Submit {STAGE_LABEL[stage].short}</button>
          </div>
        </>
      )}

      {tab === 'Gap Analysis' && (
        <Panel title="Owner vs inspection" subtitle={gap.stage ? `Comparing self-assessment with ${STAGE_LABEL[gap.stage].long}` : 'No inspection stage has been submitted yet.'}>
          {!gap.stage ? <Empty>A gap analysis appears once a District Manager or inspector has submitted.</Empty> : (
            <>
              <div className="tiles">{gap.byCategory.map((c) => <div key={c.category} className="tile"><b className={c.diff < 0 ? 'neg' : 'pos'}>{fmtSigned(c.diff)}</b><small>{c.category} · {c.count} question(s) differ</small></div>)}</div>
              <div className="table-wrap"><table className="data"><thead><tr><th>#</th><th>Question</th><th>Category</th><th className="num">Owner</th><th className="num">Inspection</th><th className="num">Difference</th></tr></thead>
                <tbody>{gap.lines.filter((l) => (l.diff ?? 0) !== 0).map((l) => <tr key={l.question.id} className="click" onClick={() => { setTab('Assessment'); setCategory(l.question.category); setFilter('Differs from inspection'); }}><td>{l.index + 1}</td><td>{l.question.text}</td><td>{l.question.category}</td><td className="num">{l.owner}</td><td className="num">{l.inspection}</td><td className={`num ${l.diff! < 0 ? 'neg' : 'pos'}`}>{fmtSigned(l.diff)}</td></tr>)}</tbody></table></div>
              {!differs.size && <Empty>The inspection agrees with the self-assessment.</Empty>}
            </>
          )}
        </Panel>
      )}

      {tab === 'History' && (
        <Panel title="History across cycles">
          <Async state={history}>{(h) => (
            <div className="table-wrap"><table className="data"><thead><tr><th>Cycle</th><th>Governing stage</th><th>Score %</th><th className="num">Threshold breaches</th></tr></thead>
              <tbody>{h.map((x) => <tr key={x.cycleId}><td>{ref.cycles.find((c) => c.id === x.cycleId)?.label}</td><td>{x.stage ? STAGE_LABEL[x.stage].long : 'Not assessed'}</td><td><Meter pct={x.pct} /></td><td className="num">{x.breaches}</td></tr>)}</tbody></table></div>
          )}</Async>
        </Panel>
      )}
      <ProvenanceNote ids={a.prov} />
      {profile && <GodownProfile godownId={row.godown.id} onClose={() => setProfile(false)} />}
    </>
  );
}

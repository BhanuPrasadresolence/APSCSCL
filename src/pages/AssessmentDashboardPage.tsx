import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAssessmentOverview } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { STAGES, STAGE_LABEL, type AssessmentRow } from '@/services/domain/assessmentService';
import { Async, Chip, Kpi, Meter, PageHead, Panel, ProvenanceNote, Select } from '@/components/common/ui';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { GodownProfile } from '@/components/profiles/GodownProfile';
import { fmtNum, fmtSigned } from '@/utils/format';

const OPTIONAL = ['Owner vs Inspection', 'Band', 'Status'] as const;

export default function AssessmentDashboardPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const cycle = ref.cycles.some((c) => c.id === geo.get('cycle')) ? geo.get('cycle') : ref.cycles[0].id;
  const band = geo.get('band');
  const status = geo.get('status');
  const [hidden, setHidden] = useState<string[]>([]);
  const [showCols, setShowCols] = useState(false);
  const [profile, setProfile] = useState('');
  const state = useAssessmentOverview(cycle, geo.districtId || undefined);
  const navigate = useNavigate();
  const assess = (id: string) => navigate(`/godown-assessment?godown=${id}&cycle=${cycle}`);

  return (
    <div className="page">
      <PageHead title="Assessment Dashboard" subtitle="Where every godown sits in the inspection chain, and how it ranks.">
        <Select label="Cycle" value={cycle} onChange={(v) => geo.set({ cycle: v })} options={ref.cycles.map((c) => ({ value: c.id, label: c.label }))} />
        <Select label="District" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => geo.reset()}>↻ Reset</button>
      </PageHead>
      <Async state={state}>{(a) => {
        const rows = a.rows.filter((r) => (!band || (band === 'none' ? !r.band : r.band === band)) && (!status || r.status === status));
        const bands = [...new Set(a.rows.map((r) => r.band).filter((b): b is string => !!b))].sort();
        const cell = (v: number | 'Open' | null) => v === 'Open' ? <span className="chip Open">Open</span> : v === null ? <span>–</span> : <span className="chip ok">{fmtNum(v)}</span>;
        const columns: Column<AssessmentRow>[] = [
          { key: 'i', header: '#', cell: (_r, i) => i + 1, exportValue: () => '' },
          { key: 'godown', header: 'Godown', cell: (r) => <><button type="button" className="link" onClick={(e) => { e.stopPropagation(); setProfile(r.godown.id); }}>{r.godown.name}</button><span className="sub">{r.godown.mandalName} · {fmtNum(r.godown.capacityMt)} MT</span></>, sortValue: (r) => r.godown.name, searchValue: (r) => `${r.godown.name} ${r.godown.districtName} ${r.godown.mandalName}` },
          { key: 'district', header: 'District', cell: (r) => r.godown.districtName, sortValue: (r) => r.godown.districtName },
          { key: 'cap', header: 'Capacity (MT)', num: true, cell: (r) => fmtNum(r.godown.capacityMt), sortValue: (r) => r.godown.capacityMt },
          ...STAGES.map<Column<AssessmentRow>>((s) => ({ key: s, header: STAGE_LABEL[s].short, cell: (r) => cell(r.stageScores[s]), sortValue: (r) => (typeof r.stageScores[s] === 'number' ? (r.stageScores[s] as number) : -1), exportValue: (r) => String(r.stageScores[s] ?? '–') })),
          { key: 'gov', header: 'Governing score', num: true, cell: (r) => (r.governingScore === null ? 'Not assessed' : `${fmtNum(r.governingScore)} / ${a.questionnaire.maxScore}`), sortValue: (r) => r.governingScore ?? -1 },
          { key: 'pct', header: 'Score %', cell: (r) => <Meter pct={r.scorePct} />, sortValue: (r) => (r.scorePct === null ? -1 : Math.round(r.scorePct * 10) / 10) },
          { key: 'gap', header: 'Owner vs Inspection', cell: (r) => (r.ownerGap === null ? '–' : <><span className={r.ownerGap < 0 ? 'neg' : 'pos'}>{fmtSigned(r.ownerGap)}</span><span className="sub">{fmtNum(r.ownerScore)} → {fmtNum(r.governingScore)}</span></>), sortValue: (r) => r.ownerGap, hidden: hidden.includes('Owner vs Inspection') },
          { key: 'band', header: 'Band', cell: (r) => (r.band ? <Chip value={r.band === 'Fails minimum' ? 'bad' : 'ok'} label={r.band} /> : '–'), sortValue: (r) => r.band ?? '', hidden: hidden.includes('Band') },
          { key: 'status', header: 'Status', cell: (r) => <Chip value={r.status} />, sortValue: (r) => r.status, hidden: hidden.includes('Status') },
          { key: 'action', header: 'Action', cell: (r) => <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); assess(r.godown.id); }}>Assess</button> },
        ];
        const k = a.kpis;
        return (
          <>
            <div className="kpis">
              <Kpi icon="⌂" label="Godowns" value={k.godowns} sub={geo.districtId ? ref.districtById.get(geo.districtId)?.name : 'All 26 districts'} />
              <Kpi icon="✓" tone="green" label="Owner Complete" value={k.ownerComplete} sub="Self-assessment" />
              <Kpi icon="✓" tone="orange" label="DM Complete" value={k.dmComplete} sub="District manager" />
              <Kpi icon="✓" tone="purple" label="IO-1 Complete" value={k.io1Complete} sub="First inspection officer" />
              <Kpi icon="✓" tone="green" label="IO-2 Complete" value={k.io2Complete} sub="Second inspection officer" />
              <Kpi icon="▲" tone="red" label="Threshold Breaches" value={k.breaches} sub="Fail whatever they score" onClick={() => geo.set({ band: 'Fails minimum' })} />
            </div>
            <Panel title="Where every godown sits in the chain" subtitle="Self-assessment, district, then two state inspections.">
              <DataTable rows={rows} columns={columns} rowKey={(r) => r.godown.id} exportName={`assessment-${cycle}`} noun="godowns" searchPlaceholder="Search godown, district…" onRowClick={(r) => assess(r.godown.id)}
                tools={<>
                  <Select label="Band" value={band} onChange={(v) => geo.set({ band: v })} options={[{ value: '', label: 'All bands' }, ...bands.map((b) => ({ value: b, label: b })), { value: 'none', label: 'Not assessed' }]} />
                  <Select label="Status" value={status} onChange={(v) => geo.set({ status: v })} options={[{ value: '', label: 'All' }, { value: 'Open', label: 'Open' }, { value: 'Complete', label: 'Complete' }]} />
                  <span className="rel">
                    <button type="button" className="btn" aria-expanded={showCols} onClick={() => setShowCols((s) => !s)}>◫ Columns ▾</button>
                    {showCols && <span className="menu" style={{ width: 200, padding: 10, display: 'grid', gap: 8 }}>{OPTIONAL.map((c) => <label key={c}><input type="checkbox" checked={!hidden.includes(c)} onChange={() => setHidden((h) => (h.includes(c) ? h.filter((x) => x !== c) : [...h, c]))} /> {c}</label>)}</span>}
                  </span>
                </>} />
            </Panel>
            <Panel title="Where the chain is stuck">
              {a.chain.map((c) => (
                <div key={c.stage} className="chain-row">
                  <span className="chip info">{STAGE_LABEL[c.stage].short}</span><span>{STAGE_LABEL[c.stage].long}</span>
                  <span className="pos">{c.done} done</span><span className="note">{c.waiting} waiting</span><Meter pct={c.pct} />
                </div>
              ))}
              <div className="callout" style={{ marginTop: 8 }}>A stage cannot start until the one before it has been submitted, so the queue above reads top to bottom. {k.ownerGapFlagged} godown(s) have a self-assessment more than 5% away from what the inspection found.</div>
            </Panel>
            <ProvenanceNote ids={a.prov} />
          </>
        );
      }}</Async>
      {profile && <GodownProfile godownId={profile} onClose={() => setProfile('')} />}
    </div>
  );
}

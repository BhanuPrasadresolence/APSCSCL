import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useOverview } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import type { OverviewData, Recommendation } from '@/services/domain/overviewService';
import type { DistrictPosition } from '@/services/domain/positionService';
import { Async, Chip, Kpi, PageHead, Panel, ProvenanceNote, Select, SidePane, KV } from '@/components/common/ui';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { DistrictMap, STATUS_FILL } from '@/components/charts/DistrictMap';
import { fmtLmt, fmtNum, fmtPct, fmtRupees, fmtSignedLmt } from '@/utils/format';

const TABS = ['All Districts', 'Highest Surplus', 'Highest Deficit', 'Lowest Coverage'] as const;
export const positionColumns: Column<DistrictPosition>[] = [
  { key: 'i', header: '#', cell: (_r, i) => i + 1, exportValue: () => '' },
  { key: 'name', header: 'District', cell: (r) => <b>{r.name}</b>, sortValue: (r) => r.name, searchValue: (r) => r.name },
  { key: 'stock', header: 'Stock (LMT)', num: true, cell: (r) => fmtLmt(r.stockMt), sortValue: (r) => r.stockMt },
  { key: 'demand', header: 'Requirement (LMT)', num: true, cell: (r) => fmtLmt(r.requirementMt), sortValue: (r) => r.requirementMt },
  { key: 'surplus', header: 'Surplus / Deficit (LMT)', num: true, cell: (r) => <span className={r.surplusMt < 0 ? 'neg' : 'pos'}>{fmtSignedLmt(r.surplusMt)}</span>, sortValue: (r) => r.surplusMt },
  { key: 'cover', header: 'Coverage (days)', num: true, cell: (r) => Math.round(r.coverageDays), sortValue: (r) => Math.round(r.coverageDays) },
  { key: 'status', header: 'Status', cell: (r) => <Chip value={r.status} />, sortValue: (r) => r.status },
];
export function tabRows(rows: DistrictPosition[], tab: (typeof TABS)[number]) {
  const c = [...rows];
  if (tab === 'Highest Surplus') return c.sort((a, b) => b.surplusMt - a.surplusMt);
  if (tab === 'Highest Deficit') return c.sort((a, b) => a.surplusMt - b.surplusMt);
  if (tab === 'Lowest Coverage') return c.sort((a, b) => a.coverageDays - b.coverageDays);
  return c.sort((a, b) => a.name.localeCompare(b.name));
}
export function DistrictTabs({ value, onChange }: { value: (typeof TABS)[number]; onChange: (t: (typeof TABS)[number]) => void }) {
  return <div className="tabs" style={{ marginBottom: 8 }}>{TABS.map((t) => <button type="button" key={t} className={value === t ? 'active' : ''} onClick={() => onChange(t)}>{t}</button>)}</div>;
}
export type DistrictTab = (typeof TABS)[number];

const yoy = (now: number, prev: number | undefined) => (prev ? `${now >= prev ? '▲' : '▼'} ${Math.abs(((now - prev) / prev) * 100).toFixed(0)}% vs last year` : 'No prior-year figure');

export default function OverviewPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const periodId = ref.periods.some((p) => p.id === geo.get('period')) ? geo.get('period') : ref.currentPeriod.id;
  const period = ref.periods.find((p) => p.id === periodId)!;
  const state = useOverview(periodId, geo.districtId || undefined);
  const navigate = useNavigate();
  const [tab, setTab] = useState<DistrictTab>('All Districts');
  const [cost, setCost] = useState(false);
  const fys = [...new Set(ref.periods.map((p) => p.fy))];
  const setPeriod = (fy: string, season: string) => {
    const p = ref.periods.find((x) => x.fy === fy && x.season === season) ?? ref.periods.find((x) => x.fy === fy);
    if (p) geo.set({ period: p.id });
  };
  const openDistrict = (id: string) => navigate(`/statewide?district=${id}&period=${periodId}`);

  return (
    <div className="page">
      <PageHead title="Overview" subtitle="Track statewide storage, stock, and demand.">
        <Select label="Financial Year" value={period.fy} onChange={(fy) => setPeriod(fy, period.season)} options={fys.map((f) => ({ value: f, label: f }))} />
        <Select label="Season" value={period.season} onChange={(s) => setPeriod(period.fy, s)} options={ref.periods.filter((p) => p.fy === period.fy).map((p) => ({ value: p.season, label: p.season }))} />
        <Select label="Districts" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        <button type="button" className="btn" title="Reset filters" onClick={() => { geo.reset(); state.reload(); }}>↻ Reset</button>
      </PageHead>
      <Async state={state}>{(d) => <OverviewBody d={d} districtId={geo.districtId} tab={tab} setTab={setTab} onDistrict={openDistrict} onCost={() => setCost(true)} />}</Async>
      {cost && state.data && (
        <SidePane title="Annual storage cost breakdown" onClose={() => setCost(false)}>
          <CostBreakdown d={state.data} />
        </SidePane>
      )}
    </div>
  );
}

function CostBreakdown({ d }: { d: OverviewData }) {
  const rent = d.positions.rows.length;
  return (
    <>
      <div className="callout">Estimated annual cost = rent on hired space + handling on annual throughput (throughput × (load-out + stack-in)). This formula is an assumption; the reference shows only the total.</div>
      <KV rows={[['Total estimate', fmtRupees(d.storageCost)], ['Districts in scope', rent], ['Godowns in scope', d.godowns.count], ['Hired capacity', `${fmtNum(d.godowns.hiredCapacityMt)} MT`], ['Owned capacity', `${fmtNum(d.godowns.ownedCapacityMt)} MT`]]} />
      <Link to="/rationalisation">See where rent can be saved →</Link>
    </>
  );
}

function OverviewBody({ d, districtId, tab, setTab, onDistrict, onCost }: { d: OverviewData; districtId: string; tab: DistrictTab; setTab: (t: DistrictTab) => void; onDistrict: (id: string) => void; onCost: () => void }) {
  const t = d.positions.totals;
  const all = new Map(d.positions.rows.map((r) => [r.districtId, r]));
  const navigate = useNavigate();
  return (
    <>
      <div className="kpis">
        <Kpi icon="▤" tone="purple" label="Milled Rice (Produced)" value={fmtLmt(t.millsOutputMt)} unit="LMT" sub={yoy(t.millsOutputMt, t.prevMillsOutputMt)} />
        <Kpi icon="⌂" tone="orange" label="Acknowledged at Buffer Godowns" value={fmtLmt(t.acknowledgedMt)} unit="LMT" sub={yoy(t.acknowledgedMt, t.prevAcknowledgedMt)} />
        <Kpi icon="▥" tone="blue" label="Buffer Godown Utilised vs Capacity" value={`${fmtLmt(d.godowns.heldMt)} / ${fmtLmt(d.godowns.capacityMt)}`} unit="LMT" sub={`${fmtPct(d.godowns.utilisationPct)} utilised (current stock)`} onClick={() => navigate('/rationalisation')} />
        <Kpi icon="⚖" tone="green" label="Surplus / Deficit" value={<span className={t.surplusMt < 0 ? 'neg' : 'pos'}>{fmtSignedLmt(t.surplusMt)}</span>} unit="LMT" sub={`${Math.round(t.coverageDays)} days coverage`} onClick={() => navigate('/statewide')} />
        <Kpi icon="₹" tone="red" label="Est. Annual Storage Cost" value={fmtRupees(d.storageCost)} sub="View cost breakdown" onClick={onCost} />
      </div>

      <div className="grid-2">
        <Panel title="District-wise Position" subtitle="Surplus / deficit by district. Select a district to open its profile." actions={<Link className="btn" to="/statewide?view=map">⤢ Explore Full Map</Link>}>
          <DistrictMap selectedId={districtId || undefined} onSelect={onDistrict}
            fill={(id) => { const r = all.get(id); return r ? STATUS_FILL[r.status] : '#dbe3ec'; }}
            tooltip={(id) => { const r = all.get(id); return r ? `${r.name}: ${fmtSignedLmt(r.surplusMt)} LMT, ${r.status}` : 'Outside current filter'; }}
            legend={[{ color: STATUS_FILL.Surplus, label: 'Surplus' }, { color: STATUS_FILL.Adequate, label: 'Adequate' }, { color: STATUS_FILL.Deficit, label: 'Deficit' }]} />
        </Panel>
        <Panel title="District Overview" actions={<Link to="/statewide">View All Districts →</Link>}>
          <DistrictTabs value={tab} onChange={setTab} />
          <DataTable key={tab} rows={tabRows(d.positions.rows, tab)} columns={positionColumns} rowKey={(r) => r.districtId} onRowClick={(r) => onDistrict(r.districtId)} searchPlaceholder="Search districts…" noun="districts" />
        </Panel>
      </div>

      <div className="grid-side">
        <Panel title="Storage & Movement Overview" actions={<Link to="/intra-district">View Details →</Link>}>
          <div className="kpis">
            <Kpi tone="blue" label="Buffer Godowns" value={`${d.godowns.operational} / ${d.godowns.count}`} sub={`${d.godowns.count - d.godowns.operational} under maintenance`} onClick={() => navigate('/assessment')} />
            <Kpi tone="purple" label="Mills" value={`${d.network.millsOperational} / ${d.network.mills}`} sub="operational" onClick={() => navigate('/intra-district/cmr')} />
            <Kpi tone="green" label="MLS Points" value={fmtNum(d.network.mlsPoints)} sub="active" onClick={() => navigate('/intra-district/buffer')} />
            <Kpi tone="green" label="FPS (Fair Price Shops)" value={fmtNum(d.network.fps)} sub={`${d.network.fpsUnderWatch} under watch`} onClick={() => navigate('/intra-district/fps')} />
            <Kpi tone="orange" label="In-transit Stock" value={fmtLmt(d.network.inTransitMt)} unit="LMT" sub={`${d.network.trucks} trucks · ${d.network.delayed} delayed`} onClick={() => navigate('/intra-district/buffer')} />
          </div>
        </Panel>
        <Panel title="Compliance Overview" actions={<Link to="/assessment">View Details →</Link>}>
          <div style={{ display: 'flex', height: 14, borderRadius: 8, overflow: 'hidden', marginBottom: 8 }} role="img" aria-label="Compliance split">
            <span style={{ width: `${d.compliance.compliantPct}%`, background: '#1f9d63' }} /><span style={{ width: `${d.compliance.minorPct}%`, background: '#f0a63a' }} /><span style={{ width: `${d.compliance.nonCompliantPct}%`, background: '#e0483f' }} />
          </div>
          <KV rows={[['Compliant', fmtPct(d.compliance.compliantPct)], ['Minor issues', fmtPct(d.compliance.minorPct)], ['Non-compliant', fmtPct(d.compliance.nonCompliantPct)], ['Incidents', d.compliance.incidents], ['Anomalies', d.compliance.anomalies]]} />
        </Panel>
      </div>

      <Actions items={d.recommendations} />
      <ProvenanceNote ids={d.prov} />
    </>
  );
}

function Actions({ items }: { items: Recommendation[] }) {
  const [tab, setTab] = useState<Recommendation['category']>('AI Recommended');
  const list = items.filter((i) => i.category === tab);
  return (
    <Panel id="actions" title="Actions" subtitle="Rule-based suggestions computed from the demo data.">
      <div className="tabs" style={{ marginBottom: 10 }}>
        {(['AI Recommended', 'General'] as const).map((c) => <button type="button" key={c} className={tab === c ? 'active' : ''} onClick={() => setTab(c)}>{c} ({items.filter((i) => i.category === c).length})</button>)}
      </div>
      {!list.length && <div className="state">No actions in this group.</div>}
      <div className="grid-2">
        {list.map((r) => (
          <div key={r.id} className="panel">
            <div className="panel-head" style={{ marginBottom: 4 }}><h3>{r.title}</h3><Chip value={r.priority} /></div>
            <p className="note">{r.detail}</p>
            <KV rows={[['Impact', r.impact], ['Timeline', r.timeline], [r.valueLabel, r.value]]} />
            <Link className="btn sm" to={r.link.districtId ? `${r.link.to}?district=${r.link.districtId}` : r.link.to}>Review</Link>
          </div>
        ))}
      </div>
    </Panel>
  );
}

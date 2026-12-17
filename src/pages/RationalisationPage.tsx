import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCompartments, useRationalisation } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { monthLabel, type GodownRelease, type RationalisationResult } from '@/services/domain/rationalisationService';
import { Async, Kpi, KV, Meter, PageHead, Panel, ProvenanceNote, Select, SidePane } from '@/components/common/ui';
import { DataTable } from '@/components/tables/DataTable';
import { GodownProfile } from '@/components/profiles/GodownProfile';
import { fmtDate, fmtNum, fmtPct, fmtRupees } from '@/utils/format';

export default function RationalisationPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const [mode, setMode] = useState<'seasonal' | 'manual'>('seasonal');
  const [mult, setMult] = useState(1.2);
  const state = useRationalisation(geo.districtId || undefined, mode, mult);
  const godownId = geo.get('godown');
  const [profile, setProfile] = useState('');
  const [why, setWhy] = useState<GodownRelease | null>(null);
  const [chart, setChart] = useState(false);
  const month = geo.get('month');
  const type = geo.get('type');
  const release = geo.get('release') || 'releasable';

  return (
    <div className="page">
      <PageHead title="Storage Rationalisation" subtitle="Consolidate stock, release surplus hired space and reduce storage cost without compromising seasonal cover.">
        <span className="select"><span>Cycle</span><b>{ref.cycles[0].label}</b></span>
        <Select label="District" value={geo.districtId} onChange={(v) => geo.set({ district: v, godown: null, mandal: null })} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => { geo.reset(); setMode('seasonal'); setMult(1.2); }}>↻ Reset</button>
      </PageHead>

      <Async state={state}>{(r) => {
        const k = r.kpis;
        const selected = r.godowns.some((g) => g.godown.id === godownId) ? godownId : '';
        const inGodown = (id: string) => !selected || selected === id;
        const godowns = r.godowns.filter((g) => inGodown(g.godown.id) && (!type || g.godown.type === type) && (selected || release === 'all' || g.releaseCount > 0));
        const schedule = r.schedule.filter((s) => inGodown(s.godown.id) && (!month || s.month === month) && (!type || s.godown.type === type));
        const months = [...new Set(r.schedule.map((s) => s.month).filter((m): m is string => !!m))].sort();
        const types = [...new Map(r.godowns.map((g) => [g.godown.type, g.godown.typeLabel])).entries()];
        const godownOptions = [{ value: '', label: 'All godowns' }, ...[...r.godowns].sort((a, b) => a.godown.name.localeCompare(b.godown.name)).map((g) => ({ value: g.godown.id, label: g.godown.name }))];
        const stockId = selected || r.godowns[0]?.godown.id;
        return (
          <>
            <div className="kpis">
              <Kpi tone="green" icon="⌂" label="Buffer Godowns" value={k.godowns} sub={`across ${k.districts} district(s)`} />
              <Kpi tone="green" icon="△" label="Capacity Held" value={`${fmtNum(k.capacityMt)} MT`} sub={`${fmtNum(k.hiredCapacityMt)} MT of it hired`} />
              <Kpi tone="green" icon="◔" label="Utilisation" value={fmtPct(k.utilisationPct)} sub={`${k.districtsBelowNorm} district(s) below the 80% norm`} />
              <Kpi tone="red" icon="!" label="Districts Short" value={k.districtsShort} sub={`${fmtNum(k.shortMt)} MT below requirement`} />
              <Kpi tone="green" icon="↑" label="Districts Over" value={k.districtsOver} sub={`${fmtNum(k.overMt)} MT above requirement`} />
              <Kpi tone="purple" icon="≡" label="Against the Ceiling" value={`${k.againstCeilingMt > 0 ? '+' : ''}${fmtNum(k.againstCeilingMt)} MT`} sub={`on the ${k.hiredCeilingMt / 100000} LMT hired ceiling`} />
              <Kpi tone="blue" icon="▤" label="Compartments" value={fmtNum(k.compartments)} sub={`${fmtNum(k.hiredCompartments)} hired · ${fmtNum(k.ownedCompartments)} owned`} />
              <Kpi tone="orange" icon="▢" label="Standing Empty" value={k.standingEmpty} sub="compartments holding nothing" />
              <Kpi tone="green" icon="▢" label="Space in Part-Full Compartments" value={`${fmtNum(k.partFullSlackMt)} MT`} sub="slack that cannot be handed back" />
              <Kpi tone="purple" icon="₹" label="Rent Bill (hired space)" value={fmtRupees(k.rentBill)} sub="a year" />
              <Kpi tone="purple" icon="▣" label="Can be Released" value={k.releasable} sub={`${fmtNum(k.releasableMt)} MT of hired space`} />
              <Kpi tone="orange" icon="₹" label="Rent Freed" value={fmtRupees(k.rentFreed)} sub="a year, once handed back" />
            </div>

            <div className="grid-2">
              <Panel title="How much capacity to keep" subtitle="Nothing is released below this line" actions={<span className="chip ok">Peak month · {r.retain.peakMonth} ×{r.retain.multiplier.toFixed(2)}</span>}>
                <div className="tabs" style={{ marginBottom: 10 }}>
                  <button type="button" className={mode === 'seasonal' ? 'active' : ''} onClick={() => setMode('seasonal')}>From the seasonal model</button>
                  <button type="button" className={mode === 'manual' ? 'active' : ''} onClick={() => setMode('manual')}>Set it by hand</button>
                </div>
                {mode === 'manual' && (
                  <div className="filters" style={{ marginBottom: 10 }}>
                    <label className="note" htmlFor="mult">Keep {mult.toFixed(2)} × today's stock</label>
                    <input id="mult" type="range" min={1} max={2.5} step={0.05} value={mult} onChange={(e) => setMult(Number(e.target.value))} style={{ flex: 1 }} />
                  </div>
                )}
                <div className="tiles">
                  <div className="tile"><b>{fmtNum(r.retain.heldMt)} MT</b><small>Stock held today</small></div>
                  <div className="tile"><b>{fmtNum(r.retain.retainMt)} MT</b><small>Capacity to retain · held × {r.retain.multiplier.toFixed(2)}</small></div>
                  <div className="tile"><b>{fmtNum(r.retain.afterReleaseMt)} MT</b><small>Capacity after release, from {fmtNum(k.capacityMt)} MT</small></div>
                  <div className="tile"><b className={r.retain.adequate ? 'pos' : 'neg'}>{r.retain.adequate ? 'Adequate' : 'Short'}</b><small>{fmtPct(r.retain.coverPct)} of the retained figure</small></div>
                </div>
              </Panel>
              <Panel title="What choosing well is worth" subtitle="Annual rent on compartments that can be emptied and handed back">
                <div className="tiles">
                  <div className="tile"><b>{fmtRupees(r.worth.savedPerYear, 'full')}</b><small>Saved this cycle · {fmtPct(r.worth.savedPct, 1)} below baseline</small></div>
                  <div className="tile"><b>{r.worth.compartments}</b><small>compartments in {r.worth.districts} district(s)</small></div>
                  <div className="tile"><b>{fmtRupees(r.worth.renewalRisk, 'full')}</b><small>Up for renewal within 6 months</small></div>
                  <div className="tile"><b>{fmtRupees(r.worth.moveCost)}</b><small>One-off cost of moving {fmtNum(r.worth.moveMt)} MT</small></div>
                </div>
                <div className="callout"><strong>Insight</strong>Choosing the right compartments can save {fmtRupees(r.worth.savedPerYear)} a year. {r.worth.renewalCompartments} of them renew within six months; missing those notices would commit {fmtRupees(r.worth.renewalRisk)} again.</div>
              </Panel>
            </div>

            <Panel title="Godown by godown" subtitle="Where space can be released. Select a godown to focus every card below on it.">
              <DataTable rows={godowns} rowKey={(g) => g.godown.id} exportName="rationalisation-godowns" noun="godowns" searchPlaceholder="Search godown…" selectedKey={selected} onRowClick={(g) => geo.set({ godown: selected === g.godown.id ? null : g.godown.id })}
                tools={<>
                  <Select label="Godown" value={selected} onChange={(v) => geo.set({ godown: v })} options={godownOptions} />
                  <Select label="Type" value={type} onChange={(v) => geo.set({ type: v })} options={[{ value: '', label: 'All types' }, ...types.map(([v, l]) => ({ value: v, label: l }))]} />
                  <Select label="Show" value={release} onChange={(v) => geo.set({ release: v === 'all' ? 'all' : null })} options={[{ value: 'releasable', label: 'With space to release' }, { value: 'all', label: 'All godowns' }]} />
                </>}
                columns={[
                  { key: 'name', header: 'Godown', cell: (g) => <><button type="button" className="link" onClick={(e) => { e.stopPropagation(); setProfile(g.godown.id); }}>{g.godown.name}</button><span className="sub">{g.godown.mandalName} · {g.godown.typeLabel}</span></>, sortValue: (g) => g.godown.name, searchValue: (g) => `${g.godown.name} ${g.godown.districtName} ${g.godown.mandalName}` },
                  { key: 'comps', header: 'Compartments', num: true, cell: (g) => g.compartments, sortValue: (g) => g.compartments },
                  { key: 'space', header: 'Held / capacity (MT)', num: true, cell: (g) => `${fmtNum(g.godown.heldMt)} / ${fmtNum(g.godown.capacityMt)}`, sortValue: (g) => Math.round(g.godown.heldMt) },
                  { key: 'use', header: 'Utilisation', cell: (g) => <Meter pct={g.godown.utilisationPct} />, sortValue: (g) => Math.round(g.godown.utilisationPct) },
                  { key: 'rent', header: 'Rent / year', num: true, cell: (g) => fmtRupees(g.godown.rent.annualRent), sortValue: (g) => Math.round(g.godown.rent.annualRent) },
                  { key: 'rel', header: 'Release', num: true, cell: (g) => g.releaseCount, sortValue: (g) => g.releaseCount },
                  { key: 'move', header: 'To move (MT)', num: true, cell: (g) => fmtNum(g.moveMt), sortValue: (g) => Math.round(g.moveMt) },
                  { key: 'cost', header: 'To move (₹)', num: true, cell: (g) => fmtRupees(g.moveCost), sortValue: (g) => Math.round(g.moveCost) },
                  { key: 'save', header: 'Saving / year', num: true, cell: (g) => <span className="pos">{fmtRupees(g.savingPerYear)}</span>, sortValue: (g) => Math.round(g.savingPerYear) },
                  { key: 'why', header: '', cell: (g) => <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); setWhy(g); }}>Why</button> },
                ]} />
            </Panel>

            <div className="grid-2">
              <Panel title="Which compartment comes back, and when" subtitle="A compartment is returnable only at renewal; one month's notice applies.">
                <DataTable rows={schedule} rowKey={(s) => s.compartment.id} pageSize={5} exportName="compartment-handback" noun="compartments" searchPlaceholder="Search godown or district…" onRowClick={(s) => setProfile(s.godown.id)}
                  tools={<Select label="Month" value={month} onChange={(v) => geo.set({ month: v })} options={[{ value: '', label: 'All months' }, ...months.map((m) => ({ value: m, label: monthLabel(m) }))]} />}
                  columns={[
                    { key: 'month', header: 'Month', cell: (s) => (s.month ? monthLabel(s.month) : '—'), sortValue: (s) => s.month },
                    { key: 'godown', header: 'Godown', cell: (s) => <>{s.godown.name}<span className="sub">{s.godown.districtName}</span></>, sortValue: (s) => s.godown.name, searchValue: (s) => `${s.godown.name} ${s.godown.districtName}` },
                    { key: 'comp', header: 'Compartment', cell: (s) => s.compartment.label, sortValue: (s) => s.compartment.label },
                    { key: 'space', header: 'Space (MT)', num: true, cell: (s) => fmtNum(s.compartment.capacityMt), sortValue: (s) => s.compartment.capacityMt },
                    { key: 'rent', header: 'Rent / year', num: true, cell: (s) => fmtRupees(s.rentPerYear), sortValue: (s) => s.rentPerYear },
                    { key: 'move', header: 'Stock to move (MT)', num: true, cell: (s) => fmtNum(s.moveMt), sortValue: (s) => s.moveMt },
                    { key: 'notice', header: 'Serve notice by', cell: (s) => fmtDate(s.noticeBy), sortValue: (s) => s.noticeBy },
                    { key: 'back', header: 'Hand back on', cell: (s) => fmtDate(s.handBackOn), sortValue: (s) => s.handBackOn },
                  ]} />
              </Panel>
              <StockInGodown godownId={stockId} r={r} options={godownOptions.slice(1)} onSelect={(id) => geo.set({ godown: id })} />
            </div>

            <Panel title="How many compartments to hold, month by month" subtitle="Seasonal stock ÷ fill limit ÷ compartment size" actions={<button type="button" className="btn" onClick={() => setChart(true)}>View chart ↗</button>}>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Month</th><th className="num">Stock on ground (MT)</th><th className="num">Capacity that month (MT)</th><th className="num">Committed capacity (MT)</th><th className="num">Compartments to hold</th><th>Action</th></tr></thead>
                  <tbody>{r.monthly.map((m) => <tr key={m.month} className={m.isPeak ? 'hl' : ''}><td>{m.month}{m.isPeak && <span className="sub">peak month</span>}</td><td className="num">{fmtNum(m.stockMt)}</td><td className="num">{fmtNum(m.capacityMt)}</td><td className="num">{fmtNum(m.committedMt)}</td><td className="num">{fmtNum(m.compartments)}</td><td>{m.action}</td></tr>)}</tbody>
                </table>
              </div>
            </Panel>
            <ProvenanceNote ids={r.prov} />

            {chart && (
              <SidePane title="Compartments to hold, month by month" wide onClose={() => setChart(false)}>
                <div style={{ width: '100%', height: 340 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={r.monthly}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis yAxisId="mt" tickFormatter={(v) => `${Math.round(v / 1000)}k`} fontSize={12} />
                      <YAxis yAxisId="n" orientation="right" fontSize={12} />
                      <Tooltip formatter={(v: number) => fmtNum(v)} />
                      <Legend />
                      <Bar yAxisId="mt" dataKey="stockMt" name="Stock (MT)" fill="#8fb7f5" isAnimationActive={false} />
                      <Line yAxisId="mt" dataKey="capacityMt" name="Capacity needed (MT)" stroke="#047857" strokeWidth={2} isAnimationActive={false} />
                      <Line yAxisId="n" dataKey="compartments" name="Compartments" stroke="#6d4fd8" strokeWidth={2} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </SidePane>
            )}
          </>
        );
      }}</Async>

      {why && (
        <SidePane title={why.godown.name} badge={<span className="chip info">Why</span>} onClose={() => setWhy(null)}
          footer={<button type="button" className="btn" onClick={() => { setProfile(why.godown.id); setWhy(null); }}>Open godown profile</button>}>
          <div className="callout"><strong>In the storage decision.</strong>Rent is charged on the compartment whether it is full or not.</div>
          <p style={{ marginBottom: 10 }}>{why.why}</p>
          <KV rows={[['Compartments', why.compartments], ['Held', `${fmtNum(why.godown.heldMt)} MT`], ['Can release', why.releaseCount], ['Stock to move', `${fmtNum(why.moveMt)} MT`], ['Move cost (load-out + stack-in)', fmtRupees(why.moveCost, 'full')], ['Saving a year', fmtRupees(why.savingPerYear, 'full')]]} />
        </SidePane>
      )}
      {profile && <GodownProfile godownId={profile} onClose={() => setProfile('')} />}
    </div>
  );
}

function StockInGodown({ godownId, r, options, onSelect }: { godownId: string | undefined; r: RationalisationResult; options: { value: string; label: string }[]; onSelect: (id: string) => void }) {
  const comps = useCompartments(godownId);
  const g = r.godowns.find((x) => x.godown.id === godownId);
  const releasing = new Set(g?.release.map((x) => x.compartment.id));
  return (
    <Panel title="Where the stock goes" subtitle={g ? `${g.godown.name} · ${g.godown.districtName}` : 'Select a godown'} actions={<Select label="Godown" value={godownId ?? ''} onChange={onSelect} options={options} />}>
      <Async state={comps}>{(list) => (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Compartment</th><th className="num">Held now (MT)</th><th>Fill</th><th>After consolidation</th></tr></thead>
            <tbody>{list.map((c) => <tr key={c.id}><td>{c.label} <span className="sub">{c.tenure}</span></td><td className="num">{fmtNum(c.heldMt)}</td><td><Meter pct={(c.heldMt / c.capacityMt) * 100} /></td><td>{releasing.has(c.id) ? <span className="chip warn">Empty and hand back</span> : <span className="chip ok">Keep</span>}</td></tr>)}</tbody>
          </table>
        </div>
      )}</Async>
    </Panel>
  );
}

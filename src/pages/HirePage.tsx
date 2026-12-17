import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHireDehire } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import type { GodownEconomics, HireResult } from '@/services/domain/hireService';
import { Async, Chip, Kpi, KV, Meter, PageHead, Panel, ProvenanceNote, Select, SidePane } from '@/components/common/ui';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { GodownProfile } from '@/components/profiles/GodownProfile';
import { exportCsv } from '@/utils/csv';
import { fmtNum, fmtPct, fmtRupees, fmtSigned } from '@/utils/format';

export default function HirePage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const state = useHireDehire(geo.districtId || undefined);
  const profile = geo.get('godown');
  const setProfile = (id: string) => geo.set({ godown: id });
  const rec = geo.get('rec');
  const gap = geo.get('gap');
  const [why, setWhy] = useState<GodownEconomics | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [compare, setCompare] = useState(false);
  const navigate = useNavigate();

  const doExport = (h: HireResult) => exportCsv('hire-or-dehire.csv', ['District', 'Requirement (MT)', 'Held (MT)', 'Gap (MT)', 'Godowns', 'Utilisation %', 'Status'], h.districts.map((d) => [d.name, Math.round(d.requirementMt), d.heldMt, Math.round(d.gapMt), d.godowns, d.utilisationPct.toFixed(1), d.status]));

  return (
    <div className="page">
      <PageHead title="Hire or De-hire" subtitle="Whether this district needs more space, less, or a different location.">
        <span className="select"><span>Cycle</span><b>{ref.cycles[0].label}</b></span>
        <Select label="District" value={geo.districtId} onChange={(v) => { setChecked([]); geo.set({ district: v, godown: null }); }} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => { geo.reset(); setChecked([]); }}>↻ Reset</button>
        <button type="button" className="btn primary" disabled={!state.data} onClick={() => state.data && doExport(state.data)}>⇩ Export</button>
      </PageHead>

      <Async state={state}>{(h) => {
        const k = h.kpis;
        const econ = h.economics.filter((e) => !rec || e.recommendation === rec);
        const districts = h.districts.filter((d) => !gap || d.status === gap);
        const columns: Column<GodownEconomics>[] = [
          { key: 'sel', header: '', cell: (e) => <input type="checkbox" aria-label={`Select ${e.godown.name}`} checked={checked.includes(e.godown.id)} onClick={(ev) => ev.stopPropagation()} onChange={() => setChecked((c) => (c.includes(e.godown.id) ? c.filter((x) => x !== e.godown.id) : [...c, e.godown.id].slice(-4)))} />, exportValue: () => '' },
          { key: 'name', header: 'Godown name', cell: (e) => <b>{e.godown.name}</b>, sortValue: (e) => e.godown.name, searchValue: (e) => `${e.godown.name} ${e.godown.districtName}` },
          { key: 'district', header: 'District', cell: (e) => e.godown.districtName, sortValue: (e) => e.godown.districtName },
          { key: 'type', header: 'Type', cell: (e) => e.godown.typeLabel, sortValue: (e) => e.godown.typeLabel },
          { key: 'cost', header: '₹ / MT handled', num: true, cell: (e) => fmtRupees(e.costPerMtHandled, 'full'), sortValue: (e) => Math.round(e.costPerMtHandled) },
          { key: 'vs', header: 'vs median', num: true, cell: (e) => <span className={e.vsMedianPct > 0 ? 'neg' : 'pos'}>{fmtSigned(e.vsMedianPct)}%</span>, sortValue: (e) => Math.round(e.vsMedianPct) },
          { key: 'rent', header: 'Rent a year', num: true, cell: (e) => fmtRupees(e.godown.rent.annualRent), sortValue: (e) => Math.round(e.godown.rent.annualRent) },
          { key: 'use', header: 'Utilisation', cell: (e) => <Meter pct={e.godown.utilisationPct} />, sortValue: (e) => Math.round(e.godown.utilisationPct) },
          { key: 'days', header: 'To stock paddy (days)', num: true, cell: (e) => e.godown.daysToStockPaddy, sortValue: (e) => e.godown.daysToStockPaddy },
          { key: 'cond', header: 'Condition', cell: (e) => <Chip value={e.godown.condition.condition === 'Needs Repair' ? 'bad' : e.godown.condition.condition} label={e.godown.condition.condition} />, sortValue: (e) => e.godown.condition.condition },
          { key: 'verdict', header: 'Verdict', cell: (e) => <Chip value={e.verdict} />, sortValue: (e) => e.verdict },
          { key: 'rec', header: 'Recommendation', cell: (e) => <span><Chip value={e.recommendation} />{' '}<button type="button" className="btn sm" aria-label={`Why ${e.recommendation}`} onClick={(ev) => { ev.stopPropagation(); setWhy(e); }}>i</button></span>, sortValue: (e) => e.recommendation },
          { key: 'act', header: 'Action', cell: (e) => <button type="button" className="btn sm" onClick={(ev) => { ev.stopPropagation(); setProfile(e.godown.id); }}>View</button> },
        ];
        const compared = h.economics.filter((e) => checked.includes(e.godown.id));
        return (
          <>
            <div className="kpis">
              <Kpi icon="⌂" label="Buffer Godowns" value={k.godowns} sub={h.scopeName} />
              <Kpi icon="≡" tone="purple" label="Capacity Held" value={`${fmtNum(k.capacityMt)} MT`} sub={`${fmtPct(Math.abs(k.aboveRequirementPct), 1)} ${k.aboveRequirementPct >= 0 ? 'above' : 'below'} requirement`} />
              <Kpi icon="◔" tone="green" label="Utilisation" value={fmtPct(k.utilisationPct)} sub={`${k.districtsBelowNorm} district(s) below 80%`} />
              <Kpi icon="!" tone="red" label="Districts Short" value={k.districtsShort} sub={`${fmtNum(k.shortMt)} MT below requirement`} onClick={() => geo.set({ gap: 'Deficit' })} />
              <Kpi icon="↗" tone="green" label="Districts Over" value={k.districtsOver} sub={`${fmtNum(k.overMt)} MT above requirement`} onClick={() => geo.set({ gap: 'Surplus' })} />
              <Kpi icon="▥" tone="purple" label="Against Ceiling" value={`${fmtSigned(k.againstCeilingMt)} MT`} sub="on the 12.5 LMT hired ceiling" />
            </div>

            <div className="grid-side">
              <Panel title={`1. Where ${h.scopeName} stands`}>
                <div className={`callout ${h.answer === 'Hire' ? 'warn' : 'ok'}`}><span className="note">The answer for {h.scopeName}</span><strong style={{ fontSize: '1.3rem' }}>{h.answer}</strong>{h.answer === 'Hold' ? 'Capacity matches the peak requirement.' : `${fmtNum(h.answerMt)} MT ${h.answer === 'Hire' ? 'short of' : 'more than'} the ${h.peakMonth} peak needs`}</div>
                <div className="tiles">
                  <div className="tile"><b>{fmtNum(h.holdingMt)} MT</b><small>Holding today</small></div>
                  <div className="tile"><b>{fmtNum(h.peakRequirementMt)} MT</b><small>{h.peakMonth} peak requirement</small></div>
                  <div className="tile"><b>{fmtNum(h.afterConsolidationMt)} MT</b><small>After consolidation</small></div>
                  <div className="tile"><b>{fmtSigned(h.afterConsolidationMt - h.peakRequirementMt)} MT</b><small>Above requirement</small></div>
                </div>
              </Panel>
              <Panel title="Lowest Utilised Districts">
                {h.lowestUtilised.map((d) => (
                  <div key={d.districtId} className="filters" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
                    <span><b>{d.name}</b><span className="sub">{fmtPct(d.utilisationPct)} · {d.godowns} godown(s)</span></span>
                    <button type="button" className="btn sm" onClick={() => geo.setDistrict(d.districtId)}>View</button>
                  </div>
                ))}
              </Panel>
            </div>

            <Panel title="2. What the estate is already doing" subtitle={`Godown economics · ${h.economics.length} godowns · median ${fmtRupees(h.medianCostPerMt, 'full')} / MT handled. Select a row for that godown's own position.`}>
              <DataTable rows={econ} columns={columns} rowKey={(e) => e.godown.id} onRowClick={(e) => setProfile(e.godown.id)} selectedKey={profile} exportName="godown-economics" noun="godowns" searchPlaceholder="Search godown name, district…"
                tools={<>
                  <Select label="Recommendation" value={rec} onChange={(v) => geo.set({ rec: v })} options={[{ value: '', label: 'All' }, { value: 'Keep', label: 'Keep' }, { value: 'Consolidate', label: 'Consolidate' }, { value: 'Swap', label: 'Swap' }]} />
                  <button type="button" className="btn" disabled={checked.length < 2} onClick={() => setCompare(true)}>Compare selected ({checked.length}/4)</button>
                </>} />
            </Panel>

            <Panel title="3. District-wise Capacity Position" subtitle="Which districts have surplus capacity and which require more.">
              <div className="tiles">
                <div className="tile"><b>{k.districtsOver}</b><small>Districts with surplus · {fmtNum(k.overMt)} MT</small></div>
                <div className="tile"><b>{k.districtsShort}</b><small>Districts with deficit · {fmtNum(k.shortMt)} MT</small></div>
                <div className="tile"><b>{fmtNum(k.hiredMt)} MT</b><small>Total hired capacity of {fmtNum(k.capacityMt)} MT</small></div>
                <div className="tile"><b>{fmtSigned(k.againstCeilingMt)} MT</b><small>Against the 12.5 LMT ceiling</small></div>
              </div>
              <div className="tabs" style={{ marginBottom: 8 }}>
                {[['', `All · ${h.districts.length}`], ['Surplus', `Surplus · ${h.districts.filter((d) => d.status === 'Surplus').length}`], ['Deficit', `Deficit · ${h.districts.filter((d) => d.status === 'Deficit').length}`]].map(([v, l]) => <button type="button" key={v} className={gap === v ? 'active' : ''} onClick={() => geo.set({ gap: v })}>{l}</button>)}
              </div>
              <DataTable rows={districts} rowKey={(d) => d.districtId} noun="districts" pageSize={5} searchPlaceholder="Search districts…" initialSort={{ key: 'gap', dir: 'desc' }} exportName="district-capacity"
                columns={[
                  { key: 'name', header: 'District', cell: (d) => <b>{d.name}</b>, sortValue: (d) => d.name, searchValue: (d) => d.name },
                  { key: 'req', header: 'Requirement (MT)', num: true, cell: (d) => fmtNum(d.requirementMt), sortValue: (d) => Math.round(d.requirementMt) },
                  { key: 'held', header: 'Held (MT)', num: true, cell: (d) => fmtNum(d.heldMt), sortValue: (d) => d.heldMt },
                  { key: 'gap', header: 'Gap (MT)', num: true, cell: (d) => <span className={d.gapMt < 0 ? 'neg' : 'pos'}>{fmtSigned(d.gapMt)}</span>, sortValue: (d) => Math.round(d.gapMt) },
                  { key: 'hired', header: 'Hired (MT)', num: true, cell: (d) => fmtNum(d.hiredMt), sortValue: (d) => d.hiredMt },
                  { key: 'godowns', header: 'Godowns', num: true, cell: (d) => d.godowns, sortValue: (d) => d.godowns },
                  { key: 'use', header: 'Utilisation', cell: (d) => <Meter pct={d.utilisationPct} />, sortValue: (d) => Math.round(d.utilisationPct) },
                  { key: 'status', header: 'Status', cell: (d) => <Chip value={d.status} />, sortValue: (d) => d.status },
                  { key: 'act', header: 'Action', cell: (d) => <span className="filters"><button type="button" className="btn sm" onClick={() => geo.setDistrict(d.districtId)}>Open</button><button type="button" className="btn sm" onClick={() => navigate(`/rationalisation?district=${d.districtId}`)}>Rationalise</button></span> },
                ]} />
            </Panel>
            <ProvenanceNote ids={h.prov} />

            {compare && (
              <SidePane title="Godown cost comparison" wide onClose={() => setCompare(false)} footer={<button type="button" className="btn" onClick={() => { setChecked([]); setCompare(false); }}>Clear selection</button>}>
                <div className="table-wrap"><table className="data">
                  <thead><tr><th>Measure</th>{compared.map((e) => <th key={e.godown.id}>{e.godown.name}</th>)}</tr></thead>
                  <tbody>
                    {([['₹ / MT handled', (e) => fmtRupees(e.costPerMtHandled, 'full')], ['Rent a year', (e) => fmtRupees(e.godown.rent.annualRent)], ['Capacity (MT)', (e) => fmtNum(e.godown.capacityMt)], ['Held (MT)', (e) => fmtNum(e.godown.heldMt)], ['Utilisation', (e) => fmtPct(e.godown.utilisationPct)], ['Condition', (e) => e.godown.condition.condition], ['Rail siding', (e) => (e.godown.siding.hasSiding ? 'yes' : 'no')], ['Recommendation', (e) => e.recommendation]] as [string, (e: GodownEconomics) => string][]).map(([l, f]) => <tr key={l}><td>{l}</td>{compared.map((e) => <td key={e.godown.id}>{f(e)}</td>)}</tr>)}
                  </tbody>
                </table></div>
              </SidePane>
            )}
            {why && (
              <SidePane title={`${why.recommendation}: ${why.godown.name}`} onClose={() => setWhy(null)} footer={<button type="button" className="btn" onClick={() => { setProfile(why.godown.id); setWhy(null); }}>Open godown profile</button>}>
                <div className="callout"><strong>Why this recommendation</strong>{why.reason}</div>
                <KV rows={[['₹ / MT handled', fmtRupees(why.costPerMtHandled, 'full')], ['Against median', `${fmtSigned(why.vsMedianPct)}%`], ['Utilisation', fmtPct(why.godown.utilisationPct)], ['Condition', why.godown.condition.condition], ['Tenure', why.godown.ownership]]} />
                <p className="note">Rule-based demo recommendation. Thresholds are documented assumptions, not APSCSCL policy.</p>
              </SidePane>
            )}
          </>
        );
      }}</Async>
      {profile && <GodownProfile godownId={profile} onClose={() => setProfile('')} />}
    </div>
  );
}

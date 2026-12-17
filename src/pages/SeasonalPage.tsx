import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSeasonalModel } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { MONTHS, monthsForSeason, type DistrictSeasonRow, type Season, type SeasonalModel } from '@/services/domain/seasonalService';
import { Async, Chip, Kpi, KV, Meter, PageHead, Panel, ProvenanceNote, Select, SidePane } from '@/components/common/ui';
import { DataTable } from '@/components/tables/DataTable';
import { fmtNum, fmtPct, fmtSigned } from '@/utils/format';

export default function SeasonalPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const season = (['Kharif', 'Rabi'].includes(geo.get('season')) ? geo.get('season') : 'All seasons') as Season;
  const month = geo.get('month');
  const verdict = geo.get('verdict');
  const [view, setView] = useState<'table' | 'graph'>('table');
  const [detail, setDetail] = useState<DistrictSeasonRow | null>(null);
  const state = useSeasonalModel(season, geo.districtId || undefined);
  const navigate = useNavigate();

  return (
    <div className="page">
      <PageHead title="Seasonal Capacity Model" subtitle="How much storage each district needs at its peak month">
        <span className="select"><span>Cycle</span><b>{ref.cycles[0].label}</b></span>
        <Select label="Season" value={season} onChange={(v) => geo.set({ season: v === 'All seasons' ? null : v, month: null })} options={['All seasons', 'Kharif', 'Rabi'].map((s) => ({ value: s, label: s }))} />
        <Select label="District" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => geo.reset()}>↻ Reset</button>
      </PageHead>
      <p className="note">Season choices restrict the model to illustrative calendar windows (Kharif Jun–Nov, Rabi Dec–May) and re-find each district's peak inside the window. Capacity held is unchanged.</p>

      <Async state={state}>{(m) => {
        const window = monthsForSeason(season);
        const months = m.months.filter((x) => window.includes(x.month));
        const rows = m.districts.filter((d) => (!month || d.peakMonth === month) && (!verdict || d.verdict === verdict));
        const k = m.kpis;
        return (
          <>
            <div className="kpis">
              <Kpi icon="▯" tone="green" label={geo.districtId ? 'Capacity today' : 'Capacity today · statewide'} value={fmtNum(k.capacityTodayMt)} sub={`MT · ${k.godowns} godowns`} />
              <Kpi icon="△" tone="green" label="Capacity needed" value={fmtNum(k.capacityNeededMt)} sub={`peak ÷ ${Math.round(m.fillLimit * 100)}% fill limit, summed`} />
              <Kpi icon="⚙" tone="orange" label="Difference" value={fmtSigned(k.differenceMt)} sub={`${fmtPct(Math.abs(k.differencePct))} ${k.differenceMt >= 0 ? 'more' : 'less'} than needed`} />
              <Kpi icon="!" tone="red" label="Over-capacity" value={k.over} sub="districts holding more than the peak" onClick={() => geo.set({ verdict: 'Over-capacity' })} />
              <Kpi icon="▣" tone="purple" label="Under-capacity" value={k.under} sub="districts that cannot hold their peak" onClick={() => geo.set({ verdict: 'Under-capacity' })} />
              <Kpi icon="▦" tone="blue" label="Peak falls in" value={k.peakMonths.slice(0, 3).join(' / ')} sub="depending on the district" />
            </div>

            <Panel title="Seasonal Capacity & Stock Movement" subtitle="Monthly capacity position and stock movement" actions={
              <div className="segmented">
                <button type="button" className={view === 'table' ? 'active' : ''} onClick={() => setView('table')}>Table</button>
                <button type="button" className={view === 'graph' ? 'active' : ''} onClick={() => setView('graph')}>Graph</button>
              </div>
            }>
              {view === 'table' ? <MonthTable m={m} months={months} /> : (
                <div style={{ width: '100%', height: 320 }}>
                  <ResponsiveContainer>
                    <ComposedChart data={months} margin={{ left: 10, right: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} fontSize={12} />
                      <Tooltip formatter={(v: number) => `${fmtNum(v)} MT`} />
                      <Legend />
                      <Bar dataKey="arrivingMt" name="Rice arriving" fill="#3ba776" isAnimationActive={false} />
                      <Bar dataKey="consumedMt" name="Consumed" fill="#ef8b6b" isAnimationActive={false} />
                      <Line dataKey="closingMt" name="Closing stock" stroke="#1d4ed8" strokeWidth={2.5} isAnimationActive={false} />
                      <Line dataKey="capacityMt" name="Capacity held" stroke="#6d4fd8" strokeDasharray="6 4" dot={false} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="District Capacity Position" subtitle="Each district's peak requirement against the capacity it holds. Select a row for the working.">
              <DataTable rows={rows} rowKey={(d) => d.districtId} onRowClick={setDetail} exportName="seasonal-capacity" noun="districts" searchPlaceholder="Search districts…" initialSort={{ key: 'diff', dir: 'desc' }}
                tools={<>
                  <Select label="Peak month" value={month} onChange={(v) => geo.set({ month: v })} options={[{ value: '', label: 'All months' }, ...MONTHS.filter((x) => window.includes(x)).map((x) => ({ value: x, label: x }))]} />
                  <Select label="Verdict" value={verdict} onChange={(v) => geo.set({ verdict: v })} options={[{ value: '', label: 'All' }, { value: 'Over-capacity', label: 'Over-capacity' }, { value: 'Under-capacity', label: 'Under-capacity' }]} />
                </>}
                columns={[
                  { key: 'name', header: 'District', cell: (d) => <b>{d.name}</b>, sortValue: (d) => d.name, searchValue: (d) => d.name },
                  { key: 'cons', header: 'Monthly consumed (MT)', num: true, cell: (d) => fmtNum(d.monthlyConsumedMt), sortValue: (d) => Math.round(d.monthlyConsumedMt) },
                  { key: 'peakM', header: 'Peak month', cell: (d) => d.peakMonth, sortValue: (d) => MONTHS.indexOf(d.peakMonth), exportValue: (d) => d.peakMonth },
                  { key: 'peak', header: 'Peak stock (MT)', num: true, cell: (d) => fmtNum(d.peakStockMt), sortValue: (d) => Math.round(d.peakStockMt) },
                  { key: 'lean', header: 'Lean stock (MT)', num: true, cell: (d) => fmtNum(d.leanStockMt), sortValue: (d) => Math.round(d.leanStockMt) },
                  { key: 'need', header: 'Capacity needed (MT)', num: true, cell: (d) => fmtNum(d.capacityNeededMt), sortValue: (d) => Math.round(d.capacityNeededMt) },
                  { key: 'today', header: 'Capacity today (MT)', num: true, cell: (d) => fmtNum(d.capacityTodayMt), sortValue: (d) => d.capacityTodayMt },
                  { key: 'diff', header: 'Difference (MT)', num: true, cell: (d) => <span className={d.differenceMt < 0 ? 'neg' : 'pos'}>{fmtSigned(d.differenceMt)}</span>, sortValue: (d) => Math.round(d.differenceMt) },
                  { key: 'time', header: 'Time to act', cell: (d) => d.timeToAct, sortValue: (d) => (d.differenceMt >= 0 ? 99 : d.monthsToPeak), exportValue: (d) => d.timeToAct },
                  { key: 'verdict', header: 'Verdict', cell: (d) => <Chip value={d.differenceMt >= 0 ? 'ok' : 'bad'} label={d.verdict} />, sortValue: (d) => d.verdict },
                ]} />
            </Panel>
            <ProvenanceNote ids={m.prov} />
            {detail && <WhyPane d={detail} fill={m.fillLimit} onClose={() => setDetail(null)}
              onDistrict={() => navigate(`/statewide?district=${detail.districtId}`)} onMove={() => navigate('/inter-district#plan')} />}
          </>
        );
      }}</Async>
    </div>
  );
}

function MonthTable({ m, months }: { m: SeasonalModel; months: SeasonalModel['months'] }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr><th>Month</th><th className="num">Opening (MT)</th><th className="num">Rice arriving (MT)</th><th className="num">Consumed (MT)</th><th className="num">Inter-district</th><th className="num">Closing (MT)</th><th>Capacity used</th></tr></thead>
        <tbody>{months.map((x) => (
          <tr key={x.month} className={x.month === m.kpis.statewidePeakMonth ? 'hl' : ''}>
            <td>{x.month}{x.month === m.kpis.statewidePeakMonth && <span className="sub">Peak</span>}</td>
            <td className="num">{fmtNum(x.openingMt)}</td><td className="num pos">+{fmtNum(x.arrivingMt)}</td><td className="num">−{fmtNum(x.consumedMt)}</td>
            <td className="num">{x.interDistrictMt ? fmtSigned(x.interDistrictMt) : '–'}</td><td className="num"><b>{fmtNum(x.closingMt)}</b></td><td><Meter pct={x.utilisationPct} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function WhyPane({ d, fill, onClose, onDistrict, onMove }: { d: DistrictSeasonRow; fill: number; onClose: () => void; onDistrict: () => void; onMove: () => void }) {
  return (
    <SidePane title={`How ${fmtNum(d.capacityNeededMt)} MT is arrived at for ${d.name}`} onClose={onClose} wide
      footer={<><button type="button" className="btn" onClick={onDistrict}>Open {d.name}</button><button type="button" className="btn" onClick={onMove}>Move stock instead</button></>}>
      <div className="callout"><strong>The requirement is the fullest the district gets, divided by how full a godown may safely be.</strong>It is not the annual tonnage and it is not the average — a godown has to hold the worst month.</div>
      <KV rows={[['1. Monthly balance', 'Opening + rice arriving − consumed ± inter-district'], ['2. Fullest month', `${fmtNum(d.peakStockMt)} MT in ${d.peakMonth}`], ['3. ÷ working fill limit', `${fmtNum(d.peakStockMt)} ÷ ${fill} = ${fmtNum(d.capacityNeededMt)} MT`], ['4. Compare with held', `${fmtNum(d.capacityTodayMt)} − ${fmtNum(d.capacityNeededMt)} = ${fmtSigned(d.differenceMt)} MT`]]} />
      <div className={`callout ${d.differenceMt >= 0 ? 'ok' : 'warn'}`}><strong>Time to the {d.peakMonth} peak: {d.monthsToPeak} month(s).</strong>{d.differenceMt >= 0 ? 'The district already holds enough; nothing should be released that would be needed again before the peak.' : 'The model indicates a shortage. Review transfers or storage options before the peak, subject to approval.'}</div>
      <div className="table-wrap">
        <table className="data"><thead><tr><th>Month</th><th className="num">Arriving</th><th className="num">Consumed</th><th className="num">Closing (MT)</th><th>Against capacity</th></tr></thead>
          <tbody>{d.months.map((x) => <tr key={x.month} className={x.month === d.peakMonth ? 'hl' : ''}><td>{x.month}</td><td className="num pos">+{fmtNum(x.arrivingMt)}</td><td className="num">−{fmtNum(x.consumedMt)}</td><td className="num"><b>{fmtNum(x.closingMt)}</b></td><td><Meter pct={x.utilisationPct} /></td></tr>)}</tbody></table>
      </div>
      <div className="callout warn" style={{ marginTop: 10 }}><strong>The seasonal shape is modelled.</strong>Arrival and consumption curves are simulated, not APSCSCL history. Five years of monthly closing stock would make the peak month defensible.</div>
    </SidePane>
  );
}

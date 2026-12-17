// District profile (docked beside the map / table): Overview, Godowns, Movement, Peak Month tabs.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGodownDetails, useIntraDistrict, useMandalPositions, useSeasonalModel, useTransferRequests } from '@/hooks/useDomain';
import { useReference } from '@/context/ReferenceContext';
import type { DistrictPosition } from '@/services/domain/positionService';
import { fmtLmt, fmtMt, fmtNum, fmtSigned, fmtSignedLmt } from '@/utils/format';
import { Async, Chip, KV, Meter, ProvenanceNote } from '../common/ui';

type Tab = 'Overview' | 'Godowns' | 'Movement' | 'Peak Month';

export function DistrictPanel({ row, periodLabel, onClose, onGodown }: { row: DistrictPosition; periodLabel: string; onClose: () => void; onGodown: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>('Overview');
  const ref = useReference();
  const godowns = useGodownDetails({ districtId: row.districtId });
  const mandals = useMandalPositions(row.districtId);
  const seasonal = useSeasonalModel('All seasons', row.districtId);
  const transfers = useTransferRequests();
  const intra = useIntraDistrict();
  const name = (id: string) => ref.districtById.get(id)?.name ?? id;
  const m = row.metrics;

  return (
    <section className="panel" aria-label={`${row.name} district profile`}>
      <div className="panel-head">
        <div><h2>{row.name} District <Chip value={row.status} /></h2><p>{periodLabel}</p></div>
        <button type="button" className="x" aria-label="Close district profile" onClick={onClose}>×</button>
      </div>
      <div className="tabs" role="tablist" style={{ marginBottom: 10 }}>
        {(['Overview', 'Godowns', 'Movement', 'Peak Month'] as Tab[]).map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </div>

      {tab === 'Overview' && (
        <>
          <div className="tiles">
            <div className="tile"><b>{fmtLmt(row.stockMt)} LMT</b><small>Current stock</small></div>
            <div className="tile"><b>{fmtLmt(row.requirementMt)} LMT</b><small>Requirement</small></div>
            <div className="tile"><b className={row.surplusMt < 0 ? 'neg' : 'pos'}>{fmtSignedLmt(row.surplusMt)} LMT</b><small>Surplus / Deficit</small></div>
            <div className="tile"><b>{Math.round(row.coverageDays)} days</b><small>Coverage</small></div>
          </div>
          <h3>District performance</h3>
          <div className="tiles">
            <div className="tile"><b>{fmtMt(row.capacityMt)}</b><small>Storage capacity</small><Meter pct={row.utilisationPct} /></div>
            <div className="tile"><b>{row.operationalGodowns} / {row.godowns}</b><small>Operational godowns · {row.ownedGodowns} owned, {row.hiredGodowns} hired</small></div>
            <div className="tile"><b>{fmtNum(m?.mills.operational)}</b><small>Operational mills</small></div>
            <div className="tile"><b>{fmtNum(m?.fps)}</b><small>Active FPS</small></div>
            <div className="tile"><b>{fmtMt(row.monthlyTargetMt)}</b><small>Monthly target</small></div>
            <div className="tile"><b>{fmtMt(m?.inTransitMt)}</b><small>In transit · {fmtNum(m?.trucksInTransit)} trucks</small></div>
            <div className="tile"><b>{fmtMt(row.millsOutputMt - row.acknowledgedMt)}</b><small>Pending receipts from mills</small></div>
          </div>
          <div className={`callout ${row.status === 'Deficit' ? 'bad' : row.status === 'Surplus' ? 'ok' : ''}`}>
            <strong>Recommended next step (rule-based, demo)</strong>
            {row.status === 'Deficit' ? <>Stock is {fmtMt(-row.surplusMt)} below requirement. <Link to="/inter-district#plan">Plan an inter-district movement</Link>.</>
              : row.status === 'Surplus' ? <>Stock is {fmtMt(row.surplusMt)} above requirement; it can cover deficit districts. <Link to="/inter-district">View transfers</Link>.</>
                : <>Stock is within the adequate band. Keep monitoring the peak month.</>}
            {' '}<Link to={`/hire?district=${row.districtId}`}>Hire / de-hire view</Link> · <Link to={`/seasonal?district=${row.districtId}`}>Seasonal view</Link>
          </div>
          <h3>Mandals</h3>
          <Async state={mandals}>{(list) => (
            <div className="table-wrap" style={{ maxHeight: 240 }}>
              <table className="data">
                <thead><tr><th>Mandal</th><th className="num">Godowns</th><th className="num">Held (MT)</th><th className="num">Capacity (MT)</th><th>Used</th></tr></thead>
                <tbody>{[...list].sort((a, b) => b.heldMt - a.heldMt).map((x) => <tr key={x.mandalId}><td>{x.name}</td><td className="num">{x.godowns}</td><td className="num">{fmtNum(x.heldMt)}</td><td className="num">{fmtNum(x.capacityMt)}</td><td>{x.godowns ? <Meter pct={x.utilisationPct} /> : '—'}</td></tr>)}</tbody>
              </table>
            </div>
          )}</Async>
          <p className="note" style={{ marginTop: 6 }}>Allocation is held at district level only, so surplus / deficit is not shown per mandal.</p>
        </>
      )}

      {tab === 'Godowns' && (
        <Async state={godowns}>{(list) => (
          <div className="table-wrap" style={{ maxHeight: 460 }}>
            <table className="data">
              <thead><tr><th>Godown</th><th className="num">Held (MT)</th><th>Used</th></tr></thead>
              <tbody>{[...list].sort((a, b) => b.heldMt - a.heldMt).map((g) => <tr key={g.id} className="click" onClick={() => onGodown(g.id)}><td><button type="button" className="link">{g.name}</button><span className="sub">{g.mandalName} · {g.typeLabel}</span></td><td className="num">{fmtNum(g.heldMt)}</td><td><Meter pct={g.utilisationPct} /></td></tr>)}</tbody>
            </table>
          </div>
        )}</Async>
      )}

      {tab === 'Movement' && (
        <>
          <h3>Transfer requests</h3>
          <Async state={transfers}>{(list) => {
            const mine = list.filter((t) => t.fromDistrictId === row.districtId || t.toDistrictId === row.districtId);
            return mine.length ? <div className="table-wrap"><table className="data"><thead><tr><th>Ref</th><th>Route</th><th className="num">MT</th><th>Status</th></tr></thead><tbody>{mine.map((t) => <tr key={t.id}><td>{t.id}</td><td>{name(t.fromDistrictId)} → {name(t.toDistrictId)}</td><td className="num">{fmtNum(t.quantityMt)}</td><td><Chip value={t.status} label={t.status.replace('_', ' ').toLowerCase()} /></td></tr>)}</tbody></table></div> : <div className="state">No transfer requests touch this district.</div>;
          }}</Async>
          <h3 style={{ marginTop: 10 }}>Within the district</h3>
          <Async state={intra}>{(d) => {
            const b = d.bufferMls.find((x) => x.districtId === row.districtId); const f = d.mlsFps.find((x) => x.districtId === row.districtId);
            return <KV rows={[['Buffer → MLS moved', fmtMt(b?.quantityMovedMt)], ['MLS → FPS delivered', fmtMt(f?.quantityDeliveredMt)], ['FPS served', fmtNum(f?.fpsServed)], ['Open incidents', fmtNum((b?.openIncidents ?? 0) + (f?.openIncidents ?? 0))]]} />;
          }}</Async>
          <Link to={`/intra-district?district=${row.districtId}`}>Open intra-district movement →</Link>
        </>
      )}

      {tab === 'Peak Month' && (
        <Async state={seasonal}>{(s) => {
          const d = s.districts[0];
          if (!d) return <div className="state">No seasonal data.</div>;
          return (
            <>
              <KV rows={[['Peak month', d.peakMonth], ['Peak stock', fmtMt(d.peakStockMt)], ['Capacity needed', fmtMt(d.capacityNeededMt)], ['Capacity today', fmtMt(d.capacityTodayMt)], ['Difference', `${fmtSigned(d.differenceMt)} MT`], ['Verdict', d.verdict]]} />
              <div className="table-wrap" style={{ maxHeight: 280 }}>
                <table className="data"><thead><tr><th>Month</th><th className="num">Arriving</th><th className="num">Consumed</th><th className="num">Closing (MT)</th></tr></thead>
                  <tbody>{d.months.map((mm) => <tr key={mm.month} className={mm.month === d.peakMonth ? 'hl' : ''}><td>{mm.month}</td><td className="num pos">+{fmtNum(mm.arrivingMt)}</td><td className="num">−{fmtNum(mm.consumedMt)}</td><td className="num">{fmtNum(mm.closingMt)}</td></tr>)}</tbody></table>
              </div>
            </>
          );
        }}</Async>
      )}
      <div style={{ marginTop: 10 }}><ProvenanceNote ids={row.prov} /></div>
    </section>
  );
}

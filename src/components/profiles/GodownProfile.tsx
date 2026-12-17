// Godown side panel: basic details, storage position, commercials, movement, compartments, chain.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCompartments, useGodownDetails } from '@/hooks/useDomain';
import { costPerMtHandled } from '@/services/domain/hireService';
import { fmtDate, fmtMt, fmtNum, fmtRate, fmtRupees } from '@/utils/format';
import { Async, Chip, KV, Meter, ProvenanceNote, SidePane } from '../common/ui';

export function GodownProfile({ godownId, onClose, onOpenDistrict }: { godownId: string; onClose: () => void; onOpenDistrict?: (districtId: string) => void }) {
  const state = useGodownDetails({});
  const comps = useCompartments(godownId);
  const navigate = useNavigate();
  const [why, setWhy] = useState(false);
  const g = state.data?.find((x) => x.id === godownId);
  const go = (to: string) => { onClose(); navigate(to); };

  return (
    <SidePane title={g?.name ?? 'Godown'} badge={<span className="chip info">Buffer godown</span>} onClose={onClose} onBack={why ? () => setWhy(false) : undefined}
      footer={g && !why && <>
        <button type="button" className="btn" onClick={() => go(`/rationalisation?district=${g.districtId}&godown=${g.id}`)}>Open in Rationalisation</button>
        <button type="button" className="btn" onClick={() => go(`/hire?district=${g.districtId}`)}>Compare in ranking</button>
        <button type="button" className="btn" onClick={() => go(`/godown-assessment?godown=${g.id}`)}>Assess</button>
        <button type="button" className="btn" onClick={() => setWhy(true)}>Why these numbers</button>
      </>}>
      <Async state={state}>{() => !g ? <div className="state">Godown not found.</div> : why ? (
        <>
          <div className="callout"><strong>Capacity and stock</strong>Utilisation = held ÷ capacity = {fmtNum(g.heldMt)} ÷ {fmtNum(g.capacityMt)} = {g.utilisationPct.toFixed(1)}%. Free space = usable capacity − held.</div>
          <div className="callout"><strong>Cost per MT handled</strong>(rent a year + throughput × (load-out + stack-in)) ÷ throughput = {fmtRupees(costPerMtHandled(g), 'full')} on an annual throughput of {fmtMt(g.annualThroughputMt)}. This formula is a documented assumption.</div>
          <div className="callout warn"><strong>Simulated record</strong>The godown, its stock, rent, rates and siding are generated demo values. Replace with the godown register, DOS stock, rent roll and H&amp;T master.</div>
          <ProvenanceNote ids={[g.prov, g.rent.prov, g.ht.prov, g.siding.prov]} />
        </>
      ) : (
        <>
          <h3>Basic details</h3>
          <KV rows={[['Code', g.code], ['Category', g.typeLabel], ['District', onOpenDistrict ? <button type="button" className="link" onClick={() => onOpenDistrict(g.districtId)}>{g.districtName}</button> : g.districtName], ['Mandal', g.mandalName], ['Status', g.status]]} />
          <h3>Storage position</h3>
          <KV rows={[['Capacity', fmtMt(g.capacityMt)], ['Usable', fmtMt(g.usableMt)], ['Held now', `${fmtMt(g.heldMt)} · ${g.utilisationPct.toFixed(0)}%`], ['Free', fmtMt(g.freeMt)], ['Condition', <Chip value={g.condition.condition} />], ['Last inspected', fmtDate(g.condition.lastInspected)], ['Days to stock paddy', g.daysToStockPaddy]]} />
          <h3>Commercials</h3>
          <KV rows={[['Rent', g.rent.rentPerMtMonth ? `${fmtRate(g.rent.rentPerMtMonth)} per MT a month` : 'Owned — no rent'], ['Rent a year', fmtRupees(g.rent.annualRent)], ['Load out of the stack', `${fmtRate(g.ht.loadOutPerMt)} per MT`], ['Take into the stack', `${fmtRate(g.ht.stackInPerMt)} per MT`], ['Receive CMR from a mill', `${fmtRate(g.ht.receiveCmrPerMt)} per MT`], ['Lift into a wagon', `${fmtRate(g.ht.wagonInPerMt)} per MT`], ['Lift out of a wagon', `${fmtRate(g.ht.wagonOutPerMt)} per MT`], ['H&T contractor', g.ht.contractor], ['Rate source', g.ht.rateSource]]} />
          <h3>Movement</h3>
          <KV rows={[['Rail siding', g.siding.hasSiding ? 'yes' : 'no'], ['Nearest rail-head', `${g.siding.nearestRailheadKm} km · ${g.siding.railheadName}`], ['State-owned', g.ownership === 'Owned' ? 'yes' : 'no — hired space']]} />
          <h3>Compartments</h3>
          <Async state={comps}>{(list) => (
            <div className="table-wrap" style={{ marginBottom: 12 }}>
              <table className="data">
                <thead><tr><th>Compartment</th><th className="num">Held (MT)</th><th>Fill</th><th className="num">Rent / year</th><th>Renewal</th></tr></thead>
                <tbody>{list.map((c) => <tr key={c.id}><td>{c.label} <span className="sub">{c.tenure}</span></td><td className="num">{fmtNum(c.heldMt)}</td><td><Meter pct={(c.heldMt / c.capacityMt) * 100} /></td><td className="num">{c.rentPerYear ? fmtRupees(c.rentPerYear) : '—'}</td><td>{fmtDate(c.leaseRenewalDate)}</td></tr>)}</tbody>
              </table>
            </div>
          )}</Async>
          <ProvenanceNote ids={[g.prov, g.rent.prov, g.ht.prov, g.condition.prov]} />
        </>
      )}</Async>
    </SidePane>
  );
}

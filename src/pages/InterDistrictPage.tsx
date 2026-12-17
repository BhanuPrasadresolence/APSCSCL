import { useEffect, useState } from 'react';
import { useMovementPlans, useTransferContext, useTransferRequests } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { businessRules } from '@/config/businessRules';
import { buildSystemPlan, choosePair, newPlan, toLine, type PairCost, type TransferContext } from '@/services/domain/transferService';
import { getProviders } from '@/services/data';
import type { MovementLine, MovementPlan, TransferRequest } from '@/types/domain';
import { Async, Chip, Empty, Kpi, KV, PageHead, Panel, ProvenanceNote, Select, SidePane, useToast } from '@/components/common/ui';
import { DataTable } from '@/components/tables/DataTable';
import { fmtDate, fmtNum, fmtPct, fmtRupees, fmtSigned } from '@/utils/format';

const STATUS_LABEL = { REVIEW: 'Review request', WAITING_SENDER: 'Waiting on sender', APPROVED: 'Approved', REJECTED: 'Rejected' } as const;

export default function InterDistrictPage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const toast = useToast();
  const buffer = businessRules.bufferOptions.some((b) => String(b.months) === geo.get('buffer')) ? Number(geo.get('buffer')) : businessRules.defaultBufferMonths;
  const position = geo.get('position');
  const ctx = useTransferContext(buffer);
  const [reqV, setReqV] = useState(0);
  const [planV, setPlanV] = useState(0);
  const requests = useTransferRequests(reqV);
  const plans = useMovementPlans(planV);
  const [planId, setPlanId] = useState('');
  const [why, setWhy] = useState<MovementLine | null>(null);
  const [review, setReview] = useState<TransferRequest | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const name = (id: string) => ref.districtById.get(id)?.name ?? id;

  const setStatus = async (ids: string[], status: 'APPROVED' | 'REJECTED') => {
    try {
      await Promise.all(ids.map((id) => getProviders().transfers.updateTransferStatus(id, status)));
      toast(`${ids.length} request(s) ${status.toLowerCase()} (demo, saved in this browser).`);
      setChecked([]); setReview(null); setReqV((v) => v + 1);
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not update the request'); }
  };

  return (
    <div className="page">
      <PageHead title="Inter-District Transfers" subtitle="Approvals, and surplus to deficit by road or rail">
        <span className="select"><span>Cycle</span><b>{ref.cycles[0].label}</b></span>
        <Select label="District" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        <button type="button" className="btn" onClick={() => { geo.reset(); setChecked([]); }}>↻ Reset</button>
      </PageHead>

      <Async state={ctx}>{(c) => {
        const rows = c.positions.filter((r) => (!geo.districtId || r.districtId === geo.districtId) && (!position || (position === 'short' ? r.surplusMt < 0 : r.surplusMt > 0)));
        return (
          <>
            <div className="kpis">
              <Kpi icon="!" tone="red" label="Districts short" value={c.totals.short} sub={`${fmtNum(c.totals.shortMt)} MT below requirement`} onClick={() => geo.set({ position: 'short', district: null })} />
              <Kpi icon="↗" tone="green" label="Districts with spare" value={c.totals.spare} sub={`${fmtNum(c.totals.spareMt)} MT can be sent`} onClick={() => geo.set({ position: 'spare', district: null })} />
              <Kpi icon="≡" label="Buffer in force" value={`${buffer} month${buffer === 1 ? '' : 's'}`} sub="held over the monthly target" />
              <Kpi icon="%" tone="purple" label="Discretionary share" value={fmtPct(c.totals.discretionarySharePct, 1)} sub="non-NFSA share of stock" />
            </div>

            <Panel title="How a District Requirement Is Set" subtitle="Government target plus a contingency buffer" actions={
              <Select label="Buffer held" value={String(buffer)} onChange={(v) => geo.set({ buffer: v })} options={businessRules.bufferOptions.map((b) => ({ value: String(b.months), label: b.label }))} />
            }>
              <p className="note">Requirement = monthly target × (1 + buffer months). AAY and PHH are statutory, so a district can only send stock from its non-statutory (non-NFSA) share.</p>
            </Panel>

            <div className="grid-side">
              <Panel title="Position of every district" subtitle="Against target plus buffer, with the non-NFSA share of the allotment">
                <DataTable rows={rows} rowKey={(r) => r.districtId} pageSize={5} exportName="district-transfer-position" noun="districts" searchPlaceholder="Search districts…" initialSort={{ key: 'pos', dir: 'asc' }} selectedKey={geo.districtId}
                  tools={<Select label="Position" value={position} onChange={(v) => geo.set({ position: v })} options={[{ value: '', label: 'All' }, { value: 'short', label: 'Short' }, { value: 'spare', label: 'Spare' }]} />}
                  columns={[
                    { key: 'name', header: 'District', cell: (r) => <button type="button" className="link" onClick={() => geo.setDistrict(r.districtId)}>{r.name}</button>, sortValue: (r) => r.name, searchValue: (r) => r.name },
                    { key: 'g', header: 'Godowns', num: true, cell: (r) => r.godowns, sortValue: (r) => r.godowns },
                    { key: 't', header: 'Monthly target (MT)', num: true, cell: (r) => fmtNum(r.monthlyTargetMt), sortValue: (r) => r.monthlyTargetMt },
                    { key: 'b', header: 'Buffer (MT)', num: true, cell: (r) => fmtNum(r.bufferMt), sortValue: (r) => r.bufferMt },
                    { key: 'r', header: 'Requirement (MT)', num: true, cell: (r) => fmtNum(r.requirementMt), sortValue: (r) => r.requirementMt },
                    { key: 's', header: 'Stock held (MT)', num: true, cell: (r) => fmtNum(r.stockMt), sortValue: (r) => r.stockMt },
                    { key: 'pos', header: 'Position (MT)', num: true, cell: (r) => <span className={r.surplusMt < 0 ? 'neg' : 'pos'}>{fmtSigned(r.surplusMt)}</span>, sortValue: (r) => Math.round(r.surplusMt) },
                    { key: 'n', header: 'Non-NFSA', num: true, cell: (r) => `${fmtPct(r.nonNfsaShare * 100)} · ${fmtNum(r.stockMt * r.nonNfsaShare)} MT`, sortValue: (r) => r.nonNfsaShare },
                  ]} />
              </Panel>
              <Builder ctx={c} onCreated={async (plan) => {
                try {
                  await getProviders().transfers.saveMovementPlan(plan);
                  setPlanId(plan.id); setPlanV((v) => v + 1);
                  toast(`Movement plan ${plan.id} created — saved in this browser.`);
                  setTimeout(() => document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' }), 150);
                } catch (e) { toast(e instanceof Error ? e.message : 'Could not save the plan'); }
              }} />
            </div>

            <Panel id="plans" title="Created movement plans" subtitle="Plans you create are saved in this browser only.">
              <Async state={plans}>{(list) => {
                if (!list.length) return <Empty>No movement plans yet. Use “Build a movement plan” above.</Empty>;
                const plan = list.find((p) => p.id === planId) ?? list[0];
                const lines = plan.lines.filter((l) => !geo.districtId || l.fromDistrictId === geo.districtId || l.toDistrictId === geo.districtId);
                const godown = (districtId: string, id: string) => c.godownsByDistrict.get(districtId)?.find((g) => g.id === id)?.name ?? id;
                return (
                  <>
                    <div className="tiles">
                      <div className="tile"><b>{lines.length}</b><small>Total movements</small></div>
                      <div className="tile"><b>{fmtNum(lines.reduce((a, l) => a + l.quantityMt, 0))} MT</b><small>Total quantity</small></div>
                      <div className="tile"><b>{new Set(lines.map((l) => l.fromDistrictId)).size}</b><small>Sending districts</small></div>
                      <div className="tile"><b>{new Set(lines.map((l) => l.toDistrictId)).size}</b><small>Receiving districts</small></div>
                      <div className="tile"><b>{fmtRupees(lines.reduce((a, l) => a + l.totalCost, 0))}</b><small>Total cost</small></div>
                    </div>
                    <DataTable key={plan.id} rows={lines} rowKey={(l) => l.id} pageSize={5} exportName={plan.id} noun="movements" searchPlaceholder="Search movements…"
                      tools={<>
                        <Select label="Movement plan" value={plan.id} onChange={setPlanId} options={list.map((p) => ({ value: p.id, label: `${p.id} · ${fmtDate(p.createdOn)}` }))} />
                        <span className="chip info">{plan.status}</span>
                      </>}
                      columns={[
                        { key: 'from', header: 'From district', cell: (l) => name(l.fromDistrictId), sortValue: (l) => name(l.fromDistrictId), searchValue: (l) => name(l.fromDistrictId) },
                        { key: 'to', header: 'To district', cell: (l) => name(l.toDistrictId), sortValue: (l) => name(l.toDistrictId), searchValue: (l) => name(l.toDistrictId) },
                        { key: 'sg', header: 'Sending godown', cell: (l) => godown(l.fromDistrictId, l.fromGodownId), searchValue: (l) => godown(l.fromDistrictId, l.fromGodownId) },
                        { key: 'rg', header: 'Receiving godown', cell: (l) => godown(l.toDistrictId, l.toGodownId), searchValue: (l) => godown(l.toDistrictId, l.toGodownId) },
                        { key: 'q', header: 'Quantity (MT)', num: true, cell: (l) => fmtNum(l.quantityMt), sortValue: (l) => l.quantityMt },
                        { key: 'km', header: 'Lane (km)', num: true, cell: (l) => fmtNum(l.distanceKm), sortValue: (l) => l.distanceKm },
                        { key: 'fr', header: 'Freight', num: true, cell: (l) => fmtRupees(l.freightCost, 'full'), sortValue: (l) => Math.round(l.freightCost) },
                        { key: 'ht', header: 'H&T', num: true, cell: (l) => fmtRupees(l.handlingCost, 'full'), sortValue: (l) => Math.round(l.handlingCost) },
                        { key: 'tc', header: 'Touches', num: true, cell: (l) => l.touches, sortValue: (l) => l.touches },
                        { key: 'mode', header: 'Mode', cell: (l) => l.mode, sortValue: (l) => l.mode },
                        { key: 'cost', header: 'Cost', num: true, cell: (l) => fmtRupees(l.totalCost, 'full'), sortValue: (l) => Math.round(l.totalCost) },
                        { key: 'why', header: 'Action', cell: (l) => <button type="button" className="btn sm" onClick={() => setWhy(l)}>Why</button> },
                      ]} />
                  </>
                );
              }}</Async>
            </Panel>

            <Panel title="Transfers needing approval">
              <Async state={requests}>{(list) => {
                const mine = list.filter((t) => !geo.districtId || t.fromDistrictId === geo.districtId || t.toDistrictId === geo.districtId);
                return (
                  <DataTable rows={mine} rowKey={(t) => t.id} pageSize={5} noun="requests" searchPlaceholder="Search requests…" exportName="transfer-requests"
                    tools={<button type="button" className="btn" disabled={!checked.length} onClick={() => setStatus(checked, 'APPROVED')}>Approve selected ({checked.length})</button>}
                    columns={[
                      { key: 'sel', header: '', cell: (t) => <input type="checkbox" aria-label={`Select ${t.id}`} disabled={t.status !== 'REVIEW'} checked={checked.includes(t.id)} onChange={() => setChecked((c2) => (c2.includes(t.id) ? c2.filter((x) => x !== t.id) : [...c2, t.id]))} />, exportValue: () => '' },
                      { key: 'from', header: 'From district', cell: (t) => name(t.fromDistrictId), sortValue: (t) => name(t.fromDistrictId), searchValue: (t) => `${t.id} ${name(t.fromDistrictId)} ${name(t.toDistrictId)}` },
                      { key: 'to', header: 'To district', cell: (t) => name(t.toDistrictId), sortValue: (t) => name(t.toDistrictId) },
                      { key: 'q', header: 'Quantity (MT)', num: true, cell: (t) => fmtNum(t.quantityMt), sortValue: (t) => t.quantityMt },
                      { key: 'by', header: 'Requested by', cell: (t) => <>{t.requestedBy}<span className="sub">{fmtDate(t.requestedOn)}</span></>, sortValue: (t) => t.requestedOn },
                      { key: 'st', header: 'Status', cell: (t) => <Chip value={t.status} label={STATUS_LABEL[t.status]} />, sortValue: (t) => t.status },
                      { key: 'act', header: 'Action', cell: (t) => <button type="button" className="btn sm" onClick={() => setReview(t)}>{t.status === 'REVIEW' ? 'Review' : 'View'}</button> },
                    ]} />
                );
              }}</Async>
            </Panel>
            <ProvenanceNote ids={[...c.positions.flatMap((p) => p.prov), c.rateCard.prov]} />
            {why && <WhyLine ctx={c} line={why} onClose={() => setWhy(null)} />}
            {review && (
              <SidePane title={`Transfer ${review.id}`} onClose={() => setReview(null)} footer={review.status === 'REVIEW' && <>
                <button type="button" className="btn" onClick={() => setStatus([review.id], 'REJECTED')}>Reject</button>
                <button type="button" className="btn green" onClick={() => setStatus([review.id], 'APPROVED')}>Approve</button>
              </>}>
                <KV rows={[['From', name(review.fromDistrictId)], ['To', name(review.toDistrictId)], ['Quantity', `${fmtNum(review.quantityMt)} MT`], ['Requested by', review.requestedBy], ['Requested on', fmtDate(review.requestedOn)], ['Status', STATUS_LABEL[review.status]], ['Sender position', `${fmtSigned(c.positions.find((p) => p.districtId === review.fromDistrictId)?.surplusMt)} MT`], ['Receiver position', `${fmtSigned(c.positions.find((p) => p.districtId === review.toDistrictId)?.surplusMt)} MT`]]} />
                <p className="note">Approvals here are a demo and are stored in this browser. Real authority gates come with the back end.</p>
              </SidePane>
            )}
          </>
        );
      }}</Async>
    </div>
  );
}

function Builder({ ctx, onCreated }: { ctx: TransferContext; onCreated: (p: MovementPlan) => void | Promise<void> }) {
  const [mode, setMode] = useState<'SYSTEM' | 'MANUAL'>('SYSTEM');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [qty, setQty] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [pairIdx, setPairIdx] = useState(0);
  const toast = useToast();
  const senders = ctx.positions.filter((p) => p.surplusMt > 0).sort((a, b) => b.surplusMt - a.surplusMt);
  const receivers = ctx.positions.filter((p) => p.surplusMt < 0).sort((a, b) => a.surplusMt - b.surplusMt);
  useEffect(() => { setPairIdx(0); }, [from, to, qty]);
  const quantity = Number(qty);
  const options = mode === 'MANUAL' && from && to && quantity > 0 ? choosePair(ctx, from, to, quantity).alternatives : [];
  const pair: PairCost | undefined = options[pairIdx];
  const note = files.length ? `Supporting files (names only): ${files.join(', ')}` : undefined;

  const create = () => {
    if (mode === 'SYSTEM') {
      const lines = buildSystemPlan(ctx);
      if (!lines.length) { toast('No district is both short and able to be served — no movement needed.'); return; }
      void onCreated(newPlan(lines, 'SYSTEM', ctx.bufferMonths, note));
      return;
    }
    if (!from || !to || !(quantity > 0)) { toast('Choose the sending district, receiving district and a quantity.'); return; }
    if (from === to) { toast('Sending and receiving districts must differ.'); return; }
    if (!pair) { toast('No godown pair has stock and free space for this move.'); return; }
    void onCreated(newPlan([toLine(from, to, pair)], 'MANUAL', ctx.bufferMonths, note));
  };

  return (
    <Panel id="plan" title="Build a movement plan" subtitle="Let the system pair the districts, or fix them yourself">
      <div className="segmented" style={{ marginBottom: 10 }}>
        <button type="button" className={mode === 'SYSTEM' ? 'active' : ''} onClick={() => setMode('SYSTEM')}>System decides</button>
        <button type="button" className={mode === 'MANUAL' ? 'active' : ''} onClick={() => setMode('MANUAL')}>I choose the districts</button>
      </div>
      {mode === 'MANUAL' ? (
        <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
          <Select label="From" value={from} onChange={setFrom} options={[{ value: '', label: 'Choose district' }, ...senders.map((p) => ({ value: p.districtId, label: `${p.name} (+${fmtNum(p.surplusMt)})` }))]} />
          <Select label="To" value={to} onChange={setTo} options={[{ value: '', label: 'Choose district' }, ...receivers.map((p) => ({ value: p.districtId, label: `${p.name} (${fmtNum(p.surplusMt)})` }))]} />
          <input className="input" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Quantity (MT)" aria-label="Quantity in MT" />
          {!!options.length && <Select label="Godown pair" value={String(pairIdx)} onChange={(v) => setPairIdx(Number(v))} options={options.map((o, i) => ({ value: String(i), label: `${o.send.name} → ${o.recv.name} · ₹${Math.round(o.costPerMt)}/MT` }))} />}
          {pair && <div className="callout"><strong>{fmtRupees(pair.totalCost, 'full')} by {pair.mode.toLowerCase()} · {fmtNum(pair.quantityMt)} MT</strong>{Math.round(pair.distanceKm)} km · {pair.touches} touches{pair.rail.reason && ` · ${pair.rail.reason}`}{pair.quantityMt < quantity && ' · Capped by stock or free space in this pair.'}</div>}
        </div>
      ) : (
        <div className="callout ok"><strong>System decides</strong>The system pairs districts with spare stock to those short of requirement, taking the cheapest lane first each time.</div>
      )}
      <label className="btn" style={{ width: '100%', marginBottom: 6 }}>⇧ Upload GO documents (optional)<input type="file" multiple hidden onChange={(e) => setFiles([...(e.target.files ?? [])].map((f) => f.name))} /></label>
      {!!files.length && <p className="note">{files.join(', ')} — names are recorded; files are not uploaded anywhere.</p>}
      <button type="button" className="btn primary" style={{ width: '100%' }} onClick={create}>Create the movement plan</button>
    </Panel>
  );
}

function WhyLine({ ctx, line, onClose }: { ctx: TransferContext; line: MovementLine; onClose: () => void }) {
  const send = ctx.godownsByDistrict.get(line.fromDistrictId)?.find((g) => g.id === line.fromGodownId);
  const recv = ctx.godownsByDistrict.get(line.toDistrictId)?.find((g) => g.id === line.toGodownId);
  const { alternatives } = choosePair(ctx, line.fromDistrictId, line.toDistrictId, line.quantityMt);
  const pc = alternatives.find((a) => a.send.id === line.fromGodownId && a.recv.id === line.toGodownId) ?? alternatives[0];
  const from = ctx.districtById.get(line.fromDistrictId)?.name;
  const to = ctx.districtById.get(line.toDistrictId)?.name;
  return (
    <SidePane title={`${from} → ${to}`} wide onClose={onClose}>
      <KV rows={[['Quantity', `${fmtNum(line.quantityMt)} MT`], ['Lane length', `${fmtNum(line.distanceKm)} km (estimated)`], ['Mode', line.mode], ['Times the stock is handled', line.touches], ['Sending godown', send?.name ?? line.fromGodownId], ['Receiving godown', recv?.name ?? line.toGodownId], ['Road cost', fmtRupees(line.roadCost, 'full')], ['Rail cost', line.railCost === null ? 'Below rake minimum' : fmtRupees(line.railCost, 'full')]]} />
      {pc && (
        <>
          <h3>The handling chain, step by step</h3>
          <div className="grid-2">
            {([['Road', pc.road], ['Rail', pc.rail]] as const).map(([label, leg]) => (
              <div key={label} className="table-wrap"><table className="data"><thead><tr><th>{label}</th><th className="num">₹ / MT</th></tr></thead>
                <tbody>{leg.chain.map(([s, v]) => <tr key={s}><td>{s}</td><td className="num">{fmtNum(v)}</td></tr>)}<tr><td><b>Total handling</b></td><td className="num"><b>{fmtNum(leg.chain.reduce((a, [, v]) => a + v, 0))}</b></td></tr></tbody></table></div>
            ))}
          </div>
          <h3 style={{ marginTop: 12 }}>Other godown pairs considered</h3>
          <div className="table-wrap"><table className="data"><thead><tr><th>Sending</th><th>Receiving</th><th className="num">₹/MT</th><th>Mode</th><th className="num">Touches</th></tr></thead>
            <tbody>{alternatives.map((a) => <tr key={a.send.id + a.recv.id} className={a.send.id === line.fromGodownId && a.recv.id === line.toGodownId ? 'sel' : ''}><td>{a.send.name}</td><td>{a.recv.name}</td><td className="num">{fmtNum(a.costPerMt)}</td><td>{a.mode}</td><td className="num">{a.touches}</td></tr>)}</tbody></table></div>
        </>
      )}
      <p className="note" style={{ marginTop: 8 }}>Freight and H&amp;T rates are simulated; lane length is estimated from district headquarters.</p>
    </SidePane>
  );
}

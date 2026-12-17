import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useIntraDistrict } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { INTRA_STAGES, intraKpis, type IntraStage } from '@/services/domain/intraService';
import type { IntraDistrictData } from '@/types/domain';
import { Async, Kpi, KV, Meter, PageHead, Panel, ProvenanceNote, Select, SidePane } from '@/components/common/ui';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { fmtNum, fmtPct } from '@/utils/format';

type Row = Record<string, number | string> & { districtId: string };

const n = (key: string, header: string, fmt: (v: number) => string = fmtNum): Column<Row> => ({ key, header, num: true, cell: (r) => fmt(r[key] as number), sortValue: (r) => r[key] as number });
const pct = (key: string, header: string): Column<Row> => n(key, header, (v) => fmtPct(v, 1));
const COLUMNS: Record<IntraStage, Column<Row>[]> = {
  rsk: [n('rsksProcuring', 'RSKs procuring'), n('rsksTotal', 'RSKs total'), n('gunniesLakhBags', 'Gunnies in hand (lakh bags)', (v) => v.toFixed(2)), n('procuredMt', 'Procured (MT)'), pct('avgMoisturePct', 'Average moisture'), pct('paidWithin24hPct', 'Paid within 24 h'), n('paddyLyingMt', 'Paddy lying at RSK (MT)'), pct('ackByMillPct', 'Acknowledged by mill'), n('unackChits', 'Unacknowledged > 48 h'), n('millsServed', 'Mills served'), pct('trucksOnGpsPct', 'Trucks on GPS'), n('anomalies', 'Watchtower anomalies')],
  cmr: [n('mills', 'Mills'), n('cmrDueMt', 'CMR due (MT)'), n('deliveredMt', 'Delivered (MT)'), n('pendingMt', 'Pending (MT)'), n('bgLockedCr', 'BG locked (₹ Cr)', (v) => v.toFixed(2)), pct('acceptedPct', 'Accepted'), n('rejectedLots', 'Rejected lots')],
  buffer: [n('quantityMovedMt', 'Quantity moved (MT)'), n('vehiclesTotal', 'Vehicles'), n('vehiclesActive', 'Active'), n('trips', 'Trips'), n('inTransit', 'In transit'), n('openIncidents', 'Open incidents'), n('critical', 'Critical')],
  fps: [n('quantityDeliveredMt', 'Quantity delivered (MT)'), n('vehiclesTotal', 'Vehicles'), n('vehiclesActive', 'Active'), n('trips', 'Trips'), n('inTransit', 'In transit'), n('fpsServed', 'FPS served'), n('openIncidents', 'Open incidents'), n('critical', 'Critical')],
};
const DATA_KEY: Record<IntraStage, keyof IntraDistrictData> = { rsk: 'rsk', cmr: 'cmr', buffer: 'bufferMls', fps: 'mlsFps' };
const TITLES: Record<IntraStage, string> = { rsk: 'RSKs by District', cmr: 'CMR delivery by District', buffer: 'Buffer → MLS movement by District', fps: 'MLS → FPS delivery by District' };

export default function IntraDistrictPage() {
  const { stage: raw } = useParams();
  const stage: IntraStage = INTRA_STAGES.some((s) => s.id === raw) ? (raw as IntraStage) : 'rsk';
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ref = useReference();
  const geo = useGeoFilter();
  const state = useIntraDistrict();
  const [detail, setDetail] = useState<Row | null>(null);
  const goStage = (s: IntraStage) => { setDetail(null); navigate({ pathname: `/intra-district/${s}`, search: params.toString() }); };

  return (
    <div className="page">
      <PageHead title="Intra-District Movement" subtitle="Movement within the district">
        <Select label="District" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        {stage === 'rsk' && <Select label="Mandal" value={geo.mandalId} onChange={geo.setMandal} options={geo.mandalOptions} />}
        <button type="button" className="btn" onClick={() => geo.reset()}>↻ Reset</button>
      </PageHead>
      <div className="tabs" role="tablist">{INTRA_STAGES.map((s) => <button type="button" role="tab" aria-selected={stage === s.id} key={s.id} className={stage === s.id ? 'active' : ''} onClick={() => goStage(s.id)}>{s.label}</button>)}</div>

      <Async state={state}>{(d) => {
        const all = d[DATA_KEY[stage]] as unknown as Row[];
        const mandalRows = d.rskMandal.filter((m) => m.districtId === geo.districtId && (!geo.mandalId || m.mandalId === geo.mandalId));
        const rows = all.filter((r) => !geo.districtId || r.districtId === geo.districtId);
        const name = (r: Row) => ref.districtById.get(r.districtId)?.name ?? r.districtId;
        const columns: Column<Row>[] = [
          { key: 'district', header: 'District', cell: (r) => <button type="button" className="link" onClick={(e) => { e.stopPropagation(); if (stage === 'rsk') geo.setDistrict(r.districtId); else setDetail(r); }}>{name(r)} ›</button>, sortValue: name, searchValue: name },
          ...COLUMNS[stage],
        ];
        return (
          <>
            <div className="kpis">{intraKpis(d, stage, geo.districtId || undefined).map((k) => <Kpi key={k.label} label={k.label} value={k.value} sub={k.sub} tone={k.tone} />)}</div>
            {stage === 'rsk' && geo.districtId ? (
              <Panel title={`RSKs by Mandal — ${ref.districtById.get(geo.districtId)?.name}`} actions={<button type="button" className="btn" onClick={() => geo.setDistrict('')}>← Andhra Pradesh</button>}>
                <DataTable rows={mandalRows} rowKey={(m) => m.mandalId} exportName="rsk-mandals" noun="mandals" searchPlaceholder="Search mandals…"
                  columns={[
                    { key: 'name', header: 'Mandal', cell: (m) => <b>{ref.mandalById.get(m.mandalId)?.name}</b>, sortValue: (m) => ref.mandalById.get(m.mandalId)?.name, searchValue: (m) => ref.mandalById.get(m.mandalId)?.name ?? '' },
                    { key: 'r', header: 'RSKs (procuring / total)', num: true, cell: (m) => `${m.rsksProcuring} / ${m.rsksTotal}`, sortValue: (m) => m.rsksProcuring },
                    { key: 'p', header: 'Procured vs target', cell: (m) => <Meter pct={m.targetMt ? (m.procuredMt / m.targetMt) * 100 : 0} />, sortValue: (m) => m.procuredMt },
                    { key: 'm', header: 'Average moisture', num: true, cell: (m) => fmtPct(m.avgMoisturePct, 1), sortValue: (m) => m.avgMoisturePct },
                    { key: 'paid', header: 'Paid within 24 h', num: true, cell: (m) => fmtPct(m.paidWithin24hPct, 1), sortValue: (m) => m.paidWithin24hPct },
                    { key: 'l', header: 'Paddy lying (MT)', num: true, cell: (m) => fmtNum(m.paddyLyingMt), sortValue: (m) => m.paddyLyingMt },
                    { key: 'u', header: 'Unacknowledged chits', num: true, cell: (m) => m.unackChits, sortValue: (m) => m.unackChits },
                  ]} />
              </Panel>
            ) : (
              <Panel title={TITLES[stage]} subtitle="Andhra Pradesh">
                <DataTable key={stage} rows={rows} columns={columns} rowKey={(r) => r.districtId} exportName={`intra-${stage}`} noun="districts" searchPlaceholder="Search districts…" onRowClick={(r) => (stage === 'rsk' ? geo.setDistrict(r.districtId) : setDetail(r))} />
              </Panel>
            )}
            <ProvenanceNote ids={all.map((r) => String(r.prov))} />
            {detail && (
              <SidePane title={name(detail)} onClose={() => setDetail(null)} footer={<button type="button" className="btn" onClick={() => navigate(`/statewide?district=${detail.districtId}`)}>Open district</button>}>
                <KV rows={COLUMNS[stage].map((c) => [c.header, c.cell(detail, 0)])} />
              </SidePane>
            )}
          </>
        );
      }}</Async>
    </div>
  );
}

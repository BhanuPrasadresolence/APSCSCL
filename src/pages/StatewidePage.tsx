import { useState } from 'react';
import { useDistrictPositions, useMandalPositions } from '@/hooks/useDomain';
import { useGeoFilter } from '@/hooks/useUrlFilters';
import { useReference } from '@/context/ReferenceContext';
import { Async, Kpi, Meter, PageHead, Panel, ProvenanceNote, Select } from '@/components/common/ui';
import { DataTable } from '@/components/tables/DataTable';
import { DistrictMap, STATUS_FILL } from '@/components/charts/DistrictMap';
import { DistrictPanel } from '@/components/profiles/DistrictPanel';
import { GodownProfile } from '@/components/profiles/GodownProfile';
import { DistrictTabs, positionColumns, tabRows, type DistrictTab } from './OverviewPage';
import { fmtLmt, fmtNum, fmtSignedLmt } from '@/utils/format';

export default function StatewidePage() {
  const ref = useReference();
  const geo = useGeoFilter();
  const periodId = ref.periods.some((p) => p.id === geo.get('period')) ? geo.get('period') : ref.currentPeriod.id;
  const period = ref.periods.find((p) => p.id === periodId)!;
  const view = geo.get('view') === 'map' ? 'map' : 'table';
  const level = geo.get('level') === 'mandal' ? 'mandal' : 'district';
  const status = geo.get('status');
  const state = useDistrictPositions(periodId);
  const mandals = useMandalPositions(geo.districtId || undefined);
  const [tab, setTab] = useState<DistrictTab>('All Districts');
  const [godown, setGodown] = useState('');
  const fys = [...new Set(ref.periods.map((p) => p.fy))];
  const setPeriod = (fy: string, season: string) => {
    const p = ref.periods.find((x) => x.fy === fy && x.season === season) ?? ref.periods.find((x) => x.fy === fy);
    if (p) geo.set({ period: p.id });
  };

  return (
    <div className="page">
      <PageHead title="District-wise View" subtitle="Compare district-wise stock, demand, and capacity.">
        <Select label="Financial Year" value={period.fy} onChange={(fy) => setPeriod(fy, period.season)} options={fys.map((f) => ({ value: f, label: f }))} />
        <Select label="Season" value={period.season} onChange={(s) => setPeriod(period.fy, s)} options={ref.periods.filter((p) => p.fy === period.fy).map((p) => ({ value: p.season, label: p.season }))} />
        <Select label="View Level" value={level} onChange={(v) => geo.set({ level: v === 'mandal' ? v : null, view: null })} options={[{ value: 'district', label: 'District' }, { value: 'mandal', label: 'Mandal' }]} />
        <Select label="District" value={geo.districtId} onChange={geo.setDistrict} options={geo.districtOptions} />
        <Select label="Status" value={status} onChange={(v) => geo.set({ status: v })} options={[{ value: '', label: 'All statuses' }, { value: 'Surplus', label: 'Surplus' }, { value: 'Adequate', label: 'Adequate' }, { value: 'Deficit', label: 'Deficit' }]} />
        <button type="button" className="btn" onClick={() => geo.reset()}>↻ Reset</button>
      </PageHead>

      <Async state={state}>{(d) => {
        const t = d.totals; const prev = t.prevStatusCounts;
        const selected = d.rows.find((r) => r.districtId === geo.districtId);
        const rows = status ? d.rows.filter((r) => r.status === status) : d.rows;
        const by = new Map(rows.map((r) => [r.districtId, r]));
        const delta = (n: number, p?: number) => (p === undefined ? 'No prior-year figure' : n === p ? 'No change vs last year' : `${n > p ? '↑ +' : '↓ '}${n - p} vs last year`);
        return (
          <>
            <div className="kpis">
              <Kpi icon="↑" tone="green" label="Surplus Districts" value={t.surplus} sub={delta(t.surplus, prev?.surplus)} onClick={() => geo.set({ status: 'Surplus', district: null })} />
              <Kpi icon="✓" tone="orange" label="Adequate Districts" value={t.adequate} sub={delta(t.adequate, prev?.adequate)} onClick={() => geo.set({ status: 'Adequate', district: null })} />
              <Kpi icon="!" tone="red" label="Deficit Districts" value={t.deficit} sub={delta(t.deficit, prev?.deficit)} onClick={() => geo.set({ status: 'Deficit', district: null })} />
              <Kpi icon="🏛" tone="blue" label="Total Storage Capacity" value={fmtLmt(t.capacityMt)} unit="LMT" sub={<Meter pct={t.utilisationPct} />} />
            </div>

            <div className={selected ? 'grid-side' : ''}>
              {level === 'mandal' ? (
                <Panel title="Mandal Overview" subtitle="Capacity and stock aggregated from godowns. Allocation is district-level, so no mandal surplus is computed.">
                  <Async state={mandals}>{(list) => (
                    <DataTable rows={list} rowKey={(m) => m.mandalId} exportName="mandal-position" noun="mandals" searchPlaceholder="Search mandals…" onRowClick={(m) => geo.setDistrict(m.districtId)}
                      columns={[
                        { key: 'name', header: 'Mandal', cell: (m) => <b>{m.name}</b>, sortValue: (m) => m.name, searchValue: (m) => m.name },
                        { key: 'district', header: 'District', cell: (m) => m.districtName, sortValue: (m) => m.districtName, searchValue: (m) => m.districtName },
                        { key: 'godowns', header: 'Godowns', num: true, cell: (m) => m.godowns, sortValue: (m) => m.godowns },
                        { key: 'held', header: 'Held (MT)', num: true, cell: (m) => fmtNum(m.heldMt), sortValue: (m) => Math.round(m.heldMt) },
                        { key: 'cap', header: 'Capacity (MT)', num: true, cell: (m) => fmtNum(m.capacityMt), sortValue: (m) => m.capacityMt },
                        { key: 'use', header: 'Utilisation', cell: (m) => (m.godowns ? <Meter pct={m.utilisationPct} /> : '—'), sortValue: (m) => Math.round(m.utilisationPct) },
                      ]} />
                  )}</Async>
                </Panel>
              ) : (
                <Panel title="District Overview" actions={
                  <div className="segmented">
                    <button type="button" className={view === 'table' ? 'active' : ''} onClick={() => geo.set({ view: null })}>Table View</button>
                    <button type="button" className={view === 'map' ? 'active' : ''} onClick={() => geo.set({ view: 'map' })}>Map View</button>
                  </div>
                }>
                  {view === 'map' ? (
                    <DistrictMap selectedId={geo.districtId || undefined} onSelect={geo.setDistrict}
                      fill={(id) => { const r = by.get(id); return r ? STATUS_FILL[r.status] : '#dbe3ec'; }}
                      tooltip={(id) => { const r = d.rows.find((x) => x.districtId === id); return r ? `${r.name}: ${fmtSignedLmt(r.surplusMt)} LMT, ${r.status}` : ''; }}
                      legend={[{ color: STATUS_FILL.Surplus, label: 'Surplus' }, { color: STATUS_FILL.Adequate, label: 'Adequate' }, { color: STATUS_FILL.Deficit, label: 'Deficit' }]} />
                  ) : (
                    <>
                      <DistrictTabs value={tab} onChange={setTab} />
                      <DataTable key={tab} rows={tabRows(rows, tab)} columns={positionColumns} rowKey={(r) => r.districtId} selectedKey={geo.districtId} onRowClick={(r) => geo.setDistrict(r.districtId)} searchPlaceholder="Search districts…" exportName="district-position" noun="districts" pageSize={selected ? 10 : 20} />
                    </>
                  )}
                </Panel>
              )}
              {selected && <DistrictPanel key={selected.districtId} row={selected} periodLabel={d.period.label} onClose={() => geo.setDistrict('')} onGodown={setGodown} />}
            </div>
            <ProvenanceNote ids={d.prov} />
          </>
        );
      }}</Async>
      {godown && <GodownProfile godownId={godown} onClose={() => setGodown('')} />}
    </div>
  );
}

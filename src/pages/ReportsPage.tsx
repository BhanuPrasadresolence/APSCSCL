import { useState } from 'react';
import { useReportHistory } from '@/hooks/useDomain';
import { useReference } from '@/context/ReferenceContext';
import { REPORT_TYPES, buildReport, downloadReportCsv, newReportRecord, openReportPrintView, type ReportType } from '@/services/domain/reportService';
import { getProviders } from '@/services/data';
import type { ReportRecord } from '@/types/domain';
import { Async, Chip, PageHead, Panel, ProvenanceNote, Select, useToast } from '@/components/common/ui';
import { DataTable } from '@/components/tables/DataTable';
import { fmtDate } from '@/utils/format';

interface Opts { districtId: string; periodId: string; format: 'PDF' | 'CSV' }

export default function ReportsPage() {
  const ref = useReference();
  const toast = useToast();
  const [type, setType] = useState<ReportType>('statewide-position');
  const [districtId, setDistrict] = useState('');
  const [periodId, setPeriod] = useState(ref.currentPeriod.id);
  const [format, setFormat] = useState<'PDF' | 'CSV'>('CSV');
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const history = useReportHistory(version);
  const label = (id: string) => REPORT_TYPES.find((r) => r.id === id)?.label ?? id;

  const generate = async (t: ReportType, opts: Opts, record = true) => {
    setBusy(true);
    try {
      const table = await buildReport(t, { periodId: opts.periodId, districtId: opts.districtId || undefined, cycleId: ref.cycles[0].id });
      const scope = opts.districtId ? ref.districtById.get(opts.districtId)!.name : 'Statewide';
      const period = ref.periods.find((p) => p.id === opts.periodId)?.label ?? '';
      if (opts.format === 'CSV') downloadReportCsv(table, `${t}-${scope.replace(/\W+/g, '-').toLowerCase()}.csv`);
      else if (!openReportPrintView(table, { scope, period })) { toast('Allow pop-ups for this site to open the print view.'); return; }
      if (record) { await getProviders().reports.addReportRecord(newReportRecord(t, scope, period, opts.format)); setVersion((v) => v + 1); }
      toast(`${label(t)} · ${opts.format === 'CSV' ? 'downloaded' : 'opened for printing / saving as PDF'}.`);
    } catch (e) { toast(e instanceof Error ? e.message : 'Report failed'); }
    finally { setBusy(false); }
  };
  const again = (r: ReportRecord) => generate(r.reportType as ReportType, {
    districtId: ref.districts.find((d) => d.name === r.scope)?.id ?? '',
    periodId: ref.periods.find((p) => p.label === r.period)?.id ?? ref.currentPeriod.id,
    format: r.format,
  }, false);

  return (
    <div className="page">
      <PageHead title="Reports & Downloads" subtitle="Generate and download reports from the decision data (demo values)." />
      <div className="grid-2">
        <Panel title="Generate Report" subtitle="Select a report, configure the details and download.">
          <div style={{ display: 'grid', gap: 8 }}>
            {REPORT_TYPES.map((r) => <label key={r.id} className={`option ${type === r.id ? 'selected' : ''}`}><input type="radio" name="report" checked={type === r.id} onChange={() => setType(r.id)} /><span><strong>{r.label}</strong><span className="sub">{r.description}</span></span></label>)}
            <div className="filters">
              <Select label="Scope" value={districtId} onChange={setDistrict} options={[{ value: '', label: 'Statewide' }, ...ref.districts.map((d) => ({ value: d.id, label: d.name }))]} />
              <Select label="Period" value={periodId} onChange={setPeriod} options={ref.periods.map((p) => ({ value: p.id, label: p.label }))} />
              <Select label="Format" value={format} onChange={(v) => setFormat(v as 'PDF' | 'CSV')} options={[{ value: 'CSV', label: 'CSV (Excel)' }, { value: 'PDF', label: 'PDF (print view)' }]} />
            </div>
            {type !== 'statewide-position' && <p className="note">Period applies to the Statewide Position report; this one reflects the current cycle.</p>}
            <button type="button" className="btn primary" disabled={busy} onClick={() => generate(type, { districtId, periodId, format })}>{busy ? 'Generating…' : 'Generate Report'}</button>
          </div>
        </Panel>
        <Panel title="Quick Reports" subtitle="Statewide, current period, CSV.">
          {REPORT_TYPES.map((r) => (
            <div key={r.id} className="filters" style={{ justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #edf1f6' }}>
              <span><b>{r.label}</b><span className="sub">{r.description}</span></span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => generate(r.id, { districtId: '', periodId: ref.currentPeriod.id, format: 'CSV' })}>Generate</button>
            </div>
          ))}
        </Panel>
      </div>
      <Panel title="Recent Downloads" subtitle="Download again re-creates the report from current data.">
        <Async state={history}>{(list) => (
          <DataTable rows={list} rowKey={(r) => r.id} pageSize={5} noun="reports" searchPlaceholder="Search reports…"
            columns={[
              { key: 'name', header: 'Report', cell: (r) => <b>{label(r.reportType)}</b>, sortValue: (r) => label(r.reportType), searchValue: (r) => `${label(r.reportType)} ${r.scope} ${r.period}` },
              { key: 'scope', header: 'Scope', cell: (r) => r.scope, sortValue: (r) => r.scope },
              { key: 'period', header: 'Period', cell: (r) => r.period, sortValue: (r) => r.period },
              { key: 'format', header: 'Format', cell: (r) => r.format, sortValue: (r) => r.format },
              { key: 'on', header: 'Generated on', cell: (r) => fmtDate(r.generatedOn, true), sortValue: (r) => r.generatedOn },
              { key: 'by', header: 'Generated by', cell: (r) => r.generatedBy, sortValue: (r) => r.generatedBy },
              { key: 'status', header: 'Status', cell: (r) => <Chip value={r.status} />, sortValue: (r) => r.status },
              { key: 'act', header: 'Action', cell: (r) => <button type="button" className="btn sm" disabled={busy} onClick={() => again(r)}>Download</button> },
            ]} />
        )}</Async>
      </Panel>
      {history.data && <ProvenanceNote ids={history.data.map((r) => r.prov)} />}
    </div>
  );
}

// Report generation. Each report is a table built from the same domain services the screens use,
// so a downloaded report always matches what is on screen. Output: CSV (opens in Excel) or a
// print-ready page the browser can save as PDF.
import { getProviders } from '@/services/data';
import type { ReportRecord } from '@/types/domain';
import { downloadText, toCsv } from '@/utils/csv';
import { fmtDate } from '@/utils/format';
import { dataBanner } from '@/config/dataBanner';
import { loadGodownDetails } from './godownService';
import { loadDistrictPositions } from './positionService';
import { loadReferenceData } from './referenceService';
import { loadAssessmentOverview, STAGE_LABEL } from './assessmentService';
import { loadSeasonalModel } from './seasonalService';
import { loadRationalisation } from './rationalisationService';

export type ReportType = 'statewide-position' | 'storage-utilisation' | 'movement-summary' | 'financial-summary' | 'seasonal-capacity' | 'assessment-status';
export const REPORT_TYPES: { id: ReportType; label: string; description: string }[] = [
  { id: 'statewide-position', label: 'Statewide Position', description: 'District-wise stock, requirement, surplus/deficit and coverage.' },
  { id: 'storage-utilisation', label: 'Storage Utilisation', description: 'Godown-wise capacity, occupancy and availability.' },
  { id: 'movement-summary', label: 'Movement Summary', description: 'Inter-district transfer requests and created movement plans.' },
  { id: 'financial-summary', label: 'Financial Summary', description: 'Rent on hired space and the saving available from consolidation.' },
  { id: 'seasonal-capacity', label: 'Seasonal Capacity', description: 'Peak month, capacity needed and capacity held per district.' },
  { id: 'assessment-status', label: 'Assessment Status', description: 'Where every godown sits in the inspection chain, with scores.' },
];

export interface ReportTable { title: string; headers: string[]; rows: (string | number)[][] }

export async function buildReport(type: ReportType, opts: { periodId: string; districtId?: string; cycleId: string }): Promise<ReportTable> {
  const ref = await loadReferenceData();
  const d = opts.districtId;
  const r = (n: number) => Math.round(n);
  switch (type) {
    case 'statewide-position': {
      const p = await loadDistrictPositions(opts.periodId);
      const rows = p.rows.filter((x) => !d || x.districtId === d);
      return { title: `Statewide Position — ${p.period.label}`, headers: ['District', 'Stock (MT)', 'Monthly target (MT)', 'Requirement (MT)', 'Surplus / Deficit (MT)', 'Coverage (days)', 'Status'], rows: rows.map((x) => [x.name, r(x.stockMt), r(x.monthlyTargetMt), r(x.requirementMt), r(x.surplusMt), r(x.coverageDays), x.status]) };
    }
    case 'storage-utilisation': {
      const g = await loadGodownDetails({ districtId: d });
      return { title: 'Storage Utilisation', headers: ['Godown', 'Code', 'District', 'Mandal', 'Type', 'Ownership', 'Capacity (MT)', 'Held (MT)', 'Free (MT)', 'Utilisation %', 'Condition'], rows: g.map((x) => [x.name, x.code, x.districtName, x.mandalName, x.typeLabel, x.ownership, x.capacityMt, r(x.heldMt), r(x.freeMt), x.utilisationPct.toFixed(1), x.condition.condition]) };
    }
    case 'movement-summary': {
      const p = getProviders();
      const [reqs, plans] = await Promise.all([p.transfers.getTransferRequests(), p.transfers.getMovementPlans()]);
      const name = (id: string) => ref.districtById.get(id)?.name ?? id;
      const rows: (string | number)[][] = [
        ...reqs.filter((x) => !d || x.fromDistrictId === d || x.toDistrictId === d).map((x) => ['Request', x.id, name(x.fromDistrictId), name(x.toDistrictId), x.quantityMt, '', x.status, fmtDate(x.requestedOn)]),
        ...plans.flatMap((pl) => pl.lines.filter((l) => !d || l.fromDistrictId === d || l.toDistrictId === d).map((l) => ['Plan line', pl.id, name(l.fromDistrictId), name(l.toDistrictId), l.quantityMt, l.mode, pl.status, fmtDate(pl.createdOn)])),
      ];
      return { title: 'Movement Summary', headers: ['Kind', 'Reference', 'From', 'To', 'Quantity (MT)', 'Mode', 'Status', 'Date'], rows };
    }
    case 'financial-summary': {
      const rat = await loadRationalisation({ districtId: d });
      return { title: 'Financial Summary', headers: ['Godown', 'District', 'Compartments', 'Rent / year (₹)', 'Release', 'To move (MT)', 'Move cost (₹)', 'Saving / year (₹)'], rows: rat.godowns.filter((g) => g.godown.ownership === 'Hired').map((g) => [g.godown.name, g.godown.districtName, g.compartments, r(g.godown.rent.annualRent), g.releaseCount, r(g.moveMt), r(g.moveCost), r(g.savingPerYear)]) };
    }
    case 'seasonal-capacity': {
      const s = await loadSeasonalModel({ districtId: d });
      return { title: 'Seasonal Capacity', headers: ['District', 'Peak month', 'Peak stock (MT)', 'Lean stock (MT)', 'Capacity needed (MT)', 'Capacity today (MT)', 'Difference (MT)', 'Verdict'], rows: s.districts.map((x) => [x.name, x.peakMonth, r(x.peakStockMt), r(x.leanStockMt), r(x.capacityNeededMt), r(x.capacityTodayMt), r(x.differenceMt), x.verdict]) };
    }
    case 'assessment-status': {
      const a = await loadAssessmentOverview(opts.cycleId, d);
      return { title: 'Assessment Status', headers: ['Godown', 'District', 'Owner', 'DM', 'IO-1', 'IO-2', 'Governing', 'Score %', 'Band', 'Status'], rows: a.rows.map((x) => [x.godown.name, x.godown.districtName, ...(['OWNER', 'DM', 'IO1', 'IO2'] as const).map((s) => String(x.stageScores[s] ?? '–')), x.governing ? STAGE_LABEL[x.governing].short : '–', x.scorePct?.toFixed(1) ?? '–', x.band ?? '–', x.status]) };
    }
  }
}


export function downloadReportCsv(table: ReportTable, filename: string) {
  downloadText(filename, toCsv(table.headers, table.rows, dataBanner ? `${dataBanner} · ${table.title}` : table.title));
}

export function openReportPrintView(table: ReportTable, meta: { scope: string; period: string }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const esc = (s: unknown) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
  w.document.write(`<!doctype html><html><head><title>${esc(table.title)}</title><style>
    body{font-family:"Segoe UI",sans-serif;color:#1e293b;margin:32px}h1{font-size:20px;margin:0 0 4px}p{color:#64748b;margin:0 0 16px;font-size:13px}
    .demo{display:inline-block;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:6px;padding:4px 10px;font-weight:700;font-size:12px;margin-bottom:12px}
    table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}th{background:#f1f5f9}
    @media print{button{display:none}}</style></head><body>
    ${dataBanner ? `<div class="demo">${dataBanner}</div>` : ''}<h1>${esc(table.title)}</h1><p>Scope: ${esc(meta.scope)} · Period: ${esc(meta.period)} · Generated ${esc(new Date().toLocaleString('en-GB'))}</p>
    <button onclick="window.print()">Print / Save as PDF</button>
    <table><thead><tr>${table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </body></html>`);
  w.document.close();
  return true;
}

export function newReportRecord(type: ReportType, scope: string, period: string, format: 'PDF' | 'CSV'): ReportRecord {
  return { id: `R${Date.now()}`, reportType: type, scope, period, format, generatedOn: new Date().toISOString(), generatedBy: 'VC & MD', status: 'Completed', prov: 'user-local' };
}

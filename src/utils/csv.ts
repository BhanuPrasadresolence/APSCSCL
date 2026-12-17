// Client-side CSV export. In seed mode every export carries the demo-data banner as its first line.
import { dataBanner } from '@/config/dataBanner';
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][], banner?: string): string {
  const esc = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  return (banner ? esc(banner) + '\n' : '') + lines.join('\n');
}
export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob(['﻿' + text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][], banner = dataBanner) {
  downloadText(filename, toCsv(headers, rows, banner));
}

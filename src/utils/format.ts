// Display formatting only — no business logic. Indian digit grouping (en-IN) throughout.
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const dash = '—';

export const fmtNum = (v: number | null | undefined) => (isNum(v) ? nf0.format(Math.round(v)) : dash);
export const fmtDec = (v: number | null | undefined, digits = 1) => (isNum(v) ? (digits === 2 ? nf2 : nf1).format(v) : dash);
export const fmtMt = (v: number | null | undefined) => (isNum(v) ? `${fmtNum(v)} MT` : dash);
export const fmtSigned = (v: number | null | undefined) => (isNum(v) ? `${v > 0 ? '+' : v < 0 ? '-' : ''}${fmtNum(Math.abs(v))}` : dash);
/** 1 LMT = 1,00,000 MT */
export const toLmt = (mt: number) => mt / 100000;
export const fmtLmt = (mt: number | null | undefined, digits = 2) => (isNum(mt) ? `${toLmt(mt).toFixed(digits)}` : dash);
export const fmtSignedLmt = (mt: number | null | undefined, digits = 2) => (isNum(mt) ? `${mt > 0 ? '+' : mt < 0 ? '-' : ''}${Math.abs(toLmt(mt)).toFixed(digits)}` : dash);
export const fmtPct = (v: number | null | undefined, digits = 0) => (isNum(v) ? `${v.toFixed(digits)}%` : dash);

/** ₹ in Crore / Lakh / plain, the way the reference shows money. */
export function fmtRupees(v: number | null | undefined, style: 'auto' | 'cr' | 'l' | 'full' = 'auto'): string {
  if (!isNum(v)) return dash;
  const abs = Math.abs(v); const sign = v < 0 ? '-' : '';
  if (style === 'full') return `${sign}₹${nf0.format(Math.round(abs))}`;
  if (style === 'cr' || (style === 'auto' && abs >= 1e7)) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (style === 'l' || (style === 'auto' && abs >= 1e5)) return `${sign}₹${(abs / 1e5).toFixed(1)} L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  return `${sign}₹${nf2.format(abs)}`;
}
export const fmtRate = (v: number | null | undefined) => (isNum(v) ? `₹${nf2.format(v)}` : dash);

export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return dash;
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return dash;
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return withTime ? `${date}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : date;
}
export const fmtMonthYear = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

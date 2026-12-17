// Small reusable building blocks used by every page.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AsyncState } from '@/hooks/useAsync';
import { useReference } from '@/context/ReferenceContext';

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Kpi({ label, value, unit, sub, tone = 'blue', icon, onClick, title }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; tone?: string; icon?: ReactNode; onClick?: () => void; title?: string }) {
  const body = (
    <>
      <span className={`kpi-icon tone-${tone}`} aria-hidden="true">{icon ?? '▦'}</span>
      <div>
        <small>{label}</small>
        <b>{value}{unit && <i>{unit}</i>}</b>
        {sub && <em>{sub}</em>}
      </div>
    </>
  );
  return onClick ? <button type="button" className="kpi" onClick={onClick} title={title}>{body}</button> : <div className="kpi" title={title}>{body}</div>;
}

export function Panel({ title, subtitle, actions, children, className = '', id }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`panel ${className}`} id={id}>
      {(title || actions) && (
        <div className="panel-head">
          <div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>
          {actions && <div className="filters">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1><p>{subtitle}</p></div>
      <div className="filters">{children}</div>
    </div>
  );
}

export const Chip = ({ value, label }: { value: string; label?: string }) => <span className={`chip ${value}`}>{label ?? value}</span>;

export function Meter({ pct }: { pct: number | null | undefined }) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return <span>—</span>;
  const tone = pct > 100 ? 'bad' : pct > 85 ? 'warn' : '';
  return <span className="meter"><span><i className={tone} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></span><em>{Math.round(pct)}%</em></span>;
}

export const Empty = ({ children = 'No records match the current filters.' }: { children?: ReactNode }) => <div className="state">{children}</div>;

/** Loading / error / ready switch for async data. Errors are shown, never replaced with other data. */
export function Async<T>({ state, children }: { state: AsyncState<T>; children: (data: T) => ReactNode }) {
  if (state.error) {
    return (
      <div className="state error" role="alert">
        <p><b>Could not load this data.</b></p>
        <p>{state.error.message}</p>
        <p style={{ marginTop: 8 }}><button type="button" className="btn" onClick={state.reload}>Retry</button></p>
      </div>
    );
  }
  if (state.data === undefined) return <div className="state"><div className="spinner" />Loading…</div>;
  return <div style={{ display: 'contents', opacity: state.loading ? 0.6 : 1 }}>{children(state.data)}</div>;
}

export function SidePane({ title, badge, onClose, onBack, footer, children, wide }: { title: ReactNode; badge?: ReactNode; onClose: () => void; onBack?: () => void; footer?: ReactNode; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <aside className={`sidepane ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" tabIndex={-1} ref={ref}>
        <header>
          {onBack && <button type="button" className="btn sm" onClick={onBack}>← Back</button>}
          {badge}
          <h2>{title}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>×</button>
        </header>
        <div className="body">{children}</div>
        <footer>{footer}<button type="button" className="btn primary" onClick={onClose}>Close</button></footer>
      </aside>
    </>
  );
}

export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="kv">{rows.map(([k, v], i) => <div key={i} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** "Where do these numbers come from?" — resolves provenance ids against the registry. */
export function ProvenanceNote({ ids }: { ids: string[] }) {
  const ref = useReference();
  const records = [...new Set(ids)].map((id) => ref.provById.get(id) ?? { id, kind: 'LIVE' as const, label: id, source: 'Unregistered source', asOf: '' });
  return (
    <details className="note">
      <summary>Data source: {[...new Set(records.map((r) => r.kind))].join(' · ')}</summary>
      <ul>{records.map((r) => <li key={r.id}><b>{r.kind} · {r.label}</b> — {r.source} {r.asOf && `(as of ${r.asOf})`}</li>)}</ul>
    </details>
  );
}

const ToastContext = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const timer = useRef<number>();
  const show = useCallback((m: string) => { setMsg(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(''), 3500); }, []);
  return <ToastContext.Provider value={show}>{children}{msg && <div className="toast" role="status">{msg}</div>}</ToastContext.Provider>;
}

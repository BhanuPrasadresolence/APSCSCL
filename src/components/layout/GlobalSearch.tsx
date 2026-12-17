// Header search across modules, districts and godowns. Ctrl/⌘ K focuses it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NAV } from '@/config/navigation';
import { useReference } from '@/context/ReferenceContext';
import { useGodownDetails } from '@/hooks/useDomain';

export function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const ref = useReference();
  const godowns = useGodownDetails({}).data;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); setOpen(true); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return [
      ...NAV.filter((n) => n.label.toLowerCase().includes(t)).map((n) => ({ key: n.path, label: n.label, kind: 'Module', to: n.path })),
      ...ref.districts.filter((d) => d.name.toLowerCase().includes(t) || d.mapKey.toLowerCase().includes(t)).map((d) => ({ key: d.id, label: d.name, kind: 'District', to: `/statewide?district=${d.id}` })),
      ...(godowns ?? []).filter((g) => g.name.toLowerCase().includes(t) || g.code.includes(t)).map((g) => ({ key: g.id, label: g.name, kind: `Godown · ${g.districtName}`, to: `/hire?district=${g.districtId}&godown=${g.id}` })),
    ].slice(0, 12);
  }, [q, ref, godowns]);

  const go = (to: string) => { setOpen(false); setQ(''); input.current?.blur(); navigate(to); };

  return (
    <div className="search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
      <input ref={input} type="text" value={q} placeholder="Search districts, godowns, modules…" aria-label="Global search"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHl(0); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
          if (e.key === 'ArrowDown') { e.preventDefault(); setHl((h) => Math.min(h + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHl((h) => Math.max(h - 1, 0)); }
          if (e.key === 'Enter' && results[hl]) go(results[hl].to);
        }} />
      <span className="shortcut">Ctrl K</span>
      {open && q.trim() && (
        <div className="search-results">
          {results.length === 0 && <div className="state">No matches for “{q}”.</div>}
          {results.map((r, i) => <button type="button" key={r.key} className={i === hl ? 'hl' : ''} onClick={() => go(r.to)}><span>{r.label}</span><small>{r.kind}</small></button>)}
        </div>
      )}
    </div>
  );
}

// Andhra Pradesh district map drawn from the map image in the reference prototype
// (traced outlines, not survey boundaries). Fill colours are computed from the current data.
import { useState } from 'react';
import shapes from '@/data/masters/apDistrictShapes.json';
import { useReference } from '@/context/ReferenceContext';

const parsed = (shapes as { name: string; d: string; cx: number; cy: number }[]).map((s) => {
  const nums = (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  return { ...s, xs: nums.filter((_, i) => i % 2 === 0), ys: nums.filter((_, i) => i % 2 === 1) };
});
const bounds = (() => {
  const xs = parsed.flatMap((p) => p.xs); const ys = parsed.flatMap((p) => p.ys);
  return { x: Math.min(...xs) - 20, y: Math.min(...ys) - 20, w: Math.max(...xs) - Math.min(...xs) + 40, h: Math.max(...ys) - Math.min(...ys) + 40 };
})();
const SHORT: Record<string, string> = { 'Dr. B.R. Ambedkar Konaseema': 'Konaseema', 'Alluri Sitarama Raju': 'Alluri SR', 'Parvathipuram Manyam': 'Manyam' };

export function DistrictMap({ fill, selectedId, onSelect, tooltip, legend }: {
  fill: (districtId: string) => string; selectedId?: string; onSelect: (districtId: string) => void; tooltip: (districtId: string) => string; legend: { color: string; label: string }[];
}) {
  const ref = useReference();
  const [zoom, setZoom] = useState(1);
  const byKey = new Map(ref.districts.map((d) => [d.mapKey, d]));
  const w = bounds.w / zoom; const h = bounds.h / zoom;
  return (
    <div>
      <div className="map-wrap">
        <svg viewBox={`${bounds.x + (bounds.w - w) / 2} ${bounds.y + (bounds.h - h) / 2} ${w} ${h}`} role="group" aria-label="Andhra Pradesh district map">
          {parsed.map((s) => {
            const d = byKey.get(s.name);
            if (!d) return null;
            return (
              <path key={s.name} d={s.d} fill={fill(d.id)} className={selectedId ? (selectedId === d.id ? 'sel' : 'dim') : ''} role="button" tabIndex={0} aria-label={tooltip(d.id)}
                onClick={() => onSelect(d.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(d.id); } }}>
                <title>{tooltip(d.id)}</title>
              </path>
            );
          })}
          {parsed.map((s) => <text key={s.name} x={s.cx} y={s.cy}>{SHORT[s.name] ?? s.name}</text>)}
        </svg>
        <div className="map-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.35))}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, z - 0.35))}>−</button>
        </div>
      </div>
      <div className="legend">{legend.map((l) => <span key={l.label}><i style={{ background: l.color }} />{l.label}</span>)}</div>
    </div>
  );
}
export const STATUS_FILL = { Surplus: '#2ecc71', Adequate: '#f5c531', Deficit: '#f4574d' } as const;

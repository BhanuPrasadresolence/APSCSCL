// One-off tool: traces district outlines from the map image embedded in the reference HTML and writes
// src/data/masters/apDistrictShapes.json. Usage: node scripts/trace-map.cjs <map.png> <hit-polygons.json>
const fs = require('fs');
const zlib = require('zlib');

function readPng(file) {
  const b = fs.readFileSync(file);
  let o = 8; let w = 0; let h = 0; let type = 0; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o); const name = b.toString('ascii', o + 4, o + 8); const d = b.subarray(o + 8, o + 8 + len);
    if (name === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8) throw new Error('only 8-bit PNG'); }
    if (name === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!bpp) throw new Error(`unsupported PNG colour type ${type}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp; const px = Buffer.alloc(h * stride);
  const paeth = (a, c, d) => { const p = a + c - d; const pa = Math.abs(p - a); const pb = Math.abs(p - c); const pc = Math.abs(p - d); return pa <= pb && pa <= pc ? a : pb <= pc ? c : d; };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const u = y ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      px[y * stride + x] = (v + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? paeth(a, u, c) : 0)) & 255;
    }
  }
  return { w, h, bpp, px };
}

const [png, hits] = process.argv.slice(2);
const { w, h, bpp, px } = readPng(png);
// "coloured" = a saturated fill pixel (not the white background, not the black border / lettering)
const fill = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) {
  const r = px[i * bpp], g = px[i * bpp + 1], b = px[i * bpp + 2];
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  fill[i] = max > 150 && max - min > 90 ? 1 : 0;
}
const label = new Int32Array(w * h);
const regions = [];
for (let i = 0; i < w * h; i++) {
  if (!fill[i] || label[i]) continue;
  const id = regions.length + 1; const stack = [i]; label[i] = id; let n = 0, sx = 0, sy = 0;
  while (stack.length) {
    const p = stack.pop(); const x = p % w, y = (p / w) | 0; n++; sx += x; sy += y;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && fill[q] && !label[q]) { label[q] = id; stack.push(q); }
  }
  regions.push({ id, start: i, n, cx: sx / n, cy: sy / n });
}

// The image draws Vizianagaram and Visakhapatnam as one shape: split it by nearest label position.
const forced = new Map();
const seed = { Vizianagaram: [1190, 232], Visakhapatnam: [1132, 280] };
const shared = label[seed.Vizianagaram[1] * w + seed.Vizianagaram[0]];
if (shared && shared === label[seed.Visakhapatnam[1] * w + seed.Visakhapatnam[0]]) {
  const second = { id: regions.length + 1, start: -1, n: 0, cx: 0, cy: 0 };
  const first = regions[shared - 1];
  first.n = 0; first.cx = 0; first.cy = 0; first.start = -1;
  for (let i = 0; i < w * h; i++) {
    if (label[i] !== shared) continue;
    const x = i % w, y = (i / w) | 0;
    const near = Math.hypot(x - seed.Vizianagaram[0], y - seed.Vizianagaram[1]) <= Math.hypot(x - seed.Visakhapatnam[0], y - seed.Visakhapatnam[1]);
    const r = near ? first : second;
    if (!near) label[i] = second.id;
    if (r.start < 0) r.start = i;
    r.n++; r.cx += x; r.cy += y;
  }
  [first, second].forEach((r) => { r.cx /= r.n; r.cy /= r.n; });
  regions.push(second);
  forced.set(first.id, 'Vizianagaram'); forced.set(second.id, 'Visakhapatnam');
}

const polys = JSON.parse(fs.readFileSync(hits, 'utf8')).map((s) => {
  const nums = s.d.match(/-?\d+(\.\d+)?/g).map(Number); const pts = [];
  for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return { name: s.name, pts, cx: pts.reduce((a, p) => a + p[0], 0) / pts.length, cy: pts.reduce((a, p) => a + p[1], 0) / pts.length };
});
const inside = (pts, x, y) => pts.reduce((c, [x1, y1], i) => { const [x2, y2] = pts[(i + pts.length - 1) % pts.length]; return (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !c : c; }, false);

// Moore-neighbour boundary trace of one region, then Douglas-Peucker simplification.
function trace(r) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === r.id;
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const sx = r.start % w, sy = (r.start / w) | 0; let x = sx, y = sy, d = 0; const out = [];
  for (let guard = 0; guard < 100000; guard++) {
    out.push([x, y]);
    let found = false;
    for (let k = 0; k < 8; k++) {
      const nd = (d + 6 + k) % 8; const [dx, dy] = dirs[nd];
      if (at(x + dx, y + dy)) { x += dx; y += dy; d = nd; found = true; break; }
    }
    if (!found || (x === sx && y === sy)) break;
  }
  return out;
}
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1]; let max = 0, idx = 0;
  const len = Math.hypot(bx - ax, by - ay);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const dist = len ? Math.abs((by - ay) * x - (bx - ax) * y + bx * ay - by * ax) / len : Math.hypot(x - ax, y - ay);
    if (dist > max) { max = dist; idx = i; }
  }
  return max > eps ? [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)] : [pts[0], pts[pts.length - 1]];
}

const byName = new Map(polys.map((p) => [p.name, []]));
regions.filter((r) => r.n > 600).forEach((r) => {
  const nearest = [...polys].sort((a, b) => Math.hypot(a.cx - r.cx, a.cy - r.cy) - Math.hypot(b.cx - r.cx, b.cy - r.cy))[0];
  const host = polys.find((p) => inside(p.pts, r.cx, r.cy));
  byName.get(forced.get(r.id) ?? (host ?? nearest).name).push(r);
});
const out = polys.map((p) => {
  const rs = byName.get(p.name).sort((a, b) => b.n - a.n);
  if (!rs.length) { console.warn('no traced region for', p.name, '— keeping the rough outline'); return { name: p.name, d: 'M' + p.pts.map((q) => q.join(',')).join('L') + 'Z', cx: Math.round(p.cx), cy: Math.round(p.cy) }; }
  const d = rs.map((r) => 'M' + simplify(trace(r), 1.6).map((q) => q.join(',')).join('L') + 'Z').join('');
  return { name: p.name, d, cx: Math.round(rs[0].cx), cy: Math.round(rs[0].cy) };
});
fs.writeFileSync(require('path').resolve(__dirname, '../src/data/masters/apDistrictShapes.json'), JSON.stringify(out));
console.log('regions:', regions.filter((r) => r.n > 600).length, 'districts:', out.length, 'multi-part:', out.filter((o) => o.d.split('M').length > 2).map((o) => o.name).join(', '));

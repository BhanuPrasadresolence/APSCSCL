// Deterministic seed-data generator for the APSCSCL Decision Layer demo.
//
//   npm run seed      → rewrites src/data/seed/*.json
//
// EVERYTHING this script produces except the geography names in masters.mjs is SIMULATED.
// Each output file carries a `_meta` block with its provenance, and every record carries a
// `prov` key pointing at one of the provenance ids below, so the UI can always tell the user
// where a figure came from. Numbers are shaped to look plausible for Andhra Pradesh, but they
// are not APSCSCL measurements and must never be presented as such.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DISTRICTS } from './masters.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../src/data/seed');
fs.mkdirSync(OUT, { recursive: true });

// ---------- deterministic PRNG ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20260817);
const between = (a, b) => a + (b - a) * rnd();
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const round = (v, step = 1) => Math.round(v / step) * step;
const pad = (n, w = 3) => String(n).padStart(w, '0');

const GENERATED_AT = '2026-12-17T00:00:00Z';
const AS_OF = '2026-08-31'; // operational cycle the demo is anchored to (Cycle · Aug 2026)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PROVENANCE = {
  'ref-geo': { id: 'ref-geo', kind: 'REFERENCE', label: 'Public AP geography', source: 'Public district / mandal names (26-district layout). Not verified against the APSCSCL master register.', asOf: '2022-04-04' },
  'sim-ops': { id: 'sim-ops', kind: 'SIMULATED', label: 'Simulated operating metric', source: 'Seed generator (scripts/generate-seed.mjs). Demo values only — not APSCSCL measurements.', asOf: AS_OF },
  'sim-master': { id: 'sim-master', kind: 'SIMULATED', label: 'Simulated facility record', source: 'Seed generator. Godown names, codes, capacities and contractors are illustrative.', asOf: AS_OF },
  'sim-history': { id: 'sim-history', kind: 'SIMULATED', label: 'Simulated history', source: 'Seed generator. Back-cast periods derived from the simulated current cycle.', asOf: AS_OF },
  'sim-rates': { id: 'sim-rates', kind: 'SIMULATED', label: 'Simulated rate card', source: 'Seed generator. Freight and H&T rates are illustrative placeholders for the H&T master.', asOf: AS_OF },
  'ref-design': { id: 'ref-design', kind: 'REFERENCE', label: 'Reference design', source: 'Wording / structure carried over from the reference prototype (Supply chain - Updated v68.html).', asOf: '2026-12-01' },
  'user-local': { id: 'user-local', kind: 'USER_INPUT', label: 'Entered in this browser', source: 'Saved in browser localStorage by the demo provider. Not persisted to any server.', asOf: AS_OF },
};

const meta = (description, provenanceIds) => ({
  dataset: description,
  demo: true,
  banner: 'DEMO / SIMULATED DATA',
  generatedAt: GENERATED_AT,
  generator: 'scripts/generate-seed.mjs',
  provenance: provenanceIds,
});
const write = (name, payload) => {
  const txt = JSON.stringify(payload, null, 1); fs.writeFileSync(path.join(OUT, name), txt.length > 150000 ? JSON.stringify(payload) : txt);
  console.log('wrote', name);
};

// ---------- masters ----------
const districts = DISTRICTS.map((d, i) => ({
  id: `D${pad(i + 1, 2)}`, code: d.code, name: d.name, mapKey: d.mapKey, region: d.region,
  headquarters: d.hq, lat: d.lat, lon: d.lon, prov: 'ref-geo',
}));
const mandals = [];
DISTRICTS.forEach((d, i) => d.mandals.forEach((m, j) => mandals.push({
  id: `M${pad(i + 1, 2)}${pad(j + 1, 2)}`, districtId: `D${pad(i + 1, 2)}`, name: m, prov: 'ref-geo',
})));

// ---------- district planning parameters (simulated) ----------
// Reference shape: monthly targets 5k–45k MT, cover 1.3–3.3 months, August utilisation 35–62 %.
const ARRIVAL_SHAPE = [45680, 52206, 42417, 19577, 22840, 26103, 16314, 13851, 9789, 16314, 26103, 35891]; // statewide monthly arrival curve from the reference (relative weights only)
const ARRIVAL_SUM = ARRIVAL_SHAPE.reduce((a, b) => a + b, 0);
const CONSUMPTION_SHAPE = [1, 0.92, 1, 0.97, 1, 0.97, 1, 1, 0.97, 1.01, 0.97, 1.02];

const plan = districts.map((d) => {
  const target = round(between(6000, 30000), 10); // monthly allocation (MT)
  const cover = between(0.7, 3.9);                 // months of stock held in Aug
  const util = between(0.36, 0.6);                // Aug utilisation
  const nonNfsaShare = round(between(0.18, 0.74), 0.01);
  return { districtId: d.id, target, cover, util, nonNfsaShare };
});

// ---------- seasonal monthly balance per district ----------
const seasonal = [];
plan.forEach((p) => {
  const annualCons = p.target * 12;
  const annualArr = annualCons * between(0.96, 1.06);
  const arrivals = ARRIVAL_SHAPE.map((w) => round((w / ARRIVAL_SUM) * annualArr));
  const consumed = CONSUMPTION_SHAPE.map((w) => round(p.target * w));
  // Opening Jan chosen so that the Aug closing equals the simulated current stock.
  let held = p.target * p.cover;
  const net = arrivals.map((a, i) => a - consumed[i]);
  const cumToAug = net.slice(0, 8).reduce((a, b) => a + b, 0);
  let opening = held - cumToAug;
  // Keep the lean month above 15 % of a month's allocation.
  let closing = []; let o = opening;
  for (let i = 0; i < 12; i++) { o = o + net[i]; closing.push(o); }
  const min = Math.min(opening, ...closing);
  if (min < 0.15 * p.target) { const lift = 0.15 * p.target - min; opening += lift; held += lift; }
  p.held = round(held);
  o = round(opening);
  MONTHS.forEach((m, i) => {
    const open = o; const close = open + arrivals[i] - consumed[i];
    seasonal.push({ districtId: p.districtId, month: m, monthIndex: i, year: 2026, openingMt: open, arrivingMt: arrivals[i], consumedMt: consumed[i], interDistrictMt: 0, closingMt: close, prov: 'sim-ops' });
    o = close;
  });
  // Aug closing is the current held figure (fix rounding drift)
  const aug = seasonal.find((r) => r.districtId === p.districtId && r.month === 'Aug');
  p.held = aug.closingMt;
});

// ---------- godowns and compartments ----------
const COMPARTMENT_MT = 2275;
const GODOWN_SIZES = [1, 2, 2, 3, 4, 4, 6, 8]; // compartments per godown (8 × 2,275 = 18,200 MT as in the reference)
const OWNER_TYPES = [
  { type: 'SWC', label: 'SWC-managed', ownership: 'Hired', prefix: 'SWC' },
  { type: 'CWC', label: 'CWC', ownership: 'Hired', prefix: 'CWC' },
  { type: 'CSC', label: 'CSC-owned', ownership: 'Owned', prefix: 'CSC Own' },
  { type: 'PRIVATE', label: 'Private (hired)', ownership: 'Hired', prefix: '' },
  { type: 'AMC', label: 'AMC (market committee)', ownership: 'Hired', prefix: 'AMC' },
  { type: 'FCI', label: 'FCI (hired)', ownership: 'Hired', prefix: 'FCI' },
];
const TYPE_WEIGHTS = [0.3, 0.14, 0.12, 0.28, 0.08, 0.08];
const pickType = () => { let r = rnd(); for (let i = 0; i < TYPE_WEIGHTS.length; i++) { r -= TYPE_WEIGHTS[i]; if (r <= 0) return OWNER_TYPES[i]; } return OWNER_TYPES[0]; };
const PRIVATE_NAMES = ['Sri Lakshmi Warehouse', 'Venkateswara Storage', 'Sai Krishna Godowns', 'Annapurna Warehousing', 'Rural Farmers Warehouse', 'Balaji Agro Storage', 'Durga Logistics Park', 'Srinivasa Warehouse', 'Godavari Agri Store'];
const CONTRACTORS = ['Sri Venkata Sai H&T Contractors', 'Lakshmi Narasimha Handling Agency', 'Coastal Handling & Transport Co.', 'Rayalaseema Cargo Movers', 'Godavari H&T Services', 'Krishna Valley Transport', 'Uttarandhra Handling Co.', 'Penna Logistics'];
const CONDITIONS = ['Good', 'Good', 'Fair', 'Fair', 'Needs Repair'];

const godowns = []; const compartments = []; const stock = []; const htRates = []; const rents = []; const conditions = []; const sidings = [];
let gSeq = 0;
plan.forEach((p) => {
  const capacityTarget = p.held / p.util;
  const dMandals = mandals.filter((m) => m.districtId === p.districtId);
  const district = districts.find((d) => d.id === p.districtId);
  const list = []; let cap = 0;
  while (cap < capacityTarget) {
    const comps = pick(GODOWN_SIZES); const t = pickType(); const mandal = pick(dMandals);
    gSeq++;
    const id = `G${pad(gSeq, 4)}`;
    const base = t.type === 'PRIVATE' ? `${pick(PRIVATE_NAMES)}, ${mandal.name}` : `${t.prefix} ${mandal.name}${rnd() < 0.3 ? ' (IG)' : ''}`;
    const g = {
      id, code: String(713000000 + int(100000, 999999)), name: base, districtId: p.districtId, mandalId: mandal.id,
      type: t.type, typeLabel: t.label, ownership: t.ownership, compartments: comps,
      capacityMt: comps * COMPARTMENT_MT, usableMt: round(comps * COMPARTMENT_MT * 0.91),
      status: rnd() < 0.09 ? 'Under maintenance' : 'Operational',
      annualThroughputMt: round(comps * COMPARTMENT_MT * between(1.1, 3.2)),
      daysToStockPaddy: int(30, 60), prov: 'sim-master',
    };
    list.push(g); cap += g.capacityMt;
  }
  // Distribute the district's held stock across godowns, proportional to capacity with noise.
  const weights = list.map((g) => g.capacityMt * between(0.4, 1.6) * (g.status === 'Operational' ? 1 : 0.4));
  const wsum = weights.reduce((a, b) => a + b, 0);
  let remaining = p.held;
  list.forEach((g, gi) => {
    let h = gi === list.length - 1 ? remaining : Math.min(g.usableMt, round((weights[gi] / wsum) * p.held));
    h = Math.max(0, Math.min(h, g.usableMt)); remaining -= h;
    g._held = h;
  });
  // Any rounding remainder goes to the godown with the most headroom.
  if (remaining > 0) { const g = list.sort((a, b) => (b.usableMt - b._held) - (a.usableMt - a._held))[0]; g._held += Math.min(remaining, g.usableMt - g._held); }
  list.forEach((g) => {
    const hired = g.ownership === 'Hired';
    const rentPerMtMonth = hired ? round(between(28, 48), 0.01) : 0;
    const contractor = pick(CONTRACTORS);
    const loadOut = pick([225, 270]); const stackIn = 315;
    // compartments: scattered partial fills so consolidation has something to do
    let left = g._held; const labels = 'ABCDEFGH';
    const fills = Array.from({ length: g.compartments }, () => rnd());
    const fsum = fills.reduce((a, b) => a + b, 0) || 1;
    for (let c = 0; c < g.compartments; c++) {
      const empty = rnd() < 0.06;
      let held = empty ? 0 : Math.min(COMPARTMENT_MT, round((fills[c] / fsum) * g._held));
      if (c === g.compartments - 1) held = Math.min(COMPARTMENT_MT, Math.max(0, left));
      held = Math.min(held, left); left -= held;
      const renewMonth = int(0, 11); const renewDay = int(1, 28);
      const renewal = new Date(Date.UTC(2026, 8 + renewMonth, renewDay)); // Sep 2026 … Aug 2027
      compartments.push({
        id: `${g.id}-${labels[c]}`, godownId: g.id, label: labels[c], capacityMt: COMPARTMENT_MT, heldMt: held,
        tenure: hired ? 'Hired' : 'Owned', rentPerYear: hired ? round(rentPerMtMonth * COMPARTMENT_MT * 12) : 0,
        leaseRenewalDate: hired ? renewal.toISOString().slice(0, 10) : null, noticeDays: hired ? 30 : null, prov: 'sim-ops',
      });
    }
    if (left > 0) { // put any leftover into compartments with room
      compartments.filter((c) => c.godownId === g.id).forEach((c) => { const add = Math.min(left, c.capacityMt - c.heldMt); c.heldMt += add; left -= add; });
    }
    const heldTotal = compartments.filter((c) => c.godownId === g.id).reduce((a, c) => a + c.heldMt, 0);
    stock.push({ godownId: g.id, commodity: 'Rice (CMR)', heldMt: heldTotal, asOf: AS_OF, prov: 'sim-ops' });
    rents.push({ godownId: g.id, basis: hired ? 'Per MT of compartment capacity, per month' : 'Owned — no rent', rentPerMtMonth, annualRent: hired ? round(rentPerMtMonth * g.capacityMt * 12) : 0, prov: 'sim-ops' });
    htRates.push({ godownId: g.id, contractor, loadOutPerMt: loadOut, stackInPerMt: stackIn, receiveCmrPerMt: 315, wagonInPerMt: pick([225, 270]), wagonOutPerMt: 315, rateSource: rnd() < 0.7 ? 'H&T master (simulated)' : 'District median (simulated)', prov: 'sim-rates' });
    conditions.push({ godownId: g.id, condition: pick(CONDITIONS), lastInspected: `2026-0${int(5, 8)}-${pad(int(1, 28), 2)}`, roof: pick(['Sound', 'Sound', 'Minor leaks']), flooring: pick(['Sound', 'Cracks', 'Sound']), fumigationDue: rnd() < 0.2, prov: 'sim-ops' });
    sidings.push({ godownId: g.id, hasSiding: rnd() < 0.18, nearestRailheadKm: round(between(2, 48), 0.1), railheadName: `${district.headquarters} goods shed`, prov: 'sim-ops' });
    delete g._held;
    godowns.push(g);
  });
});

// ---------- district operating metrics ----------
const districtMetrics = plan.map((p) => ({
  districtId: p.districtId, monthlyAllocationMt: p.target, nonNfsaShare: p.nonNfsaShare,
  mills: { total: int(3, 12), operational: 0 }, mlsPoints: int(8, 22), fps: int(2600, 6400), fpsUnderWatch: int(0, 3),
  inTransitMt: round(p.target * between(0.04, 0.12)), trucksInTransit: int(3, 14), trucksDelayed: int(0, 3),
  compliance: { compliantPct: 0, minorPct: 0, nonCompliantPct: 0, incidents: int(0, 3), anomalies: int(0, 2) },
  prov: 'sim-ops',
}));
districtMetrics.forEach((m) => {
  m.mills.operational = m.mills.total - int(0, Math.min(2, m.mills.total - 1));
  const c = round(between(76, 94)); const n = round(between(1, 8)); m.compliance = { ...m.compliance, compliantPct: c, nonCompliantPct: n, minorPct: 100 - c - n };
});

// ---------- periods and historical district snapshots ----------
const periods = [
  { id: '2026-27-KH', fy: '2026-27', season: 'Kharif', label: 'FY 2026-27 · Kharif', asOf: AS_OF, current: true },
  { id: '2025-26-RB', fy: '2025-26', season: 'Rabi', label: 'FY 2025-26 · Rabi', asOf: '2026-03-31', current: false },
  { id: '2025-26-KH', fy: '2025-26', season: 'Kharif', label: 'FY 2025-26 · Kharif', asOf: '2025-08-31', current: false },
  { id: '2024-25-RB', fy: '2024-25', season: 'Rabi', label: 'FY 2024-25 · Rabi', asOf: '2025-03-31', current: false },
  { id: '2024-25-KH', fy: '2024-25', season: 'Kharif', label: 'FY 2024-25 · Kharif', asOf: '2024-08-31', current: false },
];
const heldByDistrict = Object.fromEntries(districts.map((d) => [d.id, stock.filter((s) => godowns.find((g) => g.id === s.godownId).districtId === d.id).reduce((a, s) => a + s.heldMt, 0)]));
const snapshots = [];
periods.forEach((per, pi) => {
  plan.forEach((p) => {
    if (per.current) {
      snapshots.push({ periodId: per.id, districtId: p.districtId, stockMt: heldByDistrict[p.districtId], monthlyAllocationMt: p.target, millsOutputMt: round(p.target * between(1.6, 2.4)), acknowledgedMt: 0, prov: 'sim-ops' });
    } else {
      const f = per.season === 'Rabi' ? between(1.15, 1.45) : between(0.82, 1.08);
      const drift = 1 - 0.04 * pi * between(0.5, 1.5);
      snapshots.push({ periodId: per.id, districtId: p.districtId, stockMt: round(heldByDistrict[p.districtId] * f * drift), monthlyAllocationMt: round(p.target * between(0.95, 1.03) * (1 - 0.02 * pi), 10), millsOutputMt: round(p.target * between(1.4, 2.4) * drift), acknowledgedMt: 0, prov: 'sim-history' });
    }
  });
});
snapshots.forEach((s) => { s.acknowledgedMt = round(s.millsOutputMt * between(0.9, 0.99)); });

// ---------- rate card ----------
const rates = {
  workingFillLimit: 0.85,
  compartmentSizeMt: COMPARTMENT_MT,
  hiredCeilingMt: 1250000,
  utilisationNormPct: 80,
  roadFreightBasePerMt: 55,
  roadFreightPerMtKm: 2.6,
  railFreightBasePerMt: 180,
  railFreightPerMtKm: 0.95,
  rakeMinimumMt: 910,
  roadLegToRailheadPerMtKm: 11.9,
  roadDistanceFactor: 1.25,
  prov: 'sim-rates',
};

// ---------- assessment questionnaire (structure follows the reference; scores illustrative) ----------
const Q = (id, category, tag, text, options, threshold = false) => ({ id, category, tag, text, options: options.map(([label, score]) => ({ label, score })), maxScore: Math.max(...options.map((o) => o[1])), threshold, prov: 'ref-design' });
const questionnaire = [
  Q('Q01', 'Statutory Compliances', 'Grain Testing Lab', 'Which of the following equipment have valid stamping/ verification/ calibration certificate?', [['Moisture Meter', 4], ['Weighing Balances/Fraction Weight', 4], ['Both', 8], ['None of the above', 0]], true),
  Q('Q02', 'Statutory Compliances', 'Weighbridge', 'Does the weighbridge have valid stamping/ verification/ calibration certificate?', [['No MTP', 0], ['Yes', 10], ['Not Applicable (only for RWC WH)', 10]], true),
  Q('Q03', 'Statutory Compliances', 'Platform Scales', 'Total no. of platform scales with valid stamping/ verification/ calibration certificate as per the capacity of the warehouse', [['0% - 20%', 0], ['20% - 40%', 1.25], ['40% - 60%', 2.5], ['60% - 80%', 3.75], ['80% - 100%', 5]]),
  Q('Q04', 'Statutory Compliances', 'Licences', 'Is the warehouse registered with WDRA / holding a valid trade licence?', [['Neither', 0], ['One of the two', 4], ['Both', 8]], true),
  Q('Q05', 'Statutory Compliances', 'Fire NOC', 'Is a valid Fire NOC available for the premises?', [['No', 0], ['Applied', 3], ['Yes', 8]], true),
  Q('Q06', 'Statutory Compliances', 'Insurance', 'Is the stock and structure insured for the current year?', [['No', 0], ['Stock only', 4], ['Stock and structure', 8]]),
  Q('Q07', 'Safety Standards', 'Fire Safety', 'How many fire extinguishers are functional against the norm for the capacity?', [['Below 50%', 0], ['50% - 80%', 4], ['Above 80%', 8]], true),
  Q('Q08', 'Safety Standards', 'Security', 'Which of the following equipment are available with the security personnel to immediately communicate & deal with any unlawful entry, burglary, theft etc.', [['None', 0], ['Mobile phone only', 3], ['Phone and alarm', 6], ['Phone, alarm and CCTV', 10]]),
  Q('Q09', 'Safety Standards', 'Infrastructure', 'Which of the following are visible on the road inside the warehouse?', [['Potholes and water logging', 0], ['Minor potholes', 4], ['Neither', 8]]),
  Q('Q10', 'Safety Standards', 'Infrastructure', 'Which of the following is visible on the floor?', [['Cracks and dampness', 0], ['Minor cracks', 4], ['Neither', 8]]),
  Q('Q11', 'Safety Standards', 'Infrastructure', 'What type of lighting facility available in the shed/compartments?', [['None', 0], ['Tube lights', 4], ['Flame-proof fittings', 8]]),
  Q('Q12', 'Safety Standards', 'CCTV', 'Is CCTV coverage functional at gates and compartments?', [['No', 0], ['Gates only', 4], ['Gates and compartments', 8]]),
  Q('Q13', 'Safety Standards', 'Roof', 'Is the roof free of leakages?', [['Leaks in many places', 0], ['Minor leaks', 4], ['No leaks', 10]], true),
  Q('Q14', 'Operational Parameters', 'Operations', 'Are the grains stored in the depot tested periodically by technical assistant?', [['No', 0], ['Occasionally', 4], ['Yes, as scheduled', 8]]),
  Q('Q15', 'Operational Parameters', 'Systems', 'Is DOS/WMS functional?', [['No', 0], ['Partly', 4], ['Yes', 8]]),
  Q('Q16', 'Operational Parameters', 'Manpower', 'Total no. of technical assistant/QC inspector available as per the requirement of capacity of the warehouse', [['Below 50%', 0], ['50% - 80%', 3], ['Above 80%', 6]]),
  Q('Q17', 'Operational Parameters', 'Equipment', 'Is there functional conveyor belt available in the warehouse?', [['No', 0], ['Yes', 6]]),
  Q('Q18', 'Operational Parameters', 'Operations', 'Is quality check done before dispatching of grains?', [['No', 0], ['Sometimes', 4], ['Always', 8]]),
  Q('Q19', 'Operational Parameters', 'Hygiene', 'Is prophylactic / curative treatment recorded in the register?', [['No', 0], ['Partly', 4], ['Yes', 8]]),
  Q('Q20', 'Environmental Friendly Measures', 'Energy', 'Are solar panels or other renewable sources in use?', [['No', 0], ['Planned', 2], ['Yes', 6]]),
  Q('Q21', 'Environmental Friendly Measures', 'Water', 'Is rain-water harvesting available?', [['No', 0], ['Yes', 5]]),
  Q('Q22', 'Environmental Friendly Measures', 'Waste', 'Is sweepage and waste disposed through an approved process?', [['No', 0], ['Partly', 3], ['Yes', 6]]),
  Q('Q23', 'Environmental Friendly Measures', 'Green cover', 'Is there green cover / plantation along the boundary?', [['No', 0], ['Some', 2], ['Yes', 4]]),
];
const MAX_SCORE = questionnaire.reduce((a, q) => a + q.maxScore, 0);

// ---------- assessments for three cycles ----------
const STAGES = ['OWNER', 'DM', 'IO1', 'IO2'];
const cycles = [{ id: '2026-08', label: 'Aug 2026' }, { id: '2026-07', label: 'Jul 2026' }, { id: '2026-06', label: 'Jun 2026' }];
const answerFor = (q, quality) => {
  // quality in 0..1 → pick an option index skewed towards higher scores
  const sorted = q.options.map((o, i) => ({ i, s: o.score })).sort((a, b) => a.s - b.s);
  const k = Math.min(sorted.length - 1, Math.max(0, Math.floor((quality + between(-0.35, 0.35)) * sorted.length)));
  return sorted[k].i;
};
const assessments = [];
cycles.forEach((cy, ci) => {
  const progress = [ [0.45, 0.62, 0.55, 0.4], [0.9, 0.8, 0.7, 0.6], [1, 1, 1, 0.95] ][ci];
  godowns.forEach((g) => {
    const quality = between(0.35, 1);
    const stages = {}; let prev = true;
    STAGES.forEach((s, si) => {
      const done = prev && rnd() < progress[si];
      if (done) {
        const bias = s === 'OWNER' ? 0.12 : 0; // owners tend to rate themselves higher
        stages[s] = { submitted: true, submittedOn: `${cy.id}-${pad(3 + si * 6 + int(0, 4), 2)}`, answers: questionnaire.map((q) => answerFor(q, Math.min(1, quality + bias))), by: s === 'OWNER' ? 'Godown in-charge' : s === 'DM' ? 'District Manager' : s === 'IO1' ? 'Inspection Officer 1' : 'Inspection Officer 2' };
      }
      prev = done;
    });
    assessments.push({ cycleId: cy.id, godownId: g.id, stages, prov: 'sim-ops' });
  });
});

// ---------- intra-district movement chain (simulated) ----------
const rsk = []; const rskMandal = []; const cmr = []; const bufferMls = []; const mlsFps = [];
districts.forEach((d, i) => {
  const p = plan[i];
  const total = int(250, 820); const procured = int(Math.round(total * 0.05), Math.round(total * 0.5));
  const targetMt = round(p.target * between(5, 9)); const procuredMt = round(targetMt * between(0.35, 1.0));
  const row = { districtId: d.id, rsksTotal: total, rsksProcuring: procured, gunniesLakhBags: round(between(0, 4), 0.01), procuredMt, targetMt, farmers: round(procuredMt / between(7, 12)), avgMoisturePct: round(between(15.5, 17.2), 0.1), paidWithin24hPct: round(between(60, 96), 0.1), pendingPaymentCr: round(between(0, 0.4), 0.01), paddyLyingMt: round(procuredMt * between(0.002, 0.04)), ackByMillPct: round(between(96, 100), 0.1), unackChits: int(0, 60), millsServed: procured + int(0, 2), trucksOnGpsPct: round(between(80, 97), 0.1), anomalies: int(1, 120), openIncidents: int(0, 3), criticalIncidents: 0, escalated: 0, prov: 'sim-ops' };
  row.unackMt = row.unackChits * 25; row.criticalIncidents = Math.min(row.openIncidents, int(0, 1)); row.escalated = Math.min(row.openIncidents, int(0, 1));
  rsk.push(row);
  const ms = mandals.filter((m) => m.districtId === d.id); const ws = ms.map(() => between(0.5, 1.5)); const wsum = ws.reduce((a, b) => a + b, 0);
  ms.forEach((m, j) => {
    const share = ws[j] / wsum;
    rskMandal.push({ mandalId: m.id, districtId: d.id, rsksTotal: Math.max(4, round(total * share)), rsksProcuring: Math.max(0, round(procured * share)), procuredMt: round(procuredMt * share), targetMt: round(targetMt * share), paidWithin24hPct: round(Math.min(100, row.paidWithin24hPct + between(-6, 6)), 0.1), paddyLyingMt: round(row.paddyLyingMt * share), avgMoisturePct: round(row.avgMoisturePct + between(-0.4, 0.4), 0.1), unackChits: round(row.unackChits * share), prov: 'sim-ops' });
  });
  const mills = districtMetrics[i].mills.total;
  const cmrDue = round(procuredMt * 0.67); const delivered = round(cmrDue * between(0.55, 0.98));
  cmr.push({ districtId: d.id, mills, cmrDueMt: cmrDue, deliveredMt: delivered, pendingMt: cmrDue - delivered, bgLockedCr: round((cmrDue - delivered) * 0.0004, 0.01), acceptedPct: round(between(92, 99.5), 0.1), rejectedLots: int(0, 9), prov: 'sim-ops' });
  const moved = round(p.target * between(0.6, 1.1)); const vehicles = int(10, 45);
  bufferMls.push({ districtId: d.id, quantityMovedMt: moved, vehiclesTotal: vehicles, vehiclesActive: int(0, Math.round(vehicles * 0.4)), trips: round(moved / 28), inTransit: int(0, 12), openIncidents: int(0, 70), critical: int(0, 9), prov: 'sim-ops' });
  const deliveredFps = round(p.target * between(0.85, 1.02)); const veh = int(14, 55);
  mlsFps.push({ districtId: d.id, quantityDeliveredMt: deliveredFps, vehiclesTotal: veh, vehiclesActive: int(0, 3), trips: round(deliveredFps / 7.5), inTransit: int(0, 4), fpsServed: districtMetrics[i].fps - int(0, 30), openIncidents: int(0, 4), critical: 0, prov: 'sim-ops' });
});

// ---------- inter-district approvals and a sample plan ----------
const dByName = (n) => districts.find((d) => d.name === n).id;
const approvals = [
  { id: 'TR-2026-0141', fromDistrictId: dByName('East Godavari'), toDistrictId: dByName('Srikakulam'), quantityMt: 3200, requestedBy: 'East Godavari', requestedOn: '2026-08-21', status: 'REVIEW', prov: 'sim-ops' },
  { id: 'TR-2026-0142', fromDistrictId: dByName('Srikakulam'), toDistrictId: dByName('Vizianagaram'), quantityMt: 5400, requestedBy: 'Head Office', requestedOn: '2026-08-22', status: 'WAITING_SENDER', prov: 'sim-ops' },
  { id: 'TR-2026-0143', fromDistrictId: dByName('Kakinada'), toDistrictId: dByName('Srikakulam'), quantityMt: 4100, requestedBy: 'Head Office', requestedOn: '2026-08-24', status: 'WAITING_SENDER', prov: 'sim-ops' },
  { id: 'TR-2026-0144', fromDistrictId: dByName('Guntur'), toDistrictId: dByName('Prakasam'), quantityMt: 2600, requestedBy: 'Prakasam', requestedOn: '2026-08-25', status: 'REVIEW', prov: 'sim-ops' },
  { id: 'TR-2026-0139', fromDistrictId: dByName('West Godavari'), toDistrictId: dByName('Krishna'), quantityMt: 1800, requestedBy: 'Head Office', requestedOn: '2026-08-12', status: 'APPROVED', prov: 'sim-ops' },
];

// ---------- notifications / recommendations / report history ----------
const notifications = [
  { id: 'N01', at: '2026-08-31T09:10:00', title: 'Transfer request awaiting review', body: 'East Godavari → Srikakulam · 3,200 MT', module: 'inter-district', unread: true },
  { id: 'N02', at: '2026-08-31T08:40:00', title: 'Threshold breach recorded', body: 'A godown failed a threshold question at DM stage', module: 'assessment', unread: true },
  { id: 'N03', at: '2026-08-30T17:05:00', title: 'Lease renewal notice due', body: 'Compartments with renewal in Sep 2026 need notice this week', module: 'rationalisation', unread: true },
  { id: 'N04', at: '2026-08-30T12:30:00', title: 'Seasonal peak approaching', body: 'Peak month for most districts is Mar — review under-capacity districts', module: 'seasonal', unread: true },
  { id: 'N05', at: '2026-08-29T16:00:00', title: 'Report generated', body: 'Statewide Position · PDF', module: 'reports', unread: false },
].map((n) => ({ ...n, prov: 'sim-ops' }));
const reportHistory = [
  { id: 'R01', reportType: 'statewide-position', scope: 'Statewide', period: 'FY 2026-27 · Kharif', format: 'PDF', generatedOn: '2026-08-30T11:42:00', generatedBy: 'VC & MD', status: 'Completed', prov: 'sim-ops' },
  { id: 'R02', reportType: 'storage-utilisation', scope: 'Prakasam', period: 'FY 2026-27 · Kharif', format: 'CSV', generatedOn: '2026-08-30T10:18:00', generatedBy: 'VC & MD', status: 'Completed', prov: 'sim-ops' },
  { id: 'R03', reportType: 'movement-summary', scope: 'Statewide', period: 'Aug 2026', format: 'CSV', generatedOn: '2026-08-29T16:35:00', generatedBy: 'Operations Team', status: 'Completed', prov: 'sim-ops' },
];

// ---------- write ----------
write('provenance.json', { _meta: meta('Provenance registry', Object.keys(PROVENANCE)), records: Object.values(PROVENANCE) });
write('districts.json', { _meta: meta('District master (public geography)', ['ref-geo']), records: districts });
write('mandals.json', { _meta: meta('Mandal master (public geography)', ['ref-geo']), records: mandals });
write('periods.json', { _meta: meta('Reporting periods', ['sim-ops']), records: periods, cycles });
write('godowns.json', { _meta: meta('Buffer godown register', ['sim-master']), records: godowns });
write('compartments.json', { _meta: meta('Compartment register with tenure, rent and renewal', ['sim-ops']), records: compartments });
write('stock-positions.json', { _meta: meta('Stock held per godown, current cycle', ['sim-ops']), records: stock });
write('rents.json', { _meta: meta('Rent per godown', ['sim-ops']), records: rents });
write('ht-rates.json', { _meta: meta('Handling & transport rates per godown', ['sim-rates']), records: htRates });
write('godown-conditions.json', { _meta: meta('Godown physical condition', ['sim-ops']), records: conditions });
write('railway-sidings.json', { _meta: meta('Railway siding / rail-head distance', ['sim-ops']), records: sidings });
write('district-metrics.json', { _meta: meta('District operating metrics (allocation, mills, FPS, compliance)', ['sim-ops']), records: districtMetrics });
write('district-snapshots.json', { _meta: meta('District stock / allocation by reporting period', ['sim-ops', 'sim-history']), records: snapshots });
write('seasonal-balance.json', { _meta: meta('Monthly stock balance per district (procurement, consumption, closing)', ['sim-ops']), records: seasonal });
write('rate-card.json', { _meta: meta('Planning constants and freight rate card', ['sim-rates']), record: rates });
write('questionnaire.json', { _meta: meta('Godown assessment questionnaire', ['ref-design']), records: questionnaire, maxScore: MAX_SCORE, stages: STAGES });
write('assessments.json', { _meta: meta('Assessment submissions by cycle and stage', ['sim-ops']), records: assessments });
write('intra-district.json', { _meta: meta('Intra-district movement chain (RSK → CMR → Buffer → MLS → FPS)', ['sim-ops']), rsk, rskMandal, cmr, bufferMls, mlsFps });
write('transfers.json', { _meta: meta('Inter-district transfer requests', ['sim-ops']), approvals });
write('notifications.json', { _meta: meta('Notifications', ['sim-ops']), records: notifications });
write('report-history.json', { _meta: meta('Previously generated reports', ['sim-ops']), records: reportHistory });

const totalCap = godowns.reduce((a, g) => a + g.capacityMt, 0);
const totalHeld = stock.reduce((a, s) => a + s.heldMt, 0);
console.log(`\n${districts.length} districts · ${mandals.length} mandals · ${godowns.length} godowns · ${compartments.length} compartments`);
console.log(`capacity ${totalCap.toLocaleString('en-IN')} MT · held ${totalHeld.toLocaleString('en-IN')} MT · util ${(100 * totalHeld / totalCap).toFixed(1)}% · questionnaire max ${MAX_SCORE}`);

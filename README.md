# APSCSCL Decision Layer

Food and Civil supplies Operations

React + TypeScript + Vite application built from the reference prototype
`Supply chain - Updated v68.html` (kept out of this repository).

**It runs on DEMO / SIMULATED DATA.** No figure in the app is an APSCSCL measurement. District and mandal
names are public Andhra Pradesh geography and have not been verified against an APSCSCL master.

## Run it

Needs Node 18 or newer.

```powershell
npm install
npm run dev
```

Open http://localhost:5180.

| Command | What it does |
|---|---|
| `npm run dev` | Development server (port 5180) |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build (port 4180) |
| `npm test` | Calculation and consistency tests |
| `npm run seed` | Regenerate the seed data |

Settings live in `.env` (copy of `.env.example`). `VITE_DATA_SOURCE=seed` is the default.
The build is a static site that needs no server: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Screens

Overview · Statewide Position (table, map, mandal level, district profile) · Seasonal Capacity ·
Storage Rationalisation · Assessment Dashboard · Godown Assessment (four stages, gap analysis, history) ·
Hire or De-hire · Inter-District Movement (movement plans, approvals) · Intra-District Movement ·
AI Intelligence · Reports. Plus global search (Ctrl K), notifications, help panel, AI drawer and godown profiles.

## Layout

```
src/
  components/   layout, common, tables, charts, profiles
  pages/        one file per screen
  hooks/        data hooks, table state, URL filters
  services/
    domain/     all business calculations
    data/       provider interfaces, seed provider, API provider, adapters
    api/        HTTP client
    assistant/  assistant interface and demo implementation
  data/         masters/ (map outlines)
  config/       env, endpoints, business rules, navigation
  types/        domain models
public/data/    seed data (generated JSON, all simulated)
scripts/        seed generator and map tracing tool
```

Data flows one way: **component → hook → domain service → provider interface → seed or API provider**.

## What the demo does not do

- Nothing is sent to a server. Assessment submissions, movement plans, approvals, report history and chat
  history are saved in this browser only (profile menu → reset).
- Photos and GO documents: only the file name is noted; nothing is uploaded.
- "PDF" reports open a print view; use the browser's *Save as PDF*. "Excel" is CSV.
- The AI assistant matches keywords. It is not an AI model and every answer says so.
- There is no sign-in or role control. The "VC & MD" profile is a label.

## Differences from the reference prototype

- **Figures differ.** The prototype mixed typed-in numbers that did not reconcile with each other. Here every
  screen is calculated from one seed dataset.
- **The look is reproduced, not copied pixel for pixel.** Layout, palette and interactions follow the
  reference; the CSS was rewritten as one stylesheet and some icons are simpler.
- **The assessment questionnaire is a 23-question sample** (maximum 172), not the full 120 questions
  (maximum 996). Load the official questionnaire through the same `Questionnaire` shape.
- **Intra-District** shows district and mandal level. The prototype's deeper lot / trip drill-downs for the
  Srikakulam sample are not rebuilt.
- **One cycle (Aug 2026)** of stock exists for Seasonal, Rationalisation, Hire and Inter-District.

See [docs/INTEGRATION.md](docs/INTEGRATION.md) to connect real data and
[docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) for every formula and assumption.

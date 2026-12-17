// Resource paths for the future APSCSCL data API, relative to VITE_API_BASE_URL.
//
// These are deliberately EMPTY. No real endpoint has been supplied yet, and this project does not
// invent one. When the integration team publishes the API contract, fill each path in (or load
// them from your own config), then implement the mapping in src/services/data/adapters/.
// An empty path makes the API provider fail loudly with DataSourceNotConfiguredError — the app
// shows an error state; it never falls back to seed data silently.
export const apiEndpoints = {
  districts: '',
  mandals: '',
  godowns: '',
  godownById: '', // e.g. a template containing ":id"
  compartments: '',
  stockPositions: '',
  rents: '',
  htRates: '',
  godownConditions: '',
  railSidings: '',
  districtMetrics: '',
  districtSnapshots: '',
  periods: '',
  seasonalBalance: '',
  rateCard: '',
  questionnaire: '',
  assessments: '',
  saveAssessmentStage: '',
  transfers: '',
  updateTransfer: '',
  movementPlans: '',
  saveMovementPlan: '',
  intraDistrict: '',
  notifications: '',
  reportHistory: '',
  provenance: '',
} as const;

export type EndpointKey = keyof typeof apiEndpoints;

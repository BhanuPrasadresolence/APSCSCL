// API data provider — FUTURE implementation of the same interfaces as the seed provider.
// Every method goes through apiRequest(), which throws DataSourceNotConfiguredError until the
// endpoint paths in src/config/apiEndpoints.ts and VITE_API_BASE_URL are filled in.
// Nothing here falls back to seed data. See docs/INTEGRATION.md for the step-by-step guide.
import type { DataProviders } from '../providers/interfaces';
import { apiRequest } from '@/services/api/httpClient';
import { stampLive } from '../adapters';

const list = async (p: Promise<unknown>): Promise<any> => stampLive((await p) as object[]);

export function createApiProvider(): DataProviders {
  return {
    kind: 'api',
    master: {
      getDistricts: () => list(apiRequest('districts')),
      getMandals: (f) => list(apiRequest('mandals', { query: { districtId: f?.districtId } })),
      getPeriods: () => apiRequest('periods'),
      getProvenance: () => apiRequest('provenance'),
    },
    godowns: {
      getGodowns: (f) => list(apiRequest('godowns', { query: { districtId: f?.districtId, mandalId: f?.mandalId, search: f?.search, ownership: f?.ownership, type: f?.type } })),
      getGodownById: (id) => apiRequest('godownById', { params: { id } }),
      getConditions: (f) => list(apiRequest('godownConditions', { query: { ...f } })),
      getRailSidings: (f) => list(apiRequest('railSidings', { query: { ...f } })),
    },
    storage: {
      getCompartments: (f) => list(apiRequest('compartments', { query: { districtId: f?.districtId, mandalId: f?.mandalId, godownId: f?.godownId } })),
      getRents: (f) => list(apiRequest('rents', { query: { ...f } })),
      getHtRates: (f) => list(apiRequest('htRates', { query: { ...f } })),
      getRateCard: () => apiRequest('rateCard'),
    },
    stock: {
      getStockPositions: (f) => list(apiRequest('stockPositions', { query: { ...f } })),
      getDistrictSnapshots: (periodId) => list(apiRequest('districtSnapshots', { query: { periodId } })),
      getDistrictMetrics: () => list(apiRequest('districtMetrics')),
    },
    seasonal: { getSeasonalBalance: (f) => list(apiRequest('seasonalBalance', { query: { districtId: f?.districtId } })) },
    assessment: {
      getQuestionnaire: () => apiRequest('questionnaire'),
      getAssessments: (cycleId, f) => list(apiRequest('assessments', { query: { cycleId, ...f } })),
      saveStage: (cycleId, godownId, stage, submission) => apiRequest('saveAssessmentStage', { method: 'POST', body: { cycleId, godownId, stage, submission } }),
    },
    transfers: {
      getTransferRequests: () => list(apiRequest('transfers')),
      updateTransferStatus: (id, status) => apiRequest('updateTransfer', { params: { id }, method: 'PATCH', body: { status } }),
      getMovementPlans: () => list(apiRequest('movementPlans')),
      saveMovementPlan: (plan) => apiRequest('saveMovementPlan', { method: 'POST', body: plan }),
    },
    intraDistrict: { getIntraDistrict: () => apiRequest('intraDistrict') },
    reports: {
      getReportHistory: () => list(apiRequest('reportHistory')),
      addReportRecord: (record) => apiRequest('reportHistory', { method: 'POST', body: record }),
    },
    notifications: {
      getNotifications: () => list(apiRequest('notifications')),
      markRead: async () => { /* wire to the notifications API when available */ },
    },
  };
}

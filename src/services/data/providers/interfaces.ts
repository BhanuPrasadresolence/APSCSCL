// Data provider contracts. UI code never sees these directly:
//   Component → hook (src/hooks) → domain service (src/services/domain) → provider (this file)
// A provider only fetches and normalises records. All business calculations live in domain services.
// Implementations: SeedDataProvider (current) and ApiDataProvider (future, same interfaces).
import type {
  AppNotification, AssessmentRecord, Compartment, Cycle, District, DistrictMetrics, DistrictSnapshot, GeoFilter,
  Godown, GodownCondition, GodownFilters, HtRate, IntraDistrictData, Mandal, MovementPlan, Period, Provenance,
  Questionnaire, RailSiding, RateCard, RentRecord, ReportRecord, SeasonalBalance, StageKey, StageSubmission,
  StockPosition, TransferRequest, TransferStatus,
} from '@/types/domain';

export interface MasterDataProvider {
  getDistricts(): Promise<District[]>;
  getMandals(filter?: { districtId?: string }): Promise<Mandal[]>;
  getPeriods(): Promise<{ periods: Period[]; cycles: Cycle[] }>;
  getProvenance(): Promise<Provenance[]>;
}

export interface GodownProvider {
  getGodowns(filters?: GodownFilters): Promise<Godown[]>;
  getGodownById(id: string): Promise<Godown | null>;
  getConditions(filter?: GeoFilter): Promise<GodownCondition[]>;
  getRailSidings(filter?: GeoFilter): Promise<RailSiding[]>;
}

export interface StorageProvider {
  getCompartments(filter?: GeoFilter & { godownId?: string }): Promise<Compartment[]>;
  getRents(filter?: GeoFilter): Promise<RentRecord[]>;
  getHtRates(filter?: GeoFilter): Promise<HtRate[]>;
  getRateCard(): Promise<RateCard>;
}

export interface StockProvider {
  getStockPositions(filter?: GeoFilter): Promise<StockPosition[]>;
  getDistrictSnapshots(periodId: string): Promise<DistrictSnapshot[]>;
  getDistrictMetrics(): Promise<DistrictMetrics[]>;
}

export interface SeasonalProvider {
  /** Monthly procurement / consumption / closing balance per district. */
  getSeasonalBalance(filter?: { districtId?: string }): Promise<SeasonalBalance[]>;
}

export interface AssessmentProvider {
  getQuestionnaire(): Promise<Questionnaire>;
  getAssessments(cycleId: string, filter?: GeoFilter): Promise<AssessmentRecord[]>;
  saveStage(cycleId: string, godownId: string, stage: StageKey, submission: StageSubmission): Promise<AssessmentRecord>;
}

export interface TransferProvider {
  getTransferRequests(): Promise<TransferRequest[]>;
  updateTransferStatus(id: string, status: TransferStatus): Promise<TransferRequest>;
  getMovementPlans(): Promise<MovementPlan[]>;
  saveMovementPlan(plan: MovementPlan): Promise<MovementPlan>;
}

export interface IntraDistrictProvider {
  getIntraDistrict(): Promise<IntraDistrictData>;
}

export interface ReportProvider {
  getReportHistory(): Promise<ReportRecord[]>;
  addReportRecord(record: ReportRecord): Promise<ReportRecord>;
}

export interface NotificationProvider {
  getNotifications(): Promise<AppNotification[]>;
  markRead(id: string): Promise<void>;
}

/** The complete set the app depends on. Swap the implementation in src/services/data/index.ts. */
export interface DataProviders {
  kind: 'seed' | 'api';
  master: MasterDataProvider;
  godowns: GodownProvider;
  storage: StorageProvider;
  stock: StockProvider;
  seasonal: SeasonalProvider;
  assessment: AssessmentProvider;
  transfers: TransferProvider;
  intraDistrict: IntraDistrictProvider;
  reports: ReportProvider;
  notifications: NotificationProvider;
}

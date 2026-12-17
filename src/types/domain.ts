// Typed domain models. Shapes are designed to map 1:1 onto future PostgreSQL tables:
// stable string ids, explicit foreign keys (districtId, mandalId, godownId), ISO dates,
// numeric quantities in metric tonnes (MT) and rupees (₹), and a provenance key on every record.

/** Where a figure came from. Every record and every derived metric carries one. */
export type ProvenanceKind =
  | 'MASTER'      // verified APSCSCL master record (none yet)
  | 'LIVE'        // live operational data from a real source API (none yet)
  | 'REFERENCE'   // public reference data or wording carried over from the design reference
  | 'SIMULATED'   // seed / demo value — never an APSCSCL measurement
  | 'USER_INPUT'  // entered by the user in this browser
  | 'DERIVED';    // computed by the app from other records (inherits its inputs' kinds)

export interface Provenance {
  id: string;
  kind: ProvenanceKind;
  label: string;
  source: string;
  asOf: string; // ISO date
}

export type ProvId = string;
interface Sourced { prov: ProvId }

// ---------- masters ----------
export interface District extends Sourced {
  id: string; code: string; name: string; mapKey: string; region: string; headquarters: string; lat: number; lon: number;
}
export interface Mandal extends Sourced { id: string; districtId: string; name: string }

export type GodownType = 'SWC' | 'CWC' | 'CSC' | 'PRIVATE' | 'AMC' | 'FCI';
export type Ownership = 'Owned' | 'Hired';
export interface Godown extends Sourced {
  id: string; code: string; name: string; districtId: string; mandalId: string;
  type: GodownType; typeLabel: string; ownership: Ownership;
  compartments: number; capacityMt: number; usableMt: number;
  status: 'Operational' | 'Under maintenance';
  annualThroughputMt: number; daysToStockPaddy: number;
}
export interface Compartment extends Sourced {
  id: string; godownId: string; label: string; capacityMt: number; heldMt: number;
  tenure: Ownership; rentPerYear: number; leaseRenewalDate: string | null; noticeDays: number | null;
}
export interface StockPosition extends Sourced { godownId: string; commodity: string; heldMt: number; asOf: string }
export interface RentRecord extends Sourced { godownId: string; basis: string; rentPerMtMonth: number; annualRent: number }
export interface HtRate extends Sourced {
  godownId: string; contractor: string; loadOutPerMt: number; stackInPerMt: number; receiveCmrPerMt: number;
  wagonInPerMt: number; wagonOutPerMt: number; rateSource: string;
}
export interface GodownCondition extends Sourced {
  godownId: string; condition: 'Good' | 'Fair' | 'Needs Repair'; lastInspected: string; roof: string; flooring: string; fumigationDue: boolean;
}
export interface RailSiding extends Sourced { godownId: string; hasSiding: boolean; nearestRailheadKm: number; railheadName: string }

/** A godown joined with its satellite records — what the UI usually needs. */
export interface GodownDetail extends Godown {
  heldMt: number; freeMt: number; utilisationPct: number;
  rent: RentRecord; ht: HtRate; condition: GodownCondition; siding: RailSiding;
  districtName: string; mandalName: string;
}

// ---------- periods ----------
export interface Period { id: string; fy: string; season: 'Kharif' | 'Rabi'; label: string; asOf: string; current: boolean }
export interface Cycle { id: string; label: string }

// ---------- district operating data ----------
export interface DistrictMetrics extends Sourced {
  districtId: string; monthlyAllocationMt: number; nonNfsaShare: number;
  mills: { total: number; operational: number }; mlsPoints: number; fps: number; fpsUnderWatch: number;
  inTransitMt: number; trucksInTransit: number; trucksDelayed: number;
  compliance: { compliantPct: number; minorPct: number; nonCompliantPct: number; incidents: number; anomalies: number };
}
export interface DistrictSnapshot extends Sourced {
  periodId: string; districtId: string; stockMt: number; monthlyAllocationMt: number; millsOutputMt: number; acknowledgedMt: number;
}
export type MonthName = 'Jan' | 'Feb' | 'Mar' | 'Apr' | 'May' | 'Jun' | 'Jul' | 'Aug' | 'Sep' | 'Oct' | 'Nov' | 'Dec';
export interface SeasonalBalance extends Sourced {
  districtId: string; month: MonthName; monthIndex: number; year: number;
  openingMt: number; arrivingMt: number; consumedMt: number; interDistrictMt: number; closingMt: number;
}
export interface RateCard extends Sourced {
  workingFillLimit: number; compartmentSizeMt: number; hiredCeilingMt: number; utilisationNormPct: number;
  roadFreightBasePerMt: number; roadFreightPerMtKm: number; railFreightBasePerMt: number; railFreightPerMtKm: number;
  rakeMinimumMt: number; roadLegToRailheadPerMtKm: number; roadDistanceFactor: number;
}

// ---------- assessment ----------
export type StageKey = 'OWNER' | 'DM' | 'IO1' | 'IO2';
export interface QuestionOption { label: string; score: number }
export interface Question extends Sourced {
  id: string; category: string; tag: string; text: string; options: QuestionOption[]; maxScore: number; threshold: boolean;
}
export interface Questionnaire { questions: Question[]; maxScore: number; stages: StageKey[] }
export interface StageSubmission {
  submitted: boolean; submittedOn: string; by: string;
  /** option index per question, aligned with Questionnaire.questions; -1 / null = unanswered */
  answers: (number | null)[];
  remarks?: Record<string, string>;
}
export interface AssessmentRecord extends Sourced {
  cycleId: string; godownId: string; stages: Partial<Record<StageKey, StageSubmission>>;
}

// ---------- movement ----------
export type TransferStatus = 'REVIEW' | 'WAITING_SENDER' | 'APPROVED' | 'REJECTED';
export interface TransferRequest extends Sourced {
  id: string; fromDistrictId: string; toDistrictId: string; quantityMt: number; requestedBy: string; requestedOn: string; status: TransferStatus;
}
export type TransportMode = 'Road' | 'Rail';
export interface MovementLine {
  id: string; fromDistrictId: string; toDistrictId: string; fromGodownId: string; toGodownId: string;
  quantityMt: number; distanceKm: number; mode: TransportMode; touches: number;
  freightCost: number; handlingCost: number; totalCost: number; costPerMt: number;
  roadCost: number; railCost: number | null;
}
export interface MovementPlan extends Sourced {
  id: string; createdOn: string; mode: 'SYSTEM' | 'MANUAL'; bufferMonths: number; status: 'Draft' | 'Created for approval';
  note?: string; lines: MovementLine[];
}

export interface RskDistrict extends Sourced {
  districtId: string; rsksTotal: number; rsksProcuring: number; gunniesLakhBags: number; procuredMt: number; targetMt: number; farmers: number;
  avgMoisturePct: number; paidWithin24hPct: number; pendingPaymentCr: number; paddyLyingMt: number; ackByMillPct: number;
  unackChits: number; unackMt: number; millsServed: number; trucksOnGpsPct: number; anomalies: number;
  openIncidents: number; criticalIncidents: number; escalated: number;
}
export interface RskMandal extends Sourced {
  mandalId: string; districtId: string; rsksTotal: number; rsksProcuring: number; procuredMt: number; targetMt: number;
  paidWithin24hPct: number; paddyLyingMt: number; avgMoisturePct: number; unackChits: number;
}
export interface CmrDistrict extends Sourced {
  districtId: string; mills: number; cmrDueMt: number; deliveredMt: number; pendingMt: number; bgLockedCr: number; acceptedPct: number; rejectedLots: number;
}
export interface BufferMlsDistrict extends Sourced {
  districtId: string; quantityMovedMt: number; vehiclesTotal: number; vehiclesActive: number; trips: number; inTransit: number; openIncidents: number; critical: number;
}
export interface MlsFpsDistrict extends Sourced {
  districtId: string; quantityDeliveredMt: number; vehiclesTotal: number; vehiclesActive: number; trips: number; inTransit: number; fpsServed: number; openIncidents: number; critical: number;
}
export interface IntraDistrictData { rsk: RskDistrict[]; rskMandal: RskMandal[]; cmr: CmrDistrict[]; bufferMls: BufferMlsDistrict[]; mlsFps: MlsFpsDistrict[] }

// ---------- misc ----------
export interface AppNotification extends Sourced { id: string; at: string; title: string; body: string; module: string; unread: boolean }
export interface ReportRecord extends Sourced {
  id: string; reportType: string; scope: string; period: string; format: 'PDF' | 'CSV'; generatedOn: string; generatedBy: string; status: 'Completed' | 'Failed';
}

// ---------- filters ----------
export interface GeoFilter { districtId?: string; mandalId?: string }
export interface GodownFilters extends GeoFilter {
  search?: string; ownership?: Ownership; type?: GodownType; capacityStatus?: 'empty' | 'under-50' | '50-80' | 'over-80';
}

// Planning constants and classification rules.
// Each value records where it comes from. "reference" = stated in the reference HTML;
// "assumption" = needed to make the demo work but NOT defined by the reference — replace with
// the APSCSCL policy value when it is available. See docs/ASSUMPTIONS.md.

export const businessRules = {
  /** Months of allocation held as contingency over the monthly target (Inter-District: "Buffer held"). reference: default "One month". */
  defaultBufferMonths: 1,
  bufferOptions: [
    { months: 0, label: 'No buffer' },
    { months: 0.5, label: 'Half a month' },
    { months: 1, label: 'One month' },
    { months: 1.5, label: 'One and a half months' },
    { months: 2, label: 'Two months' },
  ],
  /**
   * Surplus / Adequate / Deficit band around zero, in MT.
   * assumption: the reference legend uses ±0.3 LMT, calibrated to its own per-district stocks of 1.5–4.3 LMT.
   * The seed operates at a smaller per-district scale, so the band is ±8,000 MT. The reference itself lists
   * "DR-19 surplus/deficit classification" as an outstanding data request — replace when supplied.
   */
  statusBandMt: 8000,
  /** Kharif / Rabi calendar windows. reference: "Kharif: Jun–Nov; Rabi: Dec–May" (illustrative). */
  seasonWindows: {
    Kharif: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    Rabi: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'],
  } as Record<string, string[]>,
  /** Renewal look-ahead for "Up for renewal within 6 months". reference. */
  renewalLookaheadMonths: 6,
  /** Owner vs inspection gap that is flagged. reference: "more than 5% away from what the inspection found". */
  ownerGapFlagPct: 5,
  /** Assessment score bands. assumption — the reference only shows "Fails minimum". */
  scoreBands: [
    { minPct: 90, label: 'Grade A' },
    { minPct: 80, label: 'Grade B' },
    { minPct: 65, label: 'Grade C' },
    { minPct: 0, label: 'Fails minimum' },
  ],
  /** Hire / De-hire godown verdict thresholds. assumption — the reference shows the labels, not the rule. */
  godownEconomics: {
    reviewAboveMedianPct: 25,
    consolidateBelowUtilisationPct: 60,
    swapAboveMedianPct: 45,
  },
} as const;

export type SeasonFilter = 'All seasons' | 'Kharif' | 'Rabi';

// AI assistant contract + the DEMO implementation used today.
// The demo answers by keyword matching and reads figures from the same domain services the screens
// use (so they are consistent with the seed data) — but it is NOT an AI model and NOT a live
// database query. Every answer is labelled accordingly. To connect a real assistant, implement
// AssistantService against your API and return it from getAssistant() when VITE_ASSISTANT_API_URL is set.
import { env } from '@/config/env';
import { loadReferenceData } from '@/services/domain/referenceService';
import { loadDistrictPositions } from '@/services/domain/positionService';
import { loadSeasonalModel } from '@/services/domain/seasonalService';
import { loadRationalisation } from '@/services/domain/rationalisationService';
import { getProviders } from '@/services/data';
import { fmtNum, fmtRupees } from '@/utils/format';

export interface AssistantAnswer {
  title: string;
  paragraphs: string[];
  table?: { headers: string[]; rows: string[][] };
  links?: { label: string; to: string }[];
  /** Always shown with the answer. */
  provenance: { kind: 'DEMO' | 'LIVE'; note: string };
}
export interface AssistantService {
  readonly mode: 'demo' | 'live';
  ask(question: string): Promise<AssistantAnswer>;
  suggestions(): { label: string; question: string }[];
}

const DEMO_NOTE = env.dataSource === 'seed'
  ? 'Demo response — computed from simulated seed data by keyword matching. Not an AI model and not a live APSCSCL database result.'
  : 'Keyword-matched response computed from the configured data source. Not an AI model.';
const demo = (a: Omit<AssistantAnswer, 'provenance'>): AssistantAnswer => ({ ...a, provenance: { kind: 'DEMO', note: DEMO_NOTE } });

class DemoAssistant implements AssistantService {
  readonly mode = 'demo' as const;
  suggestions() {
    return [
      { label: 'Storage position', question: 'Which districts currently have a storage deficit?' },
      { label: 'District analysis', question: 'Which districts have less than 30 days coverage?' },
      { label: 'Movement & logistics', question: 'Where can surplus stock be moved?' },
      { label: 'Proposals & approvals', question: 'Show pending transfer approvals' },
      { label: 'Cost analysis', question: 'How can we reduce storage costs?' },
      { label: 'Capacity', question: 'Explain the latest capacity recommendation' },
    ];
  }
  async ask(question: string): Promise<AssistantAnswer> {
    const q = question.toLowerCase();
    const ref = await loadReferenceData();
    const pos = await loadDistrictPositions(ref.currentPeriod.id);
    const named = ref.districts.find((d) => q.includes(d.name.toLowerCase()) || q.includes(d.mapKey.toLowerCase()));

    if (named && (q.includes('stock') || q.includes('position') || q.includes('current'))) {
      const r = pos.rows.find((x) => x.districtId === named.id)!;
      return demo({ title: `${named.name} — stock position`, paragraphs: [`Stock ${fmtNum(r.stockMt)} MT against a requirement of ${fmtNum(r.requirementMt)} MT (monthly target ${fmtNum(r.monthlyTargetMt)} MT plus one month buffer).`, `Position ${r.surplusMt >= 0 ? '+' : ''}${fmtNum(r.surplusMt)} MT · ${Math.round(r.coverageDays)} days of coverage · status ${r.status}.`], links: [{ label: `Open ${named.name}`, to: `/statewide?district=${named.id}` }] });
    }
    if (q.includes('deficit') || q.includes('short')) {
      const rows = pos.rows.filter((r) => r.status === 'Deficit').sort((a, b) => a.surplusMt - b.surplusMt);
      return demo({ title: 'Districts in deficit', paragraphs: rows.length ? [`${rows.length} district${rows.length > 1 ? 's are' : ' is'} below requirement for ${pos.period.label}.`] : ['No district is below its requirement in this period.'], table: { headers: ['District', 'Position (MT)', 'Coverage (days)'], rows: rows.map((r) => [r.name, fmtNum(r.surplusMt), String(Math.round(r.coverageDays))]) }, links: [{ label: 'Open Statewide Position', to: '/statewide' }] });
    }
    if (q.includes('coverage') || q.includes('days')) {
      const limit = Number((q.match(/(\d+)\s*days?/) ?? [])[1] ?? 30);
      const rows = pos.rows.filter((r) => r.coverageDays < limit).sort((a, b) => a.coverageDays - b.coverageDays);
      return demo({ title: `Districts under ${limit} days of coverage`, paragraphs: [`${rows.length} of ${pos.rows.length} districts.`], table: { headers: ['District', 'Coverage (days)', 'Stock (MT)'], rows: rows.map((r) => [r.name, String(Math.round(r.coverageDays)), fmtNum(r.stockMt)]) } });
    }
    if (q.includes('surplus') || q.includes('moved') || q.includes('move')) {
      const sur = pos.rows.filter((r) => r.status === 'Surplus').sort((a, b) => b.surplusMt - a.surplusMt).slice(0, 5);
      const def = pos.rows.filter((r) => r.status === 'Deficit').sort((a, b) => a.surplusMt - b.surplusMt).slice(0, 5);
      return demo({ title: 'Surplus that could move', paragraphs: ['Pair the surplus districts below with the deficit ones, cheapest lane first. The Inter-District screen builds and costs the plan godown by godown.'], table: { headers: ['Surplus district', 'Above requirement (MT)', 'Deficit district', 'Below requirement (MT)'], rows: Array.from({ length: Math.max(sur.length, def.length) }, (_, i) => [sur[i]?.name ?? '', sur[i] ? fmtNum(sur[i].surplusMt) : '', def[i]?.name ?? '', def[i] ? fmtNum(-def[i].surplusMt) : '']) }, links: [{ label: 'Build a movement plan', to: '/inter-district' }] });
    }
    if (q.includes('approval') || q.includes('pending') || q.includes('proposal')) {
      const reqs = (await getProviders().transfers.getTransferRequests()).filter((t) => t.status === 'REVIEW' || t.status === 'WAITING_SENDER');
      return demo({ title: 'Pending transfer approvals', paragraphs: [`${reqs.length} request${reqs.length === 1 ? '' : 's'} open.`], table: { headers: ['Reference', 'From', 'To', 'Quantity (MT)', 'Status'], rows: reqs.map((t) => [t.id, ref.districtById.get(t.fromDistrictId)?.name ?? '', ref.districtById.get(t.toDistrictId)?.name ?? '', fmtNum(t.quantityMt), t.status === 'REVIEW' ? 'Review request' : 'Waiting on sender']) }, links: [{ label: 'Open Inter-District Movement', to: '/inter-district' }] });
    }
    if (q.includes('cost') || q.includes('rent') || q.includes('saving') || q.includes('de-hire') || q.includes('dehire')) {
      const rat = await loadRationalisation();
      return demo({ title: 'Reducing storage cost', paragraphs: [`Rent on hired space is ${fmtRupees(rat.kpis.rentBill)} a year. Rent is charged per compartment, so packing stock into fewer compartments lets ${rat.kpis.releasable} hired compartments (${fmtNum(rat.kpis.releasableMt)} MT) be handed back at renewal.`, `That frees ${fmtRupees(rat.kpis.rentFreed)} a year for a one-off internal move of ${fmtNum(rat.worth.moveMt)} MT (about ${fmtRupees(rat.worth.moveCost)}), without going below the ${fmtNum(rat.retain.retainMt)} MT the seasonal peak needs.`], links: [{ label: 'Open Storage Rationalisation', to: '/rationalisation' }] });
    }
    if (q.includes('capacity') || q.includes('peak') || q.includes('season')) {
      const s = await loadSeasonalModel();
      return demo({ title: 'Capacity recommendation', paragraphs: [`Capacity is sized on each district's fullest month, not the average: peak stock ÷ ${Math.round(s.fillLimit * 100)}% working fill limit.`, `Statewide the districts need ${fmtNum(s.kpis.capacityNeededMt)} MT at their peaks against ${fmtNum(s.kpis.capacityTodayMt)} MT held — ${s.kpis.over} districts over capacity and ${s.kpis.under} under.`], links: [{ label: 'Open Seasonal Capacity', to: '/seasonal' }] });
    }
    if (q.includes('godown') || q.includes('attention') || q.includes('assessment')) {
      return demo({ title: 'Godowns needing attention', paragraphs: ['The Assessment Dashboard ranks every godown on its governing inspection score and flags threshold breaches, which fail whatever they score.'], links: [{ label: 'Open Assessment Dashboard', to: '/assessment' }] });
    }
    if (q.includes('statewide') || q.includes('overall') || q.includes('state')) {
      const t = pos.totals;
      return demo({ title: 'Statewide position', paragraphs: [`${fmtNum(t.stockMt)} MT held against ${fmtNum(t.requirementMt)} MT required (${t.surplusMt >= 0 ? '+' : ''}${fmtNum(t.surplusMt)} MT), about ${Math.round(t.coverageDays)} days of coverage.`, `${t.surplus} surplus, ${t.adequate} adequate and ${t.deficit} deficit districts.`], links: [{ label: 'Open Statewide Position', to: '/statewide' }] });
    }
    return demo({ title: 'I can help with this', paragraphs: ['In the demo I can answer questions about district stock positions, deficits and coverage, surplus movement, pending approvals, storage cost and seasonal capacity. Try one of the suggested questions.'] });
  }
}

class LiveAssistantPlaceholder implements AssistantService {
  readonly mode = 'live' as const;
  suggestions() { return new DemoAssistant().suggestions(); }
  async ask(): Promise<AssistantAnswer> {
    throw new Error('VITE_ASSISTANT_API_URL is set but the live assistant client is not implemented yet. See docs/INTEGRATION.md → "AI assistant".');
  }
}

let instance: AssistantService | null = null;
export function getAssistant(): AssistantService {
  if (!instance) instance = env.assistantApiUrl ? new LiveAssistantPlaceholder() : new DemoAssistant();
  return instance;
}

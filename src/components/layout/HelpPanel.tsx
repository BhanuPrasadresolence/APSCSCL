import { env } from '@/config/env';

export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <aside className={`side-drawer ${open ? 'open' : ''}`} aria-label="Help and guidance" aria-hidden={!open}>
      <div className="drawer-head"><div><h2>Help &amp; Guidance</h2><p className="note">How the recommendations are worked out</p></div><button type="button" className="x" onClick={onClose} aria-label="Close help">×</button></div>
      <div className="drawer-body">
        <div className="callout"><strong>How much capacity to keep</strong>Taken from the seasonal stock balance: the fullest month of stock divided by the 85% working fill limit. Nothing is released below that line.</div>
        <div className="callout"><strong>Set capacity by hand</strong>Sizing on a multiple of today ignores the season — procurement creates a spike that a flat multiplier will not see. Use the seasonal model unless you are testing a specific figure.</div>
        <div className="callout"><strong>What choosing well is worth</strong>Rent is charged on the hired compartment, not the rice inside it, so a compartment at 20% costs the same as one at 100%. Consolidating stock empties compartments that can be handed back at renewal.</div>
        {env.dataSource === 'seed' && <div className="callout warn"><strong>About the figures</strong>Every figure in this build is simulated demo data. District and mandal names are public geography and have not been checked against an APSCSCL master.</div>}
      </div>
    </aside>
  );
}

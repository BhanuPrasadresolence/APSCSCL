import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '@/hooks/useDomain';
import { getProviders } from '@/services/data';
import { env } from '@/config/env';
import { fmtDate } from '@/utils/format';
import { GlobalSearch } from './GlobalSearch';

const MODULE_PATH: Record<string, string> = { 'inter-district': '/inter-district', assessment: '/assessment', rationalisation: '/rationalisation', seasonal: '/seasonal', reports: '/reports' };

export function Topbar({ aiOpen, helpOpen, onAi, onHelp, onMenu }: { aiOpen: boolean; helpOpen: boolean; onAi: () => void; onHelp: () => void; onMenu: () => void }) {
  const [menu, setMenu] = useState<'' | 'actions' | 'notif' | 'profile'>('');
  const [version, setVersion] = useState(0);
  const notifications = useNotifications(version).data ?? [];
  const unread = notifications.filter((n) => n.unread).length;
  const navigate = useNavigate();
  const toggle = (m: typeof menu) => setMenu((c) => (c === m ? '' : m));
  const go = (to: string) => { setMenu(''); navigate(to); };

  return (
    <header className="topbar" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(''); }}>
      <button type="button" className="icon-button mobile-menu" onClick={onMenu} aria-label="Toggle navigation">☰</button>
      <div className="header-brand">
        <div className="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M7 20h10M10 20c5.5-2.5.8-6.4 3-13" /><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4-.1 5.5.8zM14.1 6a7 7 0 0 1 4 3.9 11.5 11.5 0 0 1-5.2 1.6" /></svg>
        </div>
        <b>APSCSCL</b><span>Decision Layer</span>
      </div>
      <GlobalSearch />
      <div className="topbar-right" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setMenu(''); }}>
        {env.dataSource === 'seed' && <span className="mock-badge" title="Simulated demo data, not APSCSCL measurements">Mock data</span>}
        <button type="button" className="top-action ai" aria-expanded={aiOpen} onClick={onAi}>✦ <span>AI</span></button>
        <div className="rel">
          <button type="button" className="top-action" aria-expanded={menu === 'actions'} onClick={() => toggle('actions')}>⚡ <span>Actions</span></button>
          {menu === 'actions' && (
            <div className="menu">
              <div className="menu-head">Quick actions</div>
              {[['Review recommended actions', '/overview#actions'], ['Build a movement plan', '/inter-district#plan'], ['Assess a godown', '/godown-assessment'], ['Review hire / de-hire', '/hire'], ['Generate a report', '/reports']].map(([l, to]) => <button type="button" key={to} className="menu-item" onClick={() => go(to)}>{l}</button>)}
            </div>
          )}
        </div>
        <button type="button" className="icon-button" aria-label="Help" title="Help" aria-expanded={helpOpen} onClick={onHelp}>?</button>
        <div className="rel">
          <button type="button" className="icon-button" aria-label={`Notifications, ${unread} unread`} aria-expanded={menu === 'notif'} onClick={() => toggle('notif')}>🔔{unread > 0 && <span className="badge-dot">{unread}</span>}</button>
          {menu === 'notif' && (
            <div className="menu">
              <div className="menu-head">Notifications <span className="chip demo">Demo</span></div>
              {notifications.length === 0 && <div className="state">Nothing new.</div>}
              {notifications.map((n) => (
                <button type="button" key={n.id} className={`menu-item ${n.unread ? 'unread' : ''}`} onClick={async () => { await getProviders().notifications.markRead(n.id); setVersion((v) => v + 1); go(MODULE_PATH[n.module] ?? '/overview'); }}>
                  <b>{n.title}</b><small>{n.body} · {fmtDate(n.at, true)}</small>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="vdivider" />
        <div className="rel">
          <button type="button" className="profile" aria-expanded={menu === 'profile'} onClick={() => toggle('profile')}>
            <div className="avatar">VM</div>
            <div className="profile-copy"><div className="profile-name">VC &amp; MD</div><div className="profile-role">Head Office</div></div>
            <span aria-hidden="true">▾</span>
          </button>
          {menu === 'profile' && (
            <div className="menu">
              <div className="menu-head">VC &amp; MD · Head Office</div>
              <div className="state">Demo persona. Sign-in and roles will come with the real back end.</div>
              <button type="button" className="menu-item" onClick={() => { Object.keys(localStorage).filter((k) => k.startsWith('apscscl-demo:')).forEach((k) => localStorage.removeItem(k)); window.location.reload(); }}>Reset demo entries saved in this browser</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

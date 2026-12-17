import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { env } from '@/config/env';
import { useReference } from '@/context/ReferenceContext';
import { AssistantChat, type ChatMessage } from '../common/Assistant';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { HelpPanel } from './HelpPanel';

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawer, setDrawer] = useState<'' | 'ai' | 'help'>('');
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const location = useLocation();
  const ref = useReference();

  useEffect(() => {
    const id = location.hash.slice(1);
    const main = document.getElementById('main');
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 400);
    else main?.scrollTo({ top: 0 });
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(''); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const toggleSidebar = () => { if (window.matchMedia('(max-width: 760px)').matches) setMobileOpen((o) => !o); else setCollapsed((c) => !c); };

  return (
    <div className="app">
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onToggle={toggleSidebar} onNavigate={() => setMobileOpen(false)} />
      <section className="workspace">
        <Topbar aiOpen={drawer === 'ai'} helpOpen={drawer === 'help'} onAi={() => setDrawer((d) => (d === 'ai' ? '' : 'ai'))} onHelp={() => setDrawer((d) => (d === 'help' ? '' : 'help'))} onMenu={() => setMobileOpen((o) => !o)} />
        {env.dataSource === 'seed' ? (
          <div className="demo-strip" role="note">
            <b>DEMO / SIMULATED DATA</b>
            <span>All operating figures are generated seed values, not APSCSCL measurements. District and mandal names are public geography. Cycle {ref.cycles[0]?.label}.</span>
          </div>
        ) : (
          <div className="demo-strip" role="note"><b>API DATA SOURCE</b><span>Figures come from the configured API. Missing endpoints show errors; seed data is never substituted.</span></div>
        )}
        <div className="content-shell">
          <main className="main-content" id="main"><Outlet /></main>
          <aside className={`side-drawer ${drawer === 'ai' ? 'open' : ''}`} aria-label="AI Assistant" aria-hidden={drawer !== 'ai'}>
            <div className="drawer-head"><div><h2>✦ AI Assistant</h2><p className="note">Storage, capacity, movement or policy</p></div><button type="button" className="x" onClick={() => setDrawer('')} aria-label="Close AI assistant">×</button></div>
            <AssistantChat messages={chat} setMessages={setChat} autoFocus={drawer === 'ai'} />
          </aside>
          <HelpPanel open={drawer === 'help'} onClose={() => setDrawer('')} />
        </div>
      </section>
    </div>
  );
}

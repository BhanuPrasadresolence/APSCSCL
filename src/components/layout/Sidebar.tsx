import { NavLink } from 'react-router-dom';
import { NAV } from '@/config/navigation';

export function Sidebar({ collapsed, mobileOpen, onToggle, onNavigate }: { collapsed: boolean; mobileOpen: boolean; onToggle: () => void; onNavigate: () => void }) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'expanded-mobile' : ''}`}>
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M7 20h10M10 20c5.5-2.5.8-6.4 3-13" /><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4-.1 5.5.8zM14.1 6a7 7 0 0 1 4 3.9 11.5 11.5 0 0 1-5.2 1.6" /></svg>
        </div>
        <div className="brand-copy"><div className="brand-name">APSCSCL</div><div className="brand-sub">Decision Layer</div></div>
      </div>
      <nav className="nav" aria-label="Primary navigation">
        {NAV.map((n) => (
          <NavLink key={n.path} to={n.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} title={n.label} onClick={onNavigate}>
            {n.icon}<span className="nav-label">{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        <button type="button" className="collapse-btn" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
          <span className="collapse-label">Collapse</span>
        </button>
      </div>
    </aside>
  );
}

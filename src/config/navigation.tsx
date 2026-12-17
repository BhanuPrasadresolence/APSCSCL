// Sidebar modules — same order and labels as the reference.
import type { ReactNode } from 'react';

const I = ({ children }: { children: ReactNode }) => <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;

export interface NavModule { path: string; label: string; icon: ReactNode }
export const NAV: NavModule[] = [
  { path: '/overview', label: 'Overview', icon: <I><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></I> },
  { path: '/statewide', label: 'Statewide Position', icon: <I><path d="M18 20V10M12 20V4M6 20v-6" /></I> },
  { path: '/seasonal', label: 'Seasonal Capacity', icon: <I><path d="M4 20h16M6 20V8h12v12M9 8V5h6v3" /></I> },
  { path: '/rationalisation', label: 'Storage Rationalisation', icon: <I><path d="M3 21h18M3 7v1a3 3 0 0 0 6 0V7m0 1a3 3 0 0 0 6 0V7m0 1a3 3 0 0 0 6 0V7H3l2-4h14l2 4M5 21V11M19 21V11" /></I> },
  { path: '/assessment', label: 'Assessment Dashboard', icon: <I><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 17v-4M12 17V7M17 17v-7" /></I> },
  { path: '/godown-assessment', label: 'Godown Assessment', icon: <I><path d="M3 10.5 12 4l9 6.5M5 9.5V20h14V9.5M9 20v-6h6v6" /></I> },
  { path: '/hire', label: 'Hire or De-hire', icon: <I><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></I> },
  { path: '/inter-district', label: 'Inter-District Movement', icon: <I><rect x="1" y="3" width="15" height="13" /><path d="M16 8h4l3 3v5h-7z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></I> },
  { path: '/intra-district', label: 'Intra-District Movement', icon: <I><path d="M3 7h18m-5-5 5 5-5 5M21 17H3m5-5-5 5 5 5" /></I> },
  { path: '/ai', label: 'AI Intelligence', icon: <I><path d="M12 3l1.15 4.2a5.9 5.9 0 0 0 3.65 3.65L21 12l-4.2 1.15a5.9 5.9 0 0 0-3.65 3.65L12 21l-1.15-4.2a5.9 5.9 0 0 0-3.65-3.65L3 12l4.2-1.15a5.9 5.9 0 0 0 3.65-3.65Z" /></I> },
  { path: '/reports', label: 'Reports', icon: <I><path d="M6 3h8l4 4v14H6zM14 3v5h4" /></I> },
];

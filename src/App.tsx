import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ReferenceProvider } from './context/ReferenceContext';
import { ToastProvider } from './components/common/ui';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';

const Overview = lazy(() => import('./pages/OverviewPage'));
const Statewide = lazy(() => import('./pages/StatewidePage'));
const Seasonal = lazy(() => import('./pages/SeasonalPage'));
const Rationalisation = lazy(() => import('./pages/RationalisationPage'));
const AssessmentDashboard = lazy(() => import('./pages/AssessmentDashboardPage'));
const GodownAssessment = lazy(() => import('./pages/GodownAssessmentPage'));
const Hire = lazy(() => import('./pages/HirePage'));
const InterDistrict = lazy(() => import('./pages/InterDistrictPage'));
const IntraDistrict = lazy(() => import('./pages/IntraDistrictPage'));
const Ai = lazy(() => import('./pages/AiPage'));
const Reports = lazy(() => import('./pages/ReportsPage'));

const ROUTES = [
  { path: 'overview', Page: Overview },
  { path: 'statewide', Page: Statewide },
  { path: 'seasonal', Page: Seasonal },
  { path: 'rationalisation', Page: Rationalisation },
  { path: 'assessment', Page: AssessmentDashboard },
  { path: 'godown-assessment', Page: GodownAssessment },
  { path: 'hire', Page: Hire },
  { path: 'inter-district', Page: InterDistrict },
  { path: 'intra-district/:stage?', Page: IntraDistrict },
  { path: 'ai', Page: Ai },
  { path: 'reports', Page: Reports },
];

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <ReferenceProvider>
          <Suspense fallback={<div className="state"><div className="spinner" />Loading…</div>}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/overview" replace />} />
                {ROUTES.map(({ path, Page }) => <Route key={path} path={path} element={<ErrorBoundary key={path}><Page /></ErrorBoundary>} />)}
                <Route path="*" element={<div className="state"><p>Page not found.</p><p><Link to="/overview">Back to Overview</Link></p></div>} />
              </Route>
            </Routes>
          </Suspense>
        </ReferenceProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

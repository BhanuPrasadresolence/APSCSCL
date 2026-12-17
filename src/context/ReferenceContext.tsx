// Loads reference data (districts, mandals, periods, provenance) once and shares it.
import { createContext, useContext, type ReactNode } from 'react';
import { useAsync } from '@/hooks/useAsync';
import { loadReferenceData, type ReferenceData } from '@/services/domain/referenceService';

const Ctx = createContext<ReferenceData | null>(null);

export function ReferenceProvider({ children }: { children: ReactNode }) {
  const state = useAsync(loadReferenceData, []);
  if (state.error) {
    return (
      <div className="state error" role="alert" style={{ margin: 40 }}>
        <p><b>The application could not load its reference data.</b></p>
        <p>{state.error.message}</p>
        <p style={{ marginTop: 10 }}><button type="button" className="btn" onClick={state.reload}>Retry</button></p>
      </div>
    );
  }
  if (!state.data) return <div className="state"><div className="spinner" />Loading APSCSCL Decision Layer…</div>;
  return <Ctx.Provider value={state.data}>{children}</Ctx.Provider>;
}

export function useReference(): ReferenceData {
  const v = useContext(Ctx);
  if (!v) throw new Error('useReference must be used inside ReferenceProvider');
  return v;
}

// Filters live in the URL (?district=D01&mandal=M0101…) so drilldowns and Back keep their context.
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useReference } from '@/context/ReferenceContext';

export function useUrlFilters() {
  const [params, setParams] = useSearchParams();
  const get = useCallback((key: string, fallback = '') => params.get(key) ?? fallback, [params]);
  const set = useCallback((values: Record<string, string | null | undefined>, opts: { replace?: boolean } = { replace: true }) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(values).forEach(([k, v]) => { if (v) next.set(k, v); else next.delete(k); });
      return next;
    }, opts);
  }, [setParams]);
  const reset = useCallback(() => setParams({}, { replace: true }), [setParams]);
  return { get, set, reset };
}

/** District + dependent mandal filter. Changing district clears the mandal. */
export function useGeoFilter() {
  const f = useUrlFilters();
  const ref = useReference();
  const districtId = ref.districtById.has(f.get('district')) ? f.get('district') : '';
  const mandals = districtId ? ref.mandals.filter((m) => m.districtId === districtId) : [];
  const mandalId = mandals.some((m) => m.id === f.get('mandal')) ? f.get('mandal') : '';
  return {
    ...f, districtId, mandalId, mandals,
    setDistrict: (id: string) => f.set({ district: id, mandal: null }),
    setMandal: (id: string) => f.set({ mandal: id }),
    districtOptions: [{ value: '', label: 'All Districts' }, ...ref.districts.map((d) => ({ value: d.id, label: d.name }))],
    mandalOptions: [{ value: '', label: districtId ? 'All Mandals' : 'Select a district' }, ...mandals.map((m) => ({ value: m.id, label: m.name }))],
  };
}

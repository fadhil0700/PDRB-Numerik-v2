import { useEffect } from 'react';
import { useWorkspaceStore, type AppRoute } from './useWorkspaceStore';
import type { SatuanPilihan } from '../core/types/domain';

const VALID_ROUTES: AppRoute[] = [
  'onboarding',
  'guide',
  'input',
  'overview',
  'sectors',
  'analysis',
  'revisions',
  'reports',
];

/** Sinkronisasi filter workspace (tanpa nilai PDRB) ke URL query params (PRD US-1.3). */
export function useUrlSync() {
  const state = useWorkspaceStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('tab') as AppRoute | null;
    if (r && VALID_ROUTES.includes(r)) state.setRoute(r);
    const y = params.get('tahun');
    if (y && /^\d{4}$/.test(y)) state.setTahun(Number(y));
    const sat = params.get('satuan') as SatuanPilihan | null;
    if (sat && ['OTOMATIS', 'RUPIAH', 'RIBU_RP', 'JUTA_RP', 'MILIAR_RP', 'TRILIUN_RP'].includes(sat)) {
      state.setSatuan(sat);
    }
    const dec = params.get('desimal');
    if (dec && /^[0-4]$/.test(dec)) state.setDesimal(Number(dec));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (state.route !== 'onboarding') params.set('tab', state.route);
    if (state.wilayahId) params.set('wilayah', String(state.wilayahId));
    if (state.tahun) params.set('tahun', String(state.tahun));
    if (state.tahunDasar !== 2010) params.set('td', String(state.tahunDasar));
    if (state.sektorKode) params.set('sektor', state.sektorKode);
    if (state.satuan !== 'OTOMATIS') params.set('satuan', state.satuan);
    if (state.desimal !== 2) params.set('desimal', String(state.desimal));
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [
    state.route,
    state.wilayahId,
    state.tahun,
    state.tahunDasar,
    state.sektorKode,
    state.satuan,
    state.desimal,
  ]);
}

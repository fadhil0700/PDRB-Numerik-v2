import { create } from 'zustand';
import type { SatuanPilihan } from '../core/types/domain';

export type AppRoute =
  | 'onboarding'
  | 'guide'
  | 'input'
  | 'overview'
  | 'sectors'
  | 'analysis'
  | 'revisions'
  | 'reports';

export type AnalysisSubTab = 'numerical' | 'regional';

interface WorkspaceState {
  route: AppRoute;
  analysisTab: AnalysisSubTab;
  wilayahId: number | null;
  tahun: number | null;
  triwulan: 0 | 1 | 2 | 3 | 4;
  tahunDasar: number;
  modeHarga: 'adhb' | 'adhk';
  sektorKode: string | null;
  subsektorKode: string | null;
  satuan: SatuanPilihan;
  desimal: number;
  theme: 'light' | 'dark';
  presentationMode: boolean;
  dataVersion: number;

  setRoute: (r: AppRoute) => void;
  setAnalysisTab: (t: AnalysisSubTab) => void;
  setWilayahId: (id: number | null) => void;
  setTahun: (y: number | null) => void;
  setTahunDasar: (td: number) => void;
  setModeHarga: (m: 'adhb' | 'adhk') => void;
  selectSektor: (kode: string | null) => void;
  selectSubsektor: (kodeSek: string, kodeSub: string | null) => void;
  setSatuan: (s: SatuanPilihan) => void;
  setDesimal: (d: number) => void;
  toggleTheme: () => void;
  setPresentationMode: (on: boolean) => void;
  bumpDataVersion: () => void;
  resetAll: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  route: 'onboarding',
  analysisTab: 'numerical',
  wilayahId: null,
  tahun: null,
  triwulan: 0,
  tahunDasar: 2010,
  modeHarga: 'adhb',
  sektorKode: null,
  subsektorKode: null,
  satuan: 'OTOMATIS',
  desimal: 2,
  theme: 'light',
  presentationMode: false,
  dataVersion: 0,

  setRoute: (route) =>
    set((s) => ({
      route,
      sektorKode: route === 'sectors' ? s.sektorKode : null,
      subsektorKode: route === 'sectors' ? s.subsektorKode : null,
    })),
  setAnalysisTab: (analysisTab) => set({ analysisTab }),
  setWilayahId: (wilayahId) => set({ wilayahId, sektorKode: null, subsektorKode: null }),
  setTahun: (tahun) => set({ tahun }),
  setTahunDasar: (tahunDasar) => set({ tahunDasar }),
  setModeHarga: (modeHarga) => set({ modeHarga }),
  selectSektor: (sektorKode) => set({ route: 'sectors', sektorKode, subsektorKode: null }),
  selectSubsektor: (sektorKode, subsektorKode) =>
    set({ route: 'sectors', sektorKode, subsektorKode }),
  setSatuan: (satuan) => set({ satuan }),
  setDesimal: (desimal) => set({ desimal }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setPresentationMode: (presentationMode) => set({ presentationMode }),
  bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
  resetAll: () =>
    set({
      route: 'onboarding',
      wilayahId: null,
      tahun: null,
      sektorKode: null,
      subsektorKode: null,
      presentationMode: false,
      dataVersion: 0,
    }),
}));

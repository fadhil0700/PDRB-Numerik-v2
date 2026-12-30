import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/schema';
import { loadActiveCleanRows } from './db/repositories';
import { computeHierarchicalPdrb } from './core/pdrb';
import { resolusiSatuan } from './core/constants/units';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import { useUrlSync } from './store/useUrlSync';
import { TopNav } from './components/layout/TopNav';
import { FeatureErrorBoundary } from './components/feedback/FeatureErrorBoundary';
import type { CleanPdrbRow } from './core/types/domain';

const OnboardingPage = lazy(() =>
  import('./features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const IngestionWizardPage = lazy(() =>
  import('./features/ingestion-wizard/IngestionWizardPage').then((m) => ({
    default: m.IngestionWizardPage,
  }))
);
const OverviewPage = lazy(() =>
  import('./features/overview/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const SectorsPage = lazy(() =>
  import('./features/sectors/SectorsPage').then((m) => ({ default: m.SectorsPage }))
);
const NumericalLabPage = lazy(() =>
  import('./features/numerical-lab/NumericalLabPage').then((m) => ({
    default: m.NumericalLabPage,
  }))
);
const RegionalAnalysisPage = lazy(() =>
  import('./features/regional-analysis/RegionalAnalysisPage').then((m) => ({
    default: m.RegionalAnalysisPage,
  }))
);
const RevisionDiffPage = lazy(() =>
  import('./features/revision-diff/RevisionDiffPage').then((m) => ({
    default: m.RevisionDiffPage,
  }))
);
const ReportStudioPage = lazy(() =>
  import('./features/report-studio/ReportStudioPage').then((m) => ({
    default: m.ReportStudioPage,
  }))
);
const GuidePage = lazy(() =>
  import('./features/guide/GuidePage').then((m) => ({ default: m.GuidePage }))
);

export function App() {
  useUrlSync();
  const store = useWorkspaceStore();
  const wilayahList = useLiveQuery(() => db.wilayah.toArray(), [store.dataVersion]) ?? [];

  const [activeRows, setActiveRows] = useState<CleanPdrbRow[]>([]);
  const [acuanRows, setAcuanRows] = useState<CleanPdrbRow[]>([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', store.theme);
  }, [store.theme]);

  // Auto-select first wilayah when available
  useEffect(() => {
    if (wilayahList.length > 0 && (store.wilayahId === null || !wilayahList.some((w) => w.id === store.wilayahId))) {
      store.setWilayahId(wilayahList[0]!.id!);
      if (store.route === 'onboarding') store.setRoute('overview');
    }
    if (wilayahList.length === 0 && !['onboarding', 'input', 'guide'].includes(store.route)) {
      store.setRoute('onboarding');
    }
  }, [wilayahList.length, store.wilayahId]);

  const activeWilayah = wilayahList.find((w) => w.id === store.wilayahId) ?? wilayahList[0] ?? null;
  const acuanWilayah =
    wilayahList.find((w) => w.id !== activeWilayah?.id && w.tingkat === 'PROVINSI') ??
    wilayahList.find((w) => w.id !== activeWilayah?.id) ??
    null;

  useEffect(() => {
    if (!activeWilayah?.id) {
      setActiveRows([]);
      return;
    }
    loadActiveCleanRows(activeWilayah.id).then(setActiveRows).catch(() => setActiveRows([]));
  }, [activeWilayah?.id, store.dataVersion]);

  useEffect(() => {
    if (!acuanWilayah?.id) {
      setAcuanRows([]);
      return;
    }
    loadActiveCleanRows(acuanWilayah.id).then(setAcuanRows).catch(() => setAcuanRows([]));
  }, [acuanWilayah?.id, store.dataVersion]);

  const calc = useMemo(() => computeHierarchicalPdrb(activeRows), [activeRows]);
  const calcAcuan = useMemo(
    () => (acuanRows.length > 0 ? computeHierarchicalPdrb(acuanRows) : null),
    [acuanRows]
  );

  const availableYears = useMemo(
    () => calc.total.map((t) => t.tahun).sort((a, b) => a - b),
    [calc.total]
  );
  const tahunFokus =
    store.tahun !== null && availableYears.includes(store.tahun)
      ? store.tahun
      : availableYears[availableYears.length - 1] ?? 2024;

  const satuanIn = activeRows[0]?.satuan ?? 'JUTA_RP';
  const maxAdhb = calc.total.reduce((m, t) => Math.max(m, t.total_adhb), 0);
  const satuanOut = resolusiSatuan(store.satuan, satuanIn, maxAdhb);

  const needsData =
    ['overview', 'sectors', 'analysis', 'revisions', 'reports'].includes(store.route) &&
    (!activeWilayah || activeRows.length === 0);

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        wilayahList={wilayahList}
        activeWilayah={activeWilayah}
        availableYears={availableYears}
      />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        <Suspense
          fallback={
            <div className="card p-8 text-center text-xs text-[var(--ink-3)]">
              Memuat modul...
            </div>
          }
        >
          {(store.route === 'onboarding' || needsData) && (
            <FeatureErrorBoundary featureName="Onboarding">
              <OnboardingPage />
            </FeatureErrorBoundary>
          )}

          {store.route === 'guide' && (
            <FeatureErrorBoundary featureName="Panduan">
              <GuidePage />
            </FeatureErrorBoundary>
          )}

          {store.route === 'input' && (
            <FeatureErrorBoundary featureName="Ingestion Wizard">
              <IngestionWizardPage />
            </FeatureErrorBoundary>
          )}

          {store.route === 'overview' && !needsData && activeWilayah && (
            <FeatureErrorBoundary featureName="Overview Makro">
              <OverviewPage
                wilayahNama={activeWilayah.nama_wilayah}
                calc={calc}
                satuanIn={satuanIn}
                satuanOut={satuanOut}
                tahunFokus={tahunFokus}
              />
            </FeatureErrorBoundary>
          )}

          {store.route === 'sectors' && !needsData && (
            <FeatureErrorBoundary featureName="Sektor & Subsektor">
              <SectorsPage
                calc={calc}
                satuanIn={satuanIn}
                satuanOut={satuanOut}
                tahunFokus={tahunFokus}
              />
            </FeatureErrorBoundary>
          )}

          {store.route === 'analysis' && !needsData && activeWilayah && (
            <FeatureErrorBoundary featureName="Analisis">
              <div className="space-y-4">
                <div className="flex gap-2 border-b border-[var(--border)] pb-3">
                  <button
                    type="button"
                    onClick={() => store.setAnalysisTab('numerical')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                      store.analysisTab === 'numerical' ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    Numerical Lab (Spline · Forecast · What-If · Linking)
                  </button>
                  <button
                    type="button"
                    onClick={() => store.setAnalysisTab('regional')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold ${
                      store.analysisTab === 'regional' ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    Analisis Regional (LQ · Klassen · Shift-Share)
                  </button>
                </div>

                {store.analysisTab === 'numerical' ? (
                  <NumericalLabPage
                    calc={calc}
                    satuanIn={satuanIn}
                    satuanOut={satuanOut}
                    tahunFokus={tahunFokus}
                  />
                ) : (
                  <RegionalAnalysisPage
                    wilayahDaerahNama={activeWilayah.nama_wilayah}
                    calcDaerah={calc}
                    wilayahAcuanNama={acuanWilayah?.nama_wilayah ?? null}
                    calcAcuan={calcAcuan}
                    tahunFokus={tahunFokus}
                  />
                )}
              </div>
            </FeatureErrorBoundary>
          )}

          {store.route === 'revisions' && !needsData && activeWilayah?.id && (
            <FeatureErrorBoundary featureName="Revisi & Audit">
              <RevisionDiffPage wilayahId={activeWilayah.id} />
            </FeatureErrorBoundary>
          )}

          {store.route === 'reports' && !needsData && activeWilayah && (
            <FeatureErrorBoundary featureName="Report Studio">
              <ReportStudioPage
                wilayahNama={activeWilayah.nama_wilayah}
                isSintetis={activeWilayah.is_sintetis}
                calc={calc}
                satuanIn={satuanIn}
                satuanOut={satuanOut}
                tahunFokus={tahunFokus}
              />
            </FeatureErrorBoundary>
          )}
        </Suspense>
      </main>

      <footer className="border-t border-[var(--border)] py-3 text-center text-[11px] text-[var(--ink-3)] no-print">
        PDRB-Numerik v2 · Local-First Static Web App (0-Server, IndexedDB) · KBLI 2009 &amp; Standar BPS
      </footer>
    </div>
  );
}

export default App;

import { useEffect, useState } from 'react';
import {
  BookOpen,
  Upload,
  BarChart3,
  Layers,
  Sigma,
  GitCompare,
  FileSpreadsheet,
  ShieldCheck,
  Sun,
  Moon,
  Presentation,
  X,
  Trash2,
  HardDrive,
} from 'lucide-react';
import { useWorkspaceStore, type AppRoute } from '../../store/useWorkspaceStore';
import { getTableCounts, hapusSeluruhDataLokal } from '../../db/repositories';
import { SATUAN_LABEL, SATUAN_OPSI } from '../../core/constants/units';
import type { WilayahRow } from '../../db/schema';
import type { SatuanPilihan } from '../../core/types/domain';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: typeof BookOpen }> = [
  { id: 'guide', label: 'Panduan', icon: BookOpen },
  { id: 'input', label: 'Input Data', icon: Upload },
  { id: 'overview', label: 'Makro', icon: BarChart3 },
  { id: 'sectors', label: 'Sektor', icon: Layers },
  { id: 'analysis', label: 'Analisis', icon: Sigma },
  { id: 'revisions', label: 'Revisi', icon: GitCompare },
  { id: 'reports', label: 'Laporan', icon: FileSpreadsheet },
];

export function TopNav({
  wilayahList,
  activeWilayah,
  availableYears,
}: {
  wilayahList: WilayahRow[];
  activeWilayah: WilayahRow | null;
  availableYears: number[];
}) {
  const store = useWorkspaceStore();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [storageEst, setStorageEst] = useState<string>('—');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && store.presentationMode) {
        store.setPresentationMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  const openPrivacyModal = async () => {
    setPrivacyOpen(true);
    setConfirmText('');
    const c = await getTableCounts();
    setCounts(c);
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const usedKb = ((est.usage ?? 0) / 1024).toFixed(1);
      const quotaMb = ((est.quota ?? 0) / (1024 * 1024)).toFixed(0);
      setStorageEst(`${usedKb} KB terpakai dari ~${quotaMb} MB`);
    }
    if (navigator.storage?.persisted) {
      setPersisted(await navigator.storage.persisted());
    }
  };

  const handleRequestPersist = async () => {
    if (navigator.storage?.persist) {
      setPersisted(await navigator.storage.persist());
    }
  };

  const handleWipeAll = async () => {
    if (confirmText.trim().toUpperCase() !== 'HAPUS') return;
    await hapusSeluruhDataLokal();
    store.resetAll();
    setPrivacyOpen(false);
  };

  if (store.presentationMode) {
    return (
      <div className="fixed top-3 right-3 z-50 no-print">
        <button
          type="button"
          onClick={() => store.setPresentationMode(false)}
          className="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 shadow-lg"
        >
          <X className="w-3.5 h-3.5" /> Keluar Mode Presentasi (Esc)
        </button>
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-[var(--surface)]/95 backdrop-blur border-b border-[var(--border)] no-print">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => store.setRoute(wilayahList.length > 0 ? 'overview' : 'onboarding')}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            <img src="/favicon.svg" alt="" className="w-8 h-8 rounded-lg" />
            <div className="leading-tight">
              <div className="font-bold text-sm tracking-tight text-[var(--ink)] flex items-center gap-1.5">
                PDRB-Numerik
                <span className="text-[10px] font-num px-1.5 py-0.5 rounded bg-[var(--adhb-soft)] text-[var(--adhb)]">
                  v2
                </span>
              </div>
              <div className="text-[11px] text-[var(--ink-3)] hidden sm:block">
                Analitik &amp; Audit PDRB Local-First
              </div>
            </div>
          </button>

          {/* Top Navigation */}
          <nav
            aria-label="Navigasi utama"
            className="order-3 lg:order-2 w-full lg:w-auto flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = store.route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => store.setRoute(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openPrivacyModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--pos-soft)] text-[var(--pos)] border border-[var(--pos)]/20"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lokal di Browser • 0 Byte ke Server</span>
              <span className="sm:hidden">0-Server</span>
            </button>

            <button
              type="button"
              onClick={() => store.setPresentationMode(true)}
              title="Mode Presentasi"
              className="btn-secondary p-2"
              aria-label="Mode Presentasi"
            >
              <Presentation className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={store.toggleTheme}
              title={store.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              className="btn-secondary p-2"
              aria-label="Ubah tema"
            >
              {store.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </div>

        {/* Workspace Filter Bar (only when data exists & on analytical pages) */}
        {wilayahList.length > 0 &&
          ['overview', 'sectors', 'analysis', 'revisions', 'reports'].includes(store.route) && (
            <div className="border-t border-[var(--border)] bg-[var(--surface-2)]/60">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Pilih Wilayah"
                    value={store.wilayahId ?? ''}
                    onChange={(e) => store.setWilayahId(Number(e.target.value))}
                    className="input-field text-xs font-semibold"
                  >
                    {wilayahList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.kode_bps} — {w.nama_wilayah}
                      </option>
                    ))}
                  </select>

                  {availableYears.length > 0 && (
                    <select
                      aria-label="Pilih Tahun Fokus"
                      value={store.tahun ?? availableYears[availableYears.length - 1]}
                      onChange={(e) => store.setTahun(Number(e.target.value))}
                      className="input-field text-xs font-num font-semibold"
                    >
                      {[...availableYears].reverse().map((y) => (
                        <option key={y} value={y}>
                          Tahun {y}
                        </option>
                      ))}
                    </select>
                  )}

                  {activeWilayah?.is_sintetis && (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/30">
                      Data Sintetis — Bukan Angka Resmi BPS
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Satuan Tampilan"
                    value={store.satuan}
                    onChange={(e) => store.setSatuan(e.target.value as SatuanPilihan)}
                    className="input-field text-xs"
                  >
                    {SATUAN_OPSI.map((opt) => (
                      <option key={opt} value={opt}>
                        Satuan: {opt === 'OTOMATIS' ? 'Otomatis' : SATUAN_LABEL[opt]}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Jumlah Desimal"
                    value={store.desimal}
                    onChange={(e) => store.setDesimal(Number(e.target.value))}
                    className="input-field text-xs font-num"
                  >
                    {[0, 1, 2, 3, 4].map((d) => (
                      <option key={d} value={d}>
                        {d} desimal
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
      </header>

      {/* Privacy & Local Storage Modal */}
      {privacyOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Status Privasi dan Penyimpanan Lokal"
        >
          <div className="card max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[var(--pos)]" />
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Privasi Lokal &amp; IndexedDB (0-Server)
                  </h3>
                  <p className="text-xs text-[var(--ink-3)]">
                    CSP aktif: <code className="font-num">connect-src &apos;self&apos;</code> · Status:{' '}
                    {navigator.onLine ? 'Online (data tetap lokal)' : 'Offline (PWA aktif)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                className="btn-secondary p-1.5"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl p-3 bg-[var(--surface-2)] text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5" /> Penyimpanan Browser
                </span>
                <span className="font-num text-[var(--ink-2)]">{storageEst}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-num text-[11px] text-[var(--ink-2)] pt-1 border-t border-[var(--border)]">
                {Object.entries(counts).map(([k, v]) => (
                  <div key={k} className="flex justify-between pr-2">
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                <span className="text-[11px] text-[var(--ink-2)]">
                  Penyimpanan permanen: <strong>{persisted ? 'Aktif' : 'Belum diminta'}</strong>
                </span>
                {!persisted && (
                  <button
                    type="button"
                    onClick={handleRequestPersist}
                    className="btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    Minta Penyimpanan Permanen
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl p-3.5 border border-[var(--neg)]/30 bg-[var(--neg-soft)] space-y-2.5">
              <div className="text-xs font-bold text-[var(--neg)] flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" /> Hapus Seluruh Data Lokal (2 Langkah)
              </div>
              <p className="text-[11px] text-[var(--ink-2)]">
                Menghapus seluruh 8 tabel IndexedDB (wilayah, nilai PDRB, versi revisi, snapshot, audit log, dan preset). Ketik <strong className="font-num">HAPUS</strong> untuk mengonfirmasi.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ketik HAPUS"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  className="input-field flex-1 text-xs font-num"
                />
                <button
                  type="button"
                  disabled={confirmText.trim().toUpperCase() !== 'HAPUS'}
                  onClick={handleWipeAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--neg)] text-white disabled:opacity-40"
                >
                  Hapus Semua
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

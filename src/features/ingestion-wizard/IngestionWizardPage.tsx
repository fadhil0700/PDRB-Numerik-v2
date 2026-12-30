import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Calculator,
  Save,
  ShieldCheck,
  FileDown,
  Globe,
  Search,
} from 'lucide-react';
import {
  ambilDataBpsVar,
  ambilDataWorldBank,
  ambilDariUrlPublik,
  cariVariabelBps,
  type BpsVarItem,
} from '../../services/externalFetcher';
import {
  analyzeUploadedFile,
  buatTemplateCsv,
  type FuzzyColumnMatch,
} from '../../core/ingestion';
import {
  hitungKalkulatorMandiri,
  METODE_DERIVASI_META,
  type KalkMetode,
} from '../../core/derivation';
import { rowsToSafeCsv } from '../../core/export';
import { formatAngkaId, SATUAN_LABEL } from '../../core/constants/units';
import { commitPdrbBatch, listColumnPresets, saveColumnPreset } from '../../db/repositories';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { SatuanCode, TingkatWilayah } from '../../core/types/domain';
import { PdrbError } from '../../core/types/errors';

type AnalysisResult = Awaited<ReturnType<typeof analyzeUploadedFile>>;

export function IngestionWizardPage() {
  const store = useWorkspaceStore();
  const [subTab, setSubTab] = useState<'wizard' | 'kalkulator' | 'eksternal'>('wizard');

  // External data state (opt-in)
  const [extSource, setExtSource] = useState<'wb' | 'bps' | 'url'>('wb');
  const [wbCountry, setWbCountry] = useState('IDN');
  const [wbStart, setWbStart] = useState(2019);
  const [wbEnd, setWbEnd] = useState(2024);
  const [bpsKey, setBpsKey] = useState('');
  const [bpsDomain, setBpsDomain] = useState('3214');
  const [bpsKeyword, setBpsKeyword] = useState('PDRB');
  const [bpsVars, setBpsVars] = useState<BpsVarItem[]>([]);
  const [pubUrl, setPubUrl] = useState('');

  // Wizard state
  const [fileName, setFileName] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [wilayahNama, setWilayahNama] = useState('');
  const [kodeBps, setKodeBps] = useState('9901');
  const [tingkat, setTingkat] = useState<TingkatWilayah>('KABUPATEN');
  const [satuan, setSatuan] = useState<SatuanCode>('JUTA_RP');
  const [confirmLowScore, setConfirmLowScore] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<
    Array<{ id: number; nama_preset: string; mapping: Record<string, string | null> }>
  >([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Calculator state
  const [calcMode, setCalcMode] = useState<KalkMetode>('revaluasi');
  const [cParams, setCParams] = useState<Record<string, number>>({
    volume: 500000,
    harga_berlaku: 6500,
    harga_dasar: 4200,
    rasio_ntb: 0.72,
    adhb: 2500000,
    adhk: 1500000,
    indeks_harga: 165,
    adhk_basis: 1200000,
    indeks_produksi: 128,
    output_adhb: 4000000,
    konsumsi_antara_adhb: 1500000,
    belanja_pegawai: 900000,
    surplus_usaha: 500000,
    penyusutan: 120000,
    pajak_neto: 45000,
  });

  useEffect(() => {
    listColumnPresets().then(setPresets).catch(() => {});
  }, []);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setCommitMsg('');
    setConfirmLowScore(false);
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await analyzeUploadedFile(buf, file.name);
      setFileName(file.name);
      setAnalysis(res);
      setWilayahNama(res.wilayahAuto);
      setSatuan(res.satuan);
      setKodeBps(String(Math.floor(1000 + Math.random() * 8999)));
    } catch (err) {
      setAnalysis(null);
      if (err instanceof PdrbError) setErrorMsg(err.userMessage);
      else setErrorMsg(`Gagal memproses file: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!analysis || analysis.clean.length === 0) return;
    if (analysis.audit.score < 60 && !confirmLowScore) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const rowsWithSatuan = analysis.clean.map((r) => ({ ...r, satuan }));
      const res = await commitPdrbBatch({
        wilayah: {
          kode_bps: kodeBps.trim() || '9901',
          nama_wilayah: wilayahNama.trim() || analysis.wilayahAuto,
          tingkat,
          is_sintetis: false,
        },
        rows: rowsWithSatuan,
        sumber: fileName,
      });
      store.setWilayahId(res.wilayahId);
      const yrs = Array.from(new Set(rowsWithSatuan.map((r) => r.tahun))).sort((a, b) => a - b);
      if (yrs.length > 0) store.setTahun(yrs[yrs.length - 1]!);
      store.bumpDataVersion();
      setCommitMsg(
        `Berhasil disimpan ke IndexedDB lokal: ${res.inserted} baru, ${res.revised} revisi, ${res.unchanged} tidak berubah.`
      );
      setAnalysis(null);
    } catch (err) {
      setErrorMsg(err instanceof PdrbError ? err.userMessage : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreset = async () => {
    if (!analysis || !presetName.trim()) return;
    await saveColumnPreset(presetName.trim(), analysis.mapping);
    setPresets(await listColumnPresets());
    setPresetName('');
  };

  const calcOut = hitungKalkulatorMandiri(calcMode, cParams);

  const badgeForConf = (m: FuzzyColumnMatch) => {
    if (m.confidence >= 0.85) return 'bg-[var(--pos-soft)] text-[var(--pos)]';
    if (m.confidence >= 0.6) return 'bg-[var(--warn-soft)] text-[var(--warn)]';
    return 'bg-[var(--neg-soft)] text-[var(--neg)]';
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[var(--ink)]">
            Ingestion Wizard &amp; Kalkulator Derivasi BPS
          </h1>
          <p className="text-xs text-[var(--ink-3)] mt-0.5">
            Validasi Magic Bytes, unpivot tabel wide BPS, fuzzy column mapper, dan audit skor kesehatan 0–100 sebelum commit.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--pos-soft)] text-[var(--pos)]">
          <ShieldCheck className="w-3.5 h-3.5" /> 100% Lokal di Browser
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('wizard')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'wizard' ? 'btn-primary' : 'btn-secondary'
          }`}
        >
          <Upload className="w-3.5 h-3.5" /> Unggah &amp; Audit File (.xlsx / .csv)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('eksternal')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'eksternal' ? 'btn-primary' : 'btn-secondary'
          }`}
        >
          <Globe className="w-3.5 h-3.5" /> Ambil Data Luar (World Bank · BPS · URL)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('kalkulator')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'kalkulator' ? 'btn-primary' : 'btn-secondary'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" /> Kalkulator Derivasi ADHB/ADHK (6 Metode)
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl p-3.5 bg-[var(--neg-soft)] text-[var(--neg)] text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {commitMsg && (
        <div
          aria-live="polite"
          className="rounded-xl p-3.5 bg-[var(--pos-soft)] text-[var(--pos)] text-xs font-semibold flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {commitMsg}
          </span>
          <button type="button" onClick={() => store.setRoute('overview')} className="underline font-bold">
            Buka Makro →
          </button>
        </div>
      )}

      {subTab === 'wizard' && (
        <div className="space-y-5">
          <label className="card p-8 border-2 border-dashed border-[var(--adhb)]/30 hover:border-[var(--adhb)] flex flex-col items-center justify-center text-center cursor-pointer space-y-2">
            <Upload className="w-8 h-8 text-[var(--adhb)]" />
            <div className="text-sm font-bold text-[var(--ink)]">
              {busy ? 'Memvalidasi & menganalisis file...' : 'Pilih file Excel (.xlsx) atau CSV (maks. 10 MB)'}
            </div>
            <p className="text-xs text-[var(--ink-3)] max-w-lg">
              Mendukung tabel panjang maupun tabel wide BPS (kolom 2021, 2022*, 2023**). File diperiksa dengan Magic Bytes Guard dan tidak pernah diunggah ke server.
            </p>
            <input type="file" accept=".xlsx,.csv" onChange={handleUpload} className="hidden" />
          </label>

          {analysis && (
            <div className="card p-5 space-y-5" aria-live="polite">
              {/* Audit Health Score Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div>
                  <div className="text-xs text-[var(--ink-3)]">File: {fileName} · {analysis.formatTabel}</div>
                  <h2 className="text-base font-bold text-[var(--ink)]">
                    Hasil Audit Kualitas Data — Metode: {METODE_DERIVASI_META[analysis.metode].label}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-[var(--ink-3)]">Skor Kesehatan</div>
                    <div className="font-num text-2xl font-extrabold text-[var(--ink)]">
                      {analysis.audit.score}/100
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      analysis.audit.kategori === 'Baik'
                        ? 'bg-[var(--pos-soft)] text-[var(--pos)]'
                        : analysis.audit.kategori === 'Perlu Tinjauan'
                          ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                          : 'bg-[var(--neg-soft)] text-[var(--neg)]'
                    }`}
                  >
                    {analysis.audit.kategori}
                  </span>
                </div>
              </div>

              {/* Metadata inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Nama Wilayah</span>
                  <input value={wilayahNama} onChange={(e) => setWilayahNama(e.target.value)} className="input-field w-full" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Kode BPS</span>
                  <input value={kodeBps} onChange={(e) => setKodeBps(e.target.value)} className="input-field w-full font-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Tingkat</span>
                  <select value={tingkat} onChange={(e) => setTingkat(e.target.value as TingkatWilayah)} className="input-field w-full">
                    {(['KABUPATEN', 'KOTA', 'PROVINSI', 'NASIONAL', 'LAINNYA'] as TingkatWilayah[]).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Satuan Nilai Asli</span>
                  <select value={satuan} onChange={(e) => setSatuan(e.target.value as SatuanCode)} className="input-field w-full">
                    {(Object.keys(SATUAN_LABEL) as SatuanCode[]).map((s) => (
                      <option key={s} value={s}>{SATUAN_LABEL[s]}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Audit summary stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-num">
                <div className="rounded-xl p-3 bg-[var(--surface-2)]">
                  <div className="font-sans text-[var(--ink-3)]">Baris Bersih</div>
                  <div className="text-lg font-bold text-[var(--pos)]">{analysis.clean.length}</div>
                </div>
                <div className="rounded-xl p-3 bg-[var(--surface-2)]">
                  <div className="font-sans text-[var(--ink-3)]">Disaring (Rekap/Invalid)</div>
                  <div className="text-lg font-bold text-[var(--warn)]">{analysis.dropped.length}</div>
                </div>
                <div className="rounded-xl p-3 bg-[var(--surface-2)]">
                  <div className="font-sans text-[var(--ink-3)]">Belum Terpetakan</div>
                  <div className="text-lg font-bold text-[var(--neg)]">{analysis.unclassified.length}</div>
                </div>
                <div className="rounded-xl p-3 bg-[var(--surface-2)]">
                  <div className="font-sans text-[var(--ink-3)]">Tahun Dasar</div>
                  <div className="text-lg font-bold text-[var(--ink)]">{analysis.tahunDasar}</div>
                </div>
              </div>

              {/* Fuzzy Mapping badges */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink)]">Pemetaan Kolom Terdeteksi (Fuzzy Mapper)</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      placeholder="Nama preset..."
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      className="input-field text-xs py-1"
                    />
                    <button type="button" onClick={handleSavePreset} className="btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1">
                      <Save className="w-3 h-3" /> Simpan Preset
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(analysis.mappingDetails)
                    .filter((d) => d.column)
                    .map((d) => (
                      <span key={d.field} className={`px-2 py-1 rounded-lg text-[11px] font-num ${badgeForConf(d)}`}>
                        {d.field} ← {d.column} ({Math.round(d.confidence * 100)}%)
                      </span>
                    ))}
                </div>
              </div>

              {/* Warnings */}
              {analysis.audit.warnings.length > 0 && (
                <div className="rounded-xl p-3.5 bg-[var(--warn-soft)] text-xs space-y-1">
                  <div className="font-bold text-[var(--warn)] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Temuan Audit
                  </div>
                  {analysis.audit.warnings.map((w, i) => (
                    <div key={i} className="text-[var(--ink-2)]">• {w}</div>
                  ))}
                </div>
              )}

              {analysis.audit.score < 60 && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--neg)]">
                  <input
                    type="checkbox"
                    checked={confirmLowScore}
                    onChange={(e) => setConfirmLowScore(e.target.checked)}
                  />
                  Saya sudah meninjau temuan audit (skor &lt; 60) dan tetap ingin menyimpan ke database lokal.
                </label>
              )}

              <button
                type="button"
                disabled={busy || analysis.clean.length === 0 || (analysis.audit.score < 60 && !confirmLowScore)}
                onClick={handleCommit}
                className="btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" /> Commit Transaksional ke IndexedDB Lokal
              </button>
            </div>
          )}

          {/* Presets & Templates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--ink)]">Template CSV</div>
              <div className="space-y-1.5">
                {(
                  [
                    ['long_lengkap', 'Format Panjang (ADHB + ADHK)'],
                    ['wide_bps', 'Format Wide BPS (Tahun sebagai kolom)'],
                    ['raw_produksi_harga', 'Format Mentah (Volume × Harga)'],
                  ] as const
                ).map(([j, lbl]) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => {
                      const csv = rowsToSafeCsv(buatTemplateCsv(j));
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
                      a.download = `template_${j}.csv`;
                      a.click();
                    }}
                    className="btn-secondary w-full px-3 py-2 text-xs flex items-center justify-between"
                  >
                    <span>{lbl}</span>
                    <FileDown className="w-3.5 h-3.5 text-[var(--adhb)]" />
                  </button>
                ))}
              </div>
            </div>

            <div className="card p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--ink)]">Preset Pemetaan Tersimpan ({presets.length})</div>
              {presets.length === 0 ? (
                <p className="text-xs text-[var(--ink-3)]">Belum ada preset tersimpan.</p>
              ) : (
                <ul className="space-y-1 text-xs text-[var(--ink-2)]">
                  {presets.map((p) => (
                    <li key={p.id} className="p-2 rounded bg-[var(--surface-2)] font-medium">
                      {p.nama_preset}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'eksternal' && (
        <div className="card p-5 space-y-4">
          <div className="rounded-xl p-3 bg-[var(--surface-2)] text-xs text-[var(--ink-2)] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--pos)] shrink-0 mt-0.5" />
            <span>
              <strong>Mode Opt-In Data Publik:</strong> Hanya mengirim permintaan baca (GET) ke API publik saat Anda menekan tombol. File lokal yang Anda unggah di perangkat <strong>tidak pernah dikirim ke mana pun</strong>.
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['wb', '1. World Bank Open Data (Gratis, Tanpa API Key)'],
                ['bps', '2. BPS WebAPI Resmi (Cari & Tarik Variabel)'],
                ['url', '3. Tautan URL Publik (CSV / Excel)'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setExtSource(id);
                  setErrorMsg('');
                  setCommitMsg('');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  extSource === id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {extSource === 'wb' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Kode Negara ISO-3 (mis. IDN, MYS, SGP)</span>
                  <input value={wbCountry} onChange={(e) => setWbCountry(e.target.value)} className="input-field w-full font-num uppercase" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Tahun Mulai</span>
                  <input type="number" value={wbStart} onChange={(e) => setWbStart(Number(e.target.value))} className="input-field w-full font-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Tahun Akhir</span>
                  <input type="number" value={wbEnd} onChange={(e) => setWbEnd(Number(e.target.value))} className="input-field w-full font-num" />
                </label>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg('');
                  setCommitMsg('');
                  try {
                    const res = await ambilDataWorldBank(wbCountry, wbStart, wbEnd);
                    const c = await commitPdrbBatch({
                      wilayah: { kode_bps: res.kodeBps, nama_wilayah: res.wilayah, tingkat: 'NASIONAL', is_sintetis: false },
                      rows: res.clean,
                      sumber: res.sumber,
                      catatanSnapshot: res.catatan,
                    });
                    store.setWilayahId(c.wilayahId);
                    const yrs = Array.from(new Set(res.clean.map((r) => r.tahun))).sort((a, b) => a - b);
                    if (yrs.length > 0) store.setTahun(yrs[yrs.length - 1]!);
                    store.bumpDataVersion();
                    setCommitMsg(`Berhasil menarik ${res.clean.length} baris dari World Bank (${wbCountry.toUpperCase()}) ke IndexedDB lokal.`);
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : String(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Globe className="w-3.5 h-3.5" /> {busy ? 'Mengambil dari World Bank...' : 'Tarik Data World Bank ke Lokal'}
              </button>
            </div>
          )}

          {extSource === 'bps' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">API Key BPS WebAPI (disimpan hanya di RAM)</span>
                  <input type="password" value={bpsKey} onChange={(e) => setBpsKey(e.target.value)} placeholder="Masukkan API Key BPS..." className="input-field w-full font-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Kode Domain BPS (0000 / 3200 / 3214)</span>
                  <input value={bpsDomain} onChange={(e) => setBpsDomain(e.target.value)} className="input-field w-full font-num" />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--ink-3)]">Kata Kunci Tabel</span>
                  <input value={bpsKeyword} onChange={(e) => setBpsKeyword(e.target.value)} className="input-field w-full" />
                </label>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg('');
                  try {
                    const list = await cariVariabelBps(bpsKey, bpsDomain, bpsKeyword);
                    setBpsVars(list);
                    if (list.length === 0) setErrorMsg('Tidak ditemukan variabel yang cocok pada domain tersebut.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : String(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" /> {busy ? 'Mencari di BPS WebAPI...' : 'Cari Variabel BPS'}
              </button>

              {bpsVars.length > 0 && (
                <div className="max-h-72 overflow-y-auto space-y-2 pt-2 border-t border-[var(--border)]">
                  {bpsVars.slice(0, 25).map((v) => (
                    <div key={v.var_id} className="p-3 rounded-xl bg-[var(--surface-2)] flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[var(--ink)]">{v.title}</div>
                        <div className="text-[11px] text-[var(--ink-3)] font-num">
                          var_id: {v.var_id} · {v.unit || '—'} · update: {v.last_update || '—'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setErrorMsg('');
                          setCommitMsg('');
                          try {
                            const res = await ambilDataBpsVar(bpsKey, bpsDomain, v.var_id);
                            const c = await commitPdrbBatch({
                              wilayah: { kode_bps: res.kodeBps, nama_wilayah: res.wilayah, tingkat: 'KABUPATEN', is_sintetis: false },
                              rows: res.clean,
                              sumber: res.sumber,
                              catatanSnapshot: res.catatan,
                            });
                            store.setWilayahId(c.wilayahId);
                            const yrs = Array.from(new Set(res.clean.map((r) => r.tahun))).sort((a, b) => a - b);
                            if (yrs.length > 0) store.setTahun(yrs[yrs.length - 1]!);
                            store.bumpDataVersion();
                            setCommitMsg(`Berhasil menarik ${res.clean.length} baris dari BPS (${v.title}). ${res.catatan}`);
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : String(err));
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="btn-secondary px-3 py-1.5 text-xs font-semibold shrink-0"
                      >
                        Tarik Data
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {extSource === 'url' && (
            <div className="space-y-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-[var(--ink-3)]">Tautan Langsung File Publik (.csv / .xlsx — mis. Satu Data / GitHub Raw)</span>
                <input
                  value={pubUrl}
                  onChange={(e) => setPubUrl(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/.../data_pdrb.csv"
                  className="input-field w-full font-num"
                />
              </label>
              <button
                type="button"
                disabled={busy || !pubUrl.trim()}
                onClick={async () => {
                  setBusy(true);
                  setErrorMsg('');
                  setCommitMsg('');
                  try {
                    const { analysis: a, fileName: fn } = await ambilDariUrlPublik(pubUrl);
                    setFileName(fn);
                    setAnalysis(a);
                    setWilayahNama(a.wilayahAuto);
                    setSatuan(a.satuan);
                    setSubTab('wizard');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : String(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Globe className="w-3.5 h-3.5" /> {busy ? 'Mengunduh & Menganalisis...' : 'Unduh & Audit di Wizard'}
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'kalkulator' && (
        <div className="card p-5 space-y-4">
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[var(--ink-2)]">Metode Derivasi BPS</span>
            <select
              value={calcMode}
              onChange={(e) => setCalcMode(e.target.value as KalkMetode)}
              className="input-field w-full text-xs font-semibold"
            >
              <option value="revaluasi">1. Produksi — Revaluasi (Q × P_t &amp; Q × P_0)</option>
              <option value="deflasi">2. Deflasi dari ADHB (ADHB ÷ Indeks × 100)</option>
              <option value="reflasi">3. Reflasi dari ADHK (ADHK × Indeks ÷ 100)</option>
              <option value="ekstrapolasi">4. Ekstrapolasi Volume (ADHK_0 × Indeks Produksi ÷ 100)</option>
              <option value="ntb">5. Nilai Tambah Bruto (Output − Konsumsi Antara)</option>
              <option value="biaya">6. Pendekatan Biaya (Upah + Surplus + Penyusutan + Pajak)</option>
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {(
              ({
                revaluasi: [
                  ['volume', 'Volume (Q_t)'],
                  ['harga_berlaku', 'Harga Berlaku (P_t)'],
                  ['harga_dasar', 'Harga Tahun Dasar (P_0)'],
                  ['rasio_ntb', 'Rasio NTB (0–1)'],
                ],
                deflasi: [
                  ['adhb', 'ADHB'],
                  ['indeks_harga', 'Indeks Harga (TD=100)'],
                ],
                reflasi: [
                  ['adhk', 'ADHK'],
                  ['indeks_harga', 'Indeks Harga / IHI (TD=100)'],
                ],
                ekstrapolasi: [
                  ['adhk_basis', 'ADHK Tahun Dasar'],
                  ['indeks_produksi', 'Indeks Produksi'],
                  ['indeks_harga', 'Indeks Harga'],
                ],
                ntb: [
                  ['output_adhb', 'Output ADHB'],
                  ['konsumsi_antara_adhb', 'Konsumsi Antara ADHB'],
                  ['indeks_harga', 'Indeks Harga Deflator'],
                ],
                biaya: [
                  ['belanja_pegawai', 'Belanja Pegawai'],
                  ['surplus_usaha', 'Surplus Usaha'],
                  ['penyusutan', 'Penyusutan'],
                  ['pajak_neto', 'Pajak Neto'],
                  ['indeks_harga', 'Indeks Harga Deflator'],
                ],
              } as Record<KalkMetode, Array<[string, string]>>)[calcMode]
            ).map(([key, lbl]) => (
              <label key={key} className="space-y-1">
                <span className="text-[var(--ink-3)]">{lbl}</span>
                <input
                  type="number"
                  step={key === 'rasio_ntb' ? '0.01' : 'any'}
                  value={cParams[key] ?? 0}
                  onChange={(e) => setCParams((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  className="input-field w-full font-num"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl p-4 bg-[var(--surface-2)] font-num">
            <div>
              <div className="font-sans text-[11px] text-[var(--ink-3)]">ADHB Terhitung</div>
              <div className="text-lg font-bold text-[var(--adhb)]">{formatAngkaId(calcOut.adhb, 2)}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-[var(--ink-3)]">ADHK Terhitung</div>
              <div className="text-lg font-bold text-[var(--adhk)]">{formatAngkaId(calcOut.adhk, 2)}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-[var(--ink-3)]">IHI Implisit</div>
              <div className="text-lg font-bold text-[var(--ink)]">{formatAngkaId(calcOut.ihi, 2)}</div>
            </div>
          </div>

          <div className="space-y-1 text-xs font-num text-[var(--ink-2)]">
            {calcOut.langkah.map((l, i) => (
              <div key={i}>• {l}</div>
            ))}
          </div>
          <p className="text-xs text-[var(--ink-3)]">{calcOut.catatan}</p>
        </div>
      )}
    </div>
  );
}

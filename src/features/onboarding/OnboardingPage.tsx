import { useState } from 'react';
import { Database, Upload, FileDown, ShieldCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import { seedDemoData } from '../../db/seedDemo';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { buatTemplateCsv } from '../../core/ingestion';
import { rowsToSafeCsv } from '../../core/export';
import dirtySampleCsv from '../../tests/fixtures/dirty_sample.csv?raw';

function downloadCsvString(csv: string, filename: string) {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OnboardingPage() {
  const store = useWorkspaceStore();
  const [loading, setLoading] = useState(false);

  const handleLoadSample = async () => {
    setLoading(true);
    try {
      const { purwakartaId } = await seedDemoData();
      store.setWilayahId(purwakartaId);
      store.setTahun(2024);
      store.bumpDataVersion();
      store.setRoute('overview');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 space-y-8">
      <section className="card p-6 sm:p-10 space-y-5 border-t-4 border-t-[#1E3A8A]">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--pos-soft)] text-[var(--pos)]">
          <ShieldCheck className="w-3.5 h-3.5" /> 100% Client-Side • IndexedDB Lokal • 0 Byte ke Server
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink)]">
          PDRB-Numerik v2
        </h1>
        <p className="text-sm sm:text-base text-[var(--ink-2)] max-w-2xl leading-relaxed">
          Platform analitik, audit kualitas data, dan pemodelan numerik PDRB Lapangan Usaha berbasis standar BPS (17 kategori KBLI 2009 &amp; 66 subsektor). Seluruh proses berjalan lokal di browser perangkat Anda.
        </p>

        {/* 3-step guide */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {[
            ['01', 'Unggah / Muat Sampel', 'Terima Excel/CSV format panjang maupun wide BPS, atau muat data sintetis Purwakarta & Jabar.'],
            ['02', 'Audit Kualitas', 'Deteksi baris TOTAL/rekap, cek tahun dasar, skor kesehatan 0–100, dan simpan versi non-destruktif.'],
            ['03', 'Analisis & Ekspor', 'Jelajahi 17 sektor, Formula Inspector KaTeX, Numerical Lab, LQ/Klassen/Shift-Share, hingga Excel 6 sheet berumus.'],
          ].map(([num, title, desc]) => (
            <div key={num} className="rounded-xl p-4 bg-[var(--surface-2)] space-y-1">
              <div className="font-num text-xs font-bold text-[var(--adhb)]">{num}</div>
              <div className="text-sm font-bold text-[var(--ink)]">{title}</div>
              <p className="text-xs text-[var(--ink-2)] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Primary Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleLoadSample}
            className="btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Database className="w-4 h-4" />
            {loading ? 'Memuat data sampel...' : 'Muat Data Sampel Purwakarta & Jabar'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => store.setRoute('input')}
            className="btn-secondary px-4 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4 text-[var(--adhb)]" />
            Unggah File Excel / CSV
          </button>

          <button
            type="button"
            onClick={() => downloadCsvString(dirtySampleCsv, 'contoh_file_kotor_pdrb.csv')}
            className="btn-secondary px-4 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-[var(--warn)]" />
            Unduh File Kotor (Uji Audit)
          </button>
        </div>
      </section>

      {/* 3 CSV Templates */}
      <section className="card p-5 space-y-3">
        <div className="text-sm font-bold text-[var(--ink)]">Unduh Template CSV Siap Pakai</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              ['long_lengkap', 'Template Panjang (ADHB + ADHK)'],
              ['wide_bps', 'Template Wide BPS (Tahun di kolom)'],
              ['raw_produksi_harga', 'Template Data Mentah (Volume × Harga)'],
            ] as const
          ).map(([jenis, lbl]) => (
            <button
              key={jenis}
              type="button"
              onClick={() => downloadCsvString(rowsToSafeCsv(buatTemplateCsv(jenis)), `template_${jenis}.csv`)}
              className="btn-secondary p-3 text-xs text-left flex items-center justify-between gap-2"
            >
              <span>{lbl}</span>
              <FileDown className="w-4 h-4 text-[var(--adhb)] shrink-0" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

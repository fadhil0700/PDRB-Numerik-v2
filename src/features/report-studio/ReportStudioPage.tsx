import { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, Download } from 'lucide-react';
import {
  bangunTabelLampiranBps,
  buildWorkbook6Sheets,
  rowsToSafeCsv,
  workbookToBlob,
} from '../../core/export';
import { buatNarasiBrs } from '../../core/narrative';
import { formatAngkaId, formatNilaiSkala, formatPersenId } from '../../core/constants/units';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { HierarchicalCalcResult, SatuanCode } from '../../core/types/domain';

export function ReportStudioPage({
  wilayahNama,
  isSintetis,
  calc,
  satuanIn,
  satuanOut,
  tahunFokus,
}: {
  wilayahNama: string;
  isSintetis: boolean;
  calc: HierarchicalCalcResult;
  satuanIn: SatuanCode;
  satuanOut: SatuanCode;
  tahunFokus: number;
}) {
  const store = useWorkspaceStore();
  const [lampKind, setLampKind] = useState<'adhb' | 'adhk' | 'distribusi' | 'laju_adhk' | 'ihi'>('adhb');
  const [busy, setBusy] = useState(false);

  const lampiran = useMemo(
    () => bangunTabelLampiranBps(calc, lampKind, satuanIn, satuanOut),
    [calc, lampKind, satuanIn, satuanOut]
  );

  const brsParagraphs = useMemo(
    () =>
      buatNarasiBrs(calc.total, calc.sektor, {
        tahunFokus,
        wilayah: wilayahNama,
        satuanIn,
        satuanOut,
        desimal: store.desimal,
        isSintetis,
      }),
    [calc, tahunFokus, wilayahNama, satuanIn, satuanOut, store.desimal, isSintetis]
  );

  const totNow = calc.total.find((t) => t.tahun === tahunFokus);

  const handleDownloadExcel = async () => {
    setBusy(true);
    try {
      const wb = await buildWorkbook6Sheets({
        wilayah: wilayahNama,
        calc,
        satuanIn,
        satuanOut,
        isSintetis,
      });
      const blob = await workbookToBlob(wb);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = wilayahNama.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      a.download = `Laporan_PDRB_${slug}_${tahunFokus}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCsv = () => {
    const csv = rowsToSafeCsv(calc.sub as unknown as Array<Record<string, unknown>>);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `pdrb_bersih_${wilayahNama.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-extrabold text-[var(--ink)]">Report Studio — Excel Berumus &amp; BRS Cetak</h1>
          <p className="text-xs text-[var(--ink-3)]">
            Workbook 6 sheet berumus aktif (Ringkasan_Makro, Data_Bersih, Pangsa_ADHB, Pertumbuhan_SoG, Deflator_Implisit, Lampiran_Tabel_BPS) disusun 100% lokal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadExcel}
            className="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {busy ? 'Menyusun Excel...' : 'Unduh Excel 6 Sheet (.xlsx)'}
          </button>
          <button type="button" onClick={handleDownloadCsv} className="btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Data Bersih (.csv)
          </button>
          <button type="button" onClick={() => window.print()} className="btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
            <Printer className="w-4 h-4" /> Cetak Ringkasan BRS (A4)
          </button>
        </div>
      </div>

      {/* Printable BRS Summary */}
      <article className="card p-6 space-y-4 print-avoid-break">
        <div className="border-b border-[var(--border-strong)] pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--adhb)]">
              Berita Resmi Statistik (Ringkasan Eksekutif Deterministik)
            </div>
            <h2 className="text-lg font-extrabold text-[var(--ink)]">
              Pertumbuhan Ekonomi {wilayahNama} Tahun {tahunFokus}
            </h2>
          </div>
          {isSintetis && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--warn-soft)] text-[var(--warn)]">
              Data Sintetis — Bukan Angka Resmi BPS
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-num text-xs">
          <div className="rounded-xl p-3 bg-[var(--surface-2)]">
            <div className="font-sans text-[var(--ink-3)]">PDRB ADHB</div>
            <div className="text-base font-bold">{formatNilaiSkala(totNow?.total_adhb, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="rounded-xl p-3 bg-[var(--surface-2)]">
            <div className="font-sans text-[var(--ink-3)]">PDRB ADHK</div>
            <div className="text-base font-bold">{formatNilaiSkala(totNow?.total_adhk, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="rounded-xl p-3 bg-[var(--surface-2)]">
            <div className="font-sans text-[var(--ink-3)]">YoY Riil</div>
            <div className="text-base font-bold">{formatPersenId(totNow?.yoy_adhk_pct, 2)}</div>
          </div>
          <div className="rounded-xl p-3 bg-[var(--surface-2)]">
            <div className="font-sans text-[var(--ink-3)]">Inflasi Implisit</div>
            <div className="text-base font-bold">{formatPersenId(totNow?.laju_ihi_pct, 2)}</div>
          </div>
        </div>

        <div className="space-y-2.5 text-sm leading-relaxed text-[var(--ink-2)]">
          {brsParagraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </article>

      {/* Live BPS Appendix Preview */}
      <section className="card p-5 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <h2 className="text-sm font-bold text-[var(--ink)]">Pratinjau Lampiran Tabel BPS</h2>
          <select
            value={lampKind}
            onChange={(e) => setLampKind(e.target.value as typeof lampKind)}
            className="input-field text-xs font-semibold"
          >
            <option value="adhb">Tabel 1 · PDRB ADHB</option>
            <option value="adhk">Tabel 2 · PDRB ADHK</option>
            <option value="distribusi">Tabel 3 · Distribusi Persentase (%)</option>
            <option value="laju_adhk">Tabel 4 · Laju Pertumbuhan ADHK (%)</option>
            <option value="ihi">Tabel 6 · Indeks Harga Implisit (IHI)</option>
          </select>
        </div>

        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-[#A9D08E] text-[#111827] font-bold">
              {lampiran.headers.map((h, i) => (
                <th key={h} className={`py-2 px-3 ${i >= 2 ? 'text-right font-num' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lampiran.rows.map((r, i) => {
              const isTot = i === lampiran.rows.length - 1;
              return (
                <tr
                  key={i}
                  className={
                    isTot
                      ? 'bg-[#A9D08E]/80 text-[#111827] font-bold'
                      : i % 2 === 0
                        ? 'bg-[var(--surface-2)]/60'
                        : ''
                  }
                >
                  <td className="py-1.5 px-3 font-num">{r.Kategori}</td>
                  <td className="py-1.5 px-3">{r['Lapangan Usaha']}</td>
                  {lampiran.tahunHeaders.map((h) => {
                    const v = r[h];
                    return (
                      <td key={h} className="py-1.5 px-3 text-right font-num">
                        {typeof v === 'number' ? formatAngkaId(v, store.desimal) : '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="text-[11px] italic text-[var(--ink-3)]">
          * Angka sementara · ** Angka sangat sementara
        </div>
      </section>
    </div>
  );
}

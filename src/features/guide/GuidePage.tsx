import { useState } from 'react';
import { Search } from 'lucide-react';
import { SEKTOR_MASTER, SUBSEKTORS_BY_SEKTOR } from '../../core/catalog';
import { KatexFormula } from '../../components/metrics/FormulaInspector';

const KAMUS = [
  ['ADHB (Atas Dasar Harga Berlaku)', 'Nilai tambah barang & jasa pada harga pasar tahun berjalan. Dipakai untuk melihat skala nominal ekonomi dan menghitung Pangsa (%).'],
  ['ADHK (Atas Dasar Harga Konstan)', 'Nilai tambah dengan harga dikunci pada tahun dasar tetap (2010). Bebas inflasi; wajib dipakai untuk menghitung pertumbuhan riil (YoY, QtQ, CtC) dan SoG.'],
  ['YoY / QtQ / CtC', 'YoY membandingkan periode sama tahun sebelumnya; QtQ antar-triwulan berurutan; CtC kumulatif triwulan 1..q dibanding tahun sebelumnya (hanya untuk data triwulanan).'],
  ['SoG (Source of Growth, pp)', 'Andil masing-masing sektor dalam poin persentase. Penjumlahan SoG 17 sektor selalu sama dengan YoY total PDRB.'],
  ['IHI & Inflasi Implisit', 'IHI = (ADHB / ADHK) × 100 mencerminkan perubahan harga rata-rata dibanding tahun dasar; perubahan tahunannya adalah inflasi implisit.'],
  ['HHI (Herfindahl-Hirschman Index)', 'Indeks konsentrasi struktur sektoral: < 0,15 terdiversifikasi, 0,15–0,25 moderat, > 0,25 sangat terkonsentrasi.'],
  ['LQ, Klassen & Shift-Share', 'Analisis regional untuk memetakan sektor Basis (LQ > 1), 4 kuadran pertumbuhan vs pangsa, dan dekomposisi pertumbuhan N_i + M_i + C_i.'],
];

const RUMUS: Array<[string, string]> = [
  ['Pangsa ADHB (%)', String.raw`s_{i,t} = \frac{\text{ADHB}_{i,t}}{\text{ADHB}_{\text{Total},t}} \times 100\%`],
  ['Pertumbuhan Riil YoY (%)', String.raw`g^{\text{YoY}}_{i,t} = \left(\frac{\text{ADHK}_{i,t}}{\text{ADHK}_{i,t-1}} - 1\right) \times 100\%`],
  ['Sumber Pertumbuhan (SoG, pp)', String.raw`\text{SoG}_{i,t} = \frac{\text{ADHK}_{i,t} - \text{ADHK}_{i,t-1}}{\text{ADHK}_{\text{Total},t-1}} \times 100`],
  ['Indeks Harga Implisit (IHI)', String.raw`\text{IHI}_{i,t} = \frac{\text{ADHB}_{i,t}}{\text{ADHK}_{i,t}} \times 100`],
  ['Indeks Konsentrasi HHI', String.raw`\text{HHI}_t = \sum_{i=1}^{17} \left(\frac{s_{i,t}}{100}\right)^2`],
  ['Location Quotient (LQ)', String.raw`\text{LQ}_i = \frac{E_{i,d}/E_{\text{Total},d}}{E_{i,r}/E_{\text{Total},r}}`],
];

export function GuidePage() {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const filteredSektor = SEKTOR_MASTER.filter(
    (s) =>
      !q ||
      s.kode.toLowerCase().includes(q) ||
      s.nama.toLowerCase().includes(q) ||
      s.ruang_lingkup.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <section className="card p-6 space-y-2 border-t-4 border-t-[#1E3A8A]">
        <h1 className="text-2xl font-extrabold text-[var(--ink)]">
          Panduan, Kamus Istilah &amp; Metodologi KBLI 2009
        </h1>
        <p className="text-xs sm:text-sm text-[var(--ink-2)]">
          Referensi standar BPS untuk membaca indikator PDRB Lapangan Usaha, rumus matematis, serta ruang lingkup 17 kategori (A–L, M,N, O, P, Q, R,S,T,U).
        </p>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--ink)]">Kamus Istilah Inti</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {KAMUS.map(([term, desc]) => (
            <div key={term} className="rounded-xl p-3.5 bg-[var(--surface-2)] space-y-1">
              <div className="text-xs font-bold text-[var(--adhb)]">{term}</div>
              <p className="text-xs text-[var(--ink-2)] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--ink)]">Rumus Baku Akuntansi PDRB (KaTeX)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {RUMUS.map(([judul, latex]) => (
            <div key={judul} className="rounded-xl p-3.5 border border-[var(--border)] space-y-1.5">
              <div className="text-xs font-bold text-[var(--ink)]">{judul}</div>
              <KatexFormula latex={latex} />
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--ink)]">Katalog Metodologi 17 Sektor KBLI 2009</h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              placeholder="Cari sektor atau ruang lingkup..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9 text-xs w-64"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredSektor.map((s) => (
            <details key={s.kode} className="rounded-xl p-3.5 bg-[var(--surface-2)]">
              <summary className="cursor-pointer text-xs font-bold text-[var(--ink)] flex items-center justify-between">
                <span>
                  <span className="font-num text-[var(--adhb)] mr-2">{s.kode}</span>
                  {s.nama} ({s.kelompok})
                </span>
                <span className="text-[11px] font-normal text-[var(--ink-3)]">
                  {(SUBSEKTORS_BY_SEKTOR[s.kode] ?? []).length} subsektor
                </span>
              </summary>
              <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] text-xs text-[var(--ink-2)] space-y-1">
                <div><strong>Ruang Lingkup:</strong> {s.ruang_lingkup}</div>
                <div><strong>Pendekatan:</strong> {s.pendekatan} · <strong>Metode ADHK:</strong> {s.metode_adhk}</div>
                <div><strong>Sumber Data:</strong> {s.sumber_data}</div>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

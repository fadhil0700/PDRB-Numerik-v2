import { useMemo, useState } from 'react';
import { ArrowLeft, Award, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { KELOMPOK_URUTAN } from '../../core/catalog';
import { buatNarasiSektor } from '../../core/narrative';
import {
  faktorKonversi,
  formatAngkaId,
  formatNilaiSkala,
  formatPersenId,
  SATUAN_SINGKAT,
} from '../../core/constants/units';
import { AccessibleChart } from '../../components/charts/AccessibleChart';
import type { HierarchicalCalcResult, SatuanCode } from '../../core/types/domain';

export function SectorsPage({
  calc,
  satuanIn,
  satuanOut,
  tahunFokus,
}: {
  calc: HierarchicalCalcResult;
  satuanIn: SatuanCode;
  satuanOut: SatuanCode;
  tahunFokus: number;
}) {
  const store = useWorkspaceStore();
  const [kelompok, setKelompok] = useState('Semua');
  const [search, setSearch] = useState('');
  const [detailTab, setDetailTab] = useState<'subsektor' | 'diagram' | 'tabel' | 'metodologi' | 'anomali'>('subsektor');

  const sekNow = useMemo(
    () => calc.sektor.filter((s) => s.tahun === tahunFokus),
    [calc.sektor, tahunFokus]
  );

  // Level 2: Detail Subsektor
  if (store.sektorKode && store.subsektorKode) {
    const seri = calc.sub
      .filter((s) => s.kode_sektor === store.sektorKode && s.kode_sub === store.subsektorKode)
      .sort((a, b) => a.tahun - b.tahun);
    const now = seri.find((s) => s.tahun === tahunFokus) ?? seri[seri.length - 1];
    if (!now) return null;
    const nar = buatNarasiSektor(seri, calc.total, {
      kodeSektor: store.sektorKode,
      kodeSub: store.subsektorKode,
      namaEntitas: now.subsektor,
      tahunFokus,
      satuanIn,
      satuanOut,
      desimal: store.desimal,
    });
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => store.selectSektor(store.sektorKode)}
          className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Sektor {store.sektorKode}
        </button>

        <div className="card p-5 space-y-1">
          <div className="text-xs font-num text-[var(--adhb)]">
            {now.kode_sub} · Subsektor dari {now.kode_sektor} ({now.nama_sektor})
          </div>
          <h1 className="text-xl font-extrabold text-[var(--ink)]">{now.subsektor}</h1>
          <p className="text-xs text-[var(--ink-2)]">{nar.metodologi.ruang_lingkup}</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 font-num">
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">ADHB ({tahunFokus})</div>
            <div className="text-lg font-bold text-[var(--adhb)]">{formatNilaiSkala(now.adhb, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">ADHK</div>
            <div className="text-lg font-bold text-[var(--adhk)]">{formatNilaiSkala(now.adhk, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">YoY Riil</div>
            <div className="text-lg font-bold">{formatPersenId(now.yoy_adhk_pct, 2)}</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">Pangsa dalam Sektor</div>
            <div className="text-lg font-bold">{formatAngkaId(now.pangsa_sektor_pct, 2)}%</div>
          </div>
        </div>

        <div className="card p-5 space-y-2 text-xs">
          <h2 className="text-sm font-bold text-[var(--ink)]">Metadata KBLI &amp; Tips Anomali</h2>
          <div><strong>KBLI:</strong> {nar.metodologi.kbli_codes}</div>
          <div><strong>Metode ADHK:</strong> {nar.metodologi.metode_adhk}</div>
          <div><strong>Sumber Data:</strong> {nar.metodologi.sumber_data}</div>
          <div><strong>Tips Anomali:</strong> {nar.metodologi.tips_anomali}</div>
        </div>
      </div>
    );
  }

  // Level 1: Detail Sektor
  if (store.sektorKode) {
    const seri = calc.sektor
      .filter((s) => s.kode_sektor === store.sektorKode)
      .sort((a, b) => a.tahun - b.tahun);
    const now = seri.find((s) => s.tahun === tahunFokus) ?? seri[seri.length - 1];
    const subNow = calc.sub
      .filter((s) => s.kode_sektor === store.sektorKode && s.tahun === tahunFokus)
      .sort((a, b) => b.adhb - a.adhb);
    if (!now) return null;

    const nar = buatNarasiSektor(seri, calc.total, {
      kodeSektor: store.sektorKode,
      namaEntitas: now.nama_sektor,
      tahunFokus,
      satuanIn,
      satuanOut,
      desimal: store.desimal,
    });
    const factor = faktorKonversi(satuanIn, satuanOut);
    const unitS = SATUAN_SINGKAT[satuanOut];

    const chartOpt = {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, left: 0 },
      grid: { top: 44, left: 16, right: 16, bottom: 16, containLabel: true },
      xAxis: { type: 'category', data: seri.map((r) => String(r.tahun)) },
      yAxis: { type: 'value', name: unitS },
      series: [
        { name: 'ADHB', type: 'line', smooth: 0.25, data: seri.map((r) => Number((r.adhb * factor).toFixed(store.desimal))) },
        { name: 'ADHK', type: 'line', smooth: 0.25, lineStyle: { type: 'dashed' }, data: seri.map((r) => (r.adhk !== null ? Number((r.adhk * factor).toFixed(store.desimal)) : null)) },
      ],
    };

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => store.selectSektor(null)}
          className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Grid 17 Sektor
        </button>

        <div className="card p-5 space-y-1.5 border-l-4 border-l-[#1E3A8A]">
          <div className="text-xs font-num font-bold text-[var(--adhb)]">
            Sektor {now.kode_sektor} · {now.kelompok_makro} · {now.jml_subsektor} subsektor
          </div>
          <h1 className="text-xl font-extrabold text-[var(--ink)]">{now.nama_sektor}</h1>
          <p className="text-xs text-[var(--ink-2)]">{nar.metodologi.ruang_lingkup}</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 font-num">
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">ADHB ({tahunFokus})</div>
            <div className="text-lg font-bold text-[var(--adhb)]">{formatNilaiSkala(now.adhb, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">ADHK</div>
            <div className="text-lg font-bold text-[var(--adhk)]">{formatNilaiSkala(now.adhk, satuanIn, satuanOut, store.desimal)}</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">Pangsa / SoG</div>
            <div className="text-lg font-bold">{formatAngkaId(now.pangsa_adhb_pct, 2)}% / {formatAngkaId(now.sumber_pertumbuhan_pp, 2, true)} pp</div>
          </div>
          <div className="card p-4">
            <div className="font-sans text-xs text-[var(--ink-3)]">YoY Riil / IHI</div>
            <div className="text-lg font-bold">{formatPersenId(now.yoy_adhk_pct, 2)} · {formatAngkaId(now.ihi, 2)}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['subsektor', `Subsektor (${subNow.length})`],
              ['diagram', 'Diagram'],
              ['tabel', 'Tabel'],
              ['metodologi', 'Metodologi BPS'],
              ['anomali', `Anomali & Narasi (${nar.anomali.length})`],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDetailTab(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                detailTab === id ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {detailTab === 'subsektor' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {subNow.map((sub) => (
              <button
                key={sub.kode_sub + sub.subsektor}
                type="button"
                onClick={() => store.selectSubsektor(store.sektorKode!, sub.kode_sub)}
                className="card p-4 text-left hover:border-[var(--adhb)] transition-colors space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--ink)]">{sub.subsektor}</span>
                  <span className="font-num text-xs font-semibold text-[var(--pos)]">
                    {formatPersenId(sub.yoy_adhk_pct, 2)}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-num text-[var(--ink-2)]">
                  <span>{formatNilaiSkala(sub.adhb, satuanIn, satuanOut, store.desimal)}</span>
                  <span>Pangsa sektor: {formatAngkaId(sub.pangsa_sektor_pct, 2)}%</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {detailTab === 'diagram' && (
          <AccessibleChart
            title={`Tren ADHB vs ADHK — Sektor ${now.kode_sektor}`}
            option={chartOpt}
            tableHeaders={['Tahun', 'ADHB', 'ADHK', 'YoY (%)']}
            tableRows={seri.map((r) => [
              r.tahun,
              formatNilaiSkala(r.adhb, satuanIn, satuanOut, store.desimal, false),
              formatNilaiSkala(r.adhk, satuanIn, satuanOut, store.desimal, false),
              formatPersenId(r.yoy_adhk_pct, 2),
            ])}
          />
        )}

        {detailTab === 'tabel' && (
          <div className="card p-4 overflow-x-auto">
            <table className="w-full text-xs text-left font-num">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
                  <th className="py-2 pr-3">Tahun</th>
                  <th className="py-2 pr-3 text-right">ADHB ({unitS})</th>
                  <th className="py-2 pr-3 text-right">ADHK ({unitS})</th>
                  <th className="py-2 pr-3 text-right">Pangsa (%)</th>
                  <th className="py-2 pr-3 text-right">YoY (%)</th>
                  <th className="py-2 pr-3 text-right">SoG (pp)</th>
                  <th className="py-2 text-right">IHI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {[...seri].reverse().map((r) => (
                  <tr key={r.tahun}>
                    <td className="py-2 pr-3 font-bold">{r.tahun}</td>
                    <td className="py-2 pr-3 text-right">{formatNilaiSkala(r.adhb, satuanIn, satuanOut, store.desimal, false)}</td>
                    <td className="py-2 pr-3 text-right">{formatNilaiSkala(r.adhk, satuanIn, satuanOut, store.desimal, false)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.pangsa_adhb_pct, 2)}%</td>
                    <td className="py-2 pr-3 text-right">{formatPersenId(r.yoy_adhk_pct, 2)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.sumber_pertumbuhan_pp, 2, true)}</td>
                    <td className="py-2 text-right">{formatAngkaId(r.ihi, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {detailTab === 'metodologi' && (
          <div className="card p-5 space-y-2.5 text-xs text-[var(--ink-2)]">
            <div><strong className="text-[var(--ink)]">Ruang Lingkup:</strong> {nar.metodologi.ruang_lingkup}</div>
            <div><strong className="text-[var(--ink)]">Pendekatan:</strong> {nar.metodologi.pendekatan}</div>
            <div><strong className="text-[var(--ink)]">Metode ADHK:</strong> {nar.metodologi.metode_adhk}</div>
            <div><strong className="text-[var(--ink)]">Sumber Data:</strong> {nar.metodologi.sumber_data}</div>
          </div>
        )}

        {detailTab === 'anomali' && (
          <div className="space-y-4">
            <div className="card p-5 space-y-2 text-xs">
              <h3 className="text-sm font-bold text-[var(--ink)]">Narasi &amp; Substitusi Angka ({tahunFokus})</h3>
              {nar.fenomena.map((f, i) => (
                <p key={i} className="text-[var(--ink-2)]">• {f}</p>
              ))}
              <div className="pt-2 border-t border-[var(--border)] font-num space-y-1 text-[11px]">
                {nar.perhitungan.map((p, i) => (
                  <div key={i}>{p}</div>
                ))}
              </div>
            </div>

            <div className="card p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[var(--ink)]">Anomali Terdeteksi ({nar.anomali.length})</h3>
              {nar.anomali.length === 0 ? (
                <p className="text-xs text-[var(--pos)]">Tidak ada anomali signifikan pada seri sektor ini.</p>
              ) : (
                nar.anomali.map((a, i) => (
                  <div key={i} className="rounded-xl p-3 bg-[var(--surface-2)] text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          a.tingkat === 'tinggi'
                            ? 'bg-[var(--neg-soft)] text-[var(--neg)]'
                            : a.tingkat === 'sedang'
                              ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                              : 'bg-[var(--adhb-soft)] text-[var(--adhb)]'
                        }`}
                      >
                        {a.tingkat} · {a.tahun}
                      </span>
                      <span className="font-bold text-[var(--ink)]">{a.judul}</span>
                    </div>
                    <p className="text-[var(--ink-2)]">{a.penjelasan}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Level 0: Grid 17 Sektor + Sorotan
  const leader = [...sekNow].sort((a, b) => (b.pangsa_adhb_pct ?? 0) - (a.pangsa_adhb_pct ?? 0))[0];
  const fastest = [...sekNow].filter((s) => s.yoy_adhk_pct !== null).sort((a, b) => (b.yoy_adhk_pct ?? -Infinity) - (a.yoy_adhk_pct ?? -Infinity))[0];
  const deepest = [...sekNow].filter((s) => s.yoy_adhk_pct !== null).sort((a, b) => (a.yoy_adhk_pct ?? Infinity) - (b.yoy_adhk_pct ?? Infinity))[0];

  const filtered = sekNow.filter((s) => {
    if (kelompok !== 'Semua' && s.kelompok_makro !== kelompok) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.kode_sektor.toLowerCase().includes(q) || s.nama_sektor.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      {/* Sorotan Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {leader && (
          <button type="button" onClick={() => store.selectSektor(leader.kode_sektor)} className="card p-4 text-left hover:border-[var(--adhb)] space-y-1">
            <div className="text-[11px] font-bold uppercase text-[var(--adhb)] flex items-center gap-1">
              <Award className="w-3.5 h-3.5" /> Leader Pangsa ({tahunFokus})
            </div>
            <div className="text-sm font-bold text-[var(--ink)] truncate">{leader.kode_sektor} · {leader.nama_sektor}</div>
            <div className="font-num text-xs text-[var(--ink-2)]">Pangsa {formatAngkaId(leader.pangsa_adhb_pct, 2)}%</div>
          </button>
        )}
        {fastest && (
          <button type="button" onClick={() => store.selectSektor(fastest.kode_sektor)} className="card p-4 text-left hover:border-[var(--pos)] space-y-1">
            <div className="text-[11px] font-bold uppercase text-[var(--pos)] flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> Tumbuh Tercepat
            </div>
            <div className="text-sm font-bold text-[var(--ink)] truncate">{fastest.kode_sektor} · {fastest.nama_sektor}</div>
            <div className="font-num text-xs text-[var(--pos)]">YoY {formatPersenId(fastest.yoy_adhk_pct, 2)}</div>
          </button>
        )}
        {deepest && (
          <button type="button" onClick={() => store.selectSektor(deepest.kode_sektor)} className="card p-4 text-left hover:border-[var(--neg)] space-y-1">
            <div className="text-[11px] font-bold uppercase text-[var(--neg)] flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" /> Pertumbuhan Terendah
            </div>
            <div className="text-sm font-bold text-[var(--ink)] truncate">{deepest.kode_sektor} · {deepest.nama_sektor}</div>
            <div className="font-num text-xs text-[var(--neg)]">YoY {formatPersenId(deepest.yoy_adhk_pct, 2)}</div>
          </button>
        )}
      </div>

      {/* Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['Semua', ...KELOMPOK_URUTAN].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKelompok(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                kelompok === k ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            placeholder="Cari 17 sektor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 text-xs w-56"
          />
        </div>
      </div>

      {/* Grid 17 Sektor */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((s) => (
          <button
            key={s.kode_sektor}
            type="button"
            onClick={() => store.selectSektor(s.kode_sektor)}
            className="card p-4 text-left hover:border-[var(--adhb)] transition-colors space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded font-num text-xs font-bold bg-[var(--adhb-soft)] text-[var(--adhb)]">
                  {s.kode_sektor}
                </span>
                {leader?.kode_sektor === s.kode_sektor && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[var(--warn-soft)] text-[var(--warn)]">
                    Leader
                  </span>
                )}
              </div>
              <span
                className={`font-num text-xs font-bold ${
                  (s.yoy_adhk_pct ?? 0) < 0 ? 'text-[var(--neg)]' : 'text-[var(--pos)]'
                }`}
              >
                {formatPersenId(s.yoy_adhk_pct, 2)}
              </span>
            </div>

            <div className="text-sm font-bold text-[var(--ink)] leading-snug">{s.nama_sektor}</div>
            <div className="flex items-center justify-between text-xs font-num text-[var(--ink-2)] pt-1 border-t border-[var(--border)]">
              <span>{formatNilaiSkala(s.adhb, satuanIn, satuanOut, store.desimal)}</span>
              <span>Pangsa {formatAngkaId(s.pangsa_adhb_pct, 2)}%</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

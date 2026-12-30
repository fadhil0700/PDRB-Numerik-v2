import { useMemo } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { buildFormulaTrace } from '../../core/pdrb';
import { buatNarasiMakro } from '../../core/narrative';
import {
  faktorKonversi,
  formatAngkaId,
  formatNilaiSkala,
  formatPersenId,
  formatRingkasRp,
  SATUAN_SINGKAT,
  STATUS_LABELS,
} from '../../core/constants/units';
import { AccessibleChart } from '../../components/charts/AccessibleChart';
import { FormulaInspectorButton } from '../../components/metrics/FormulaInspector';
import type { HierarchicalCalcResult, SatuanCode } from '../../core/types/domain';

export function OverviewPage({
  wilayahNama,
  calc,
  satuanIn,
  satuanOut,
  tahunFokus,
}: {
  wilayahNama: string;
  calc: HierarchicalCalcResult;
  satuanIn: SatuanCode;
  satuanOut: SatuanCode;
  tahunFokus: number;
}) {
  const store = useWorkspaceStore();
  const isDark = store.theme === 'dark';
  const textCol = isDark ? '#CBD5E1' : '#334155';
  const gridCol = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const adhbCol = isDark ? '#60A5FA' : '#1E3A8A';
  const adhkCol = isDark ? '#2DD4BF' : '#0F766E';
  const posCol = isDark ? '#34D399' : '#059669';
  const warnCol = isDark ? '#FBBF24' : '#D97706';

  const totNow = calc.total.find((t) => t.tahun === tahunFokus);
  const totPrev = calc.total.find((t) => t.tahun === tahunFokus - 1);
  const sekNow = useMemo(
    () => calc.sektor.filter((s) => s.tahun === tahunFokus),
    [calc.sektor, tahunFokus]
  );
  const recon = calc.audit_math.per_periode[String(tahunFokus)];
  const narasi = useMemo(
    () =>
      buatNarasiMakro(calc.total, calc.sektor, calc.makro, {
        tahunFokus,
        wilayah: wilayahNama,
        satuanIn,
        satuanOut,
        desimal: store.desimal,
      }),
    [calc, tahunFokus, wilayahNama, satuanIn, satuanOut, store.desimal]
  );

  const factor = faktorKonversi(satuanIn, satuanOut);
  const unitSingkat = SATUAN_SINGKAT[satuanOut];

  // Chart 1: Tren ADHB vs ADHK + YoY
  const trenOpt = useMemo(() => {
    const yrs = calc.total.map((t) => String(t.tahun));
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, left: 0, textStyle: { color: textCol, fontSize: 11 } },
      grid: { top: 48, left: 16, right: 44, bottom: 16, containLabel: true },
      xAxis: { type: 'category', data: yrs, axisLabel: { color: textCol } },
      yAxis: [
        { type: 'value', name: unitSingkat, nameTextStyle: { color: textCol }, splitLine: { lineStyle: { color: gridCol, type: 'dashed' } }, axisLabel: { color: textCol } },
        { type: 'value', name: 'YoY %', nameTextStyle: { color: textCol }, splitLine: { show: false }, axisLabel: { color: textCol, formatter: '{value}%' } },
      ],
      series: [
        {
          name: `ADHB (${unitSingkat})`,
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: adhbCol, borderRadius: [4, 4, 0, 0] },
          data: calc.total.map((t) => Number((t.total_adhb * factor).toFixed(store.desimal))),
        },
        {
          name: `ADHK (${unitSingkat})`,
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: adhkCol, borderRadius: [4, 4, 0, 0] },
          data: calc.total.map((t) =>
            t.total_adhk !== null ? Number((t.total_adhk * factor).toFixed(store.desimal)) : null
          ),
        },
        {
          name: 'YoY Riil (%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.25,
          itemStyle: { color: warnCol },
          lineStyle: { width: 2.5, color: warnCol },
          data: calc.total.map((t) => (t.yoy_adhk_pct !== null ? Number(t.yoy_adhk_pct.toFixed(2)) : null)),
        },
      ],
    };
  }, [calc.total, factor, store.desimal, textCol, gridCol, adhbCol, adhkCol, warnCol, unitSingkat]);

  // Chart 2: Pangsa vs SoG (Top 10)
  const top10 = useMemo(
    () => [...sekNow].sort((a, b) => (b.pangsa_adhb_pct ?? 0) - (a.pangsa_adhb_pct ?? 0)).slice(0, 10),
    [sekNow]
  );
  const pangsaSogOpt = useMemo(() => {
    const rev = [...top10].reverse();
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, left: 0, textStyle: { color: textCol, fontSize: 11 } },
      grid: { top: 40, left: 10, right: 24, bottom: 14, containLabel: true },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: gridCol, type: 'dashed' } }, axisLabel: { color: textCol } },
      yAxis: { type: 'category', data: rev.map((s) => s.kode_sektor), axisLabel: { color: textCol, fontWeight: 700 } },
      series: [
        {
          name: 'Pangsa ADHB (%)',
          type: 'bar',
          itemStyle: { color: adhbCol, borderRadius: [0, 4, 4, 0] },
          data: rev.map((s) => Number((s.pangsa_adhb_pct ?? 0).toFixed(2))),
        },
        {
          name: 'SoG (pp)',
          type: 'bar',
          itemStyle: { color: posCol, borderRadius: [0, 4, 4, 0] },
          data: rev.map((s) => Number((s.sumber_pertumbuhan_pp ?? 0).toFixed(2))),
        },
      ],
    };
  }, [top10, textCol, gridCol, adhbCol, posCol]);

  // Chart 3: Donut Pangsa
  const donutOpt = useMemo(() => {
    const top6 = top10.slice(0, 6);
    const other = sekNow
      .filter((s) => !top6.some((t) => t.kode_sektor === s.kode_sektor))
      .reduce((a, s) => a + (s.pangsa_adhb_pct ?? 0), 0);
    const data = [
      ...top6.map((s) => ({ name: s.kode_sektor, value: Number((s.pangsa_adhb_pct ?? 0).toFixed(2)) })),
      ...(other > 0.01 ? [{ name: 'Lainnya', value: Number(other.toFixed(2)) }] : []),
    ];
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {d}%' },
      legend: { bottom: 0, textStyle: { color: textCol, fontSize: 11 } },
      series: [
        {
          type: 'pie',
          radius: ['45%', '68%'],
          center: ['50%', '43%'],
          label: { formatter: '{b} {d}%', color: textCol, fontSize: 11 },
          data,
        },
      ],
    };
  }, [top10, sekNow, textCol]);

  return (
    <div className="space-y-6">
      {/* KPI Strip with Formula Inspector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-3)]">
            <span>Total ADHB ({tahunFokus})</span>
            {totNow && totNow.status_data !== 'TETAP' && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--warn-soft)] text-[var(--warn)] text-[10px] font-bold">
                {STATUS_LABELS[totNow.status_data]}
              </span>
            )}
          </div>
          <div
            className="font-num text-xl font-extrabold text-[var(--adhb)]"
            title={formatNilaiSkala(totNow?.total_adhb, satuanIn, satuanOut, store.desimal)}
          >
            {formatRingkasRp(totNow?.total_adhb, satuanIn, store.desimal)}
          </div>
          <div className="text-[11px] font-num text-[var(--ink-3)]">
            {formatNilaiSkala(totNow?.total_adhb, satuanIn, satuanOut, store.desimal)}
          </div>
        </div>

        <div className="card p-4 space-y-1.5">
          <div className="text-xs text-[var(--ink-3)]">Total ADHK (TD {totNow?.tahun_dasar ?? 2010})</div>
          <div className="font-num text-xl font-extrabold text-[var(--adhk)]">
            {formatRingkasRp(totNow?.total_adhk, satuanIn, store.desimal)}
          </div>
          <div className="text-[11px] font-num text-[var(--ink-3)]">
            {formatNilaiSkala(totNow?.total_adhk, satuanIn, satuanOut, store.desimal)}
          </div>
        </div>

        <div className="card p-4 space-y-1.5">
          <div className="text-xs text-[var(--ink-3)]">Pertumbuhan Riil YoY</div>
          <div
            className={`font-num text-xl font-extrabold ${
              (totNow?.yoy_adhk_pct ?? 0) < 0 ? 'text-[var(--neg)]' : 'text-[var(--pos)]'
            }`}
          >
            {formatPersenId(totNow?.yoy_adhk_pct, store.desimal)}
          </div>
          <FormulaInspectorButton
            trace={buildFormulaTrace('yoy', {
              label: `Total ${tahunFokus}`,
              curAdhk: totNow?.total_adhk ?? null,
              prevAdhk: totPrev?.total_adhk ?? null,
              result: totNow?.yoy_adhk_pct ?? null,
              satuanIn,
              satuanOut,
              desimal: store.desimal,
            })}
          />
        </div>

        <div className="card p-4 space-y-1.5">
          <div className="text-xs text-[var(--ink-3)]">PDRB Per Kapita (ADHB)</div>
          <div className="font-num text-xl font-extrabold text-[var(--ink)]">
            {totNow?.pdrb_per_kapita_adhb_rp
              ? `Rp ${formatAngkaId(totNow.pdrb_per_kapita_adhb_rp / 1e6, 2)} Jt`
              : '—'}
          </div>
          <div className="text-[11px] font-num text-[var(--ink-3)]">
            IHI: {formatAngkaId(totNow?.ihi, 2)} ({formatPersenId(totNow?.laju_ihi_pct, 2)})
          </div>
        </div>

        <div className="card p-4 space-y-1.5">
          <div className="text-xs text-[var(--ink-3)]">Konsentrasi HHI</div>
          <div className="font-num text-xl font-extrabold text-[var(--ink)]">
            {formatAngkaId(totNow?.hhi, 4)}
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-[var(--ink-2)]">{totNow?.hhi_status ?? '—'}</span>
            <FormulaInspectorButton
              trace={buildFormulaTrace('hhi', {
                label: String(tahunFokus),
                result: totNow?.hhi ?? null,
                satuanIn,
                satuanOut,
              })}
            />
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <AccessibleChart
            title={`Tren ADHB vs ADHK & Pertumbuhan Riil YoY (${unitSingkat})`}
            subtitle="Perbandingan nilai nominal, nilai riil bebas inflasi, dan laju pertumbuhan tahunan."
            option={trenOpt}
            exportFileName={`tren_pdrb_${wilayahNama}`}
            tableHeaders={['Tahun', `ADHB (${unitSingkat})`, `ADHK (${unitSingkat})`, 'YoY (%)', 'IHI']}
            tableRows={calc.total.map((t) => [
              t.tahun,
              formatNilaiSkala(t.total_adhb, satuanIn, satuanOut, store.desimal, false),
              formatNilaiSkala(t.total_adhk, satuanIn, satuanOut, store.desimal, false),
              formatPersenId(t.yoy_adhk_pct, 2),
              formatAngkaId(t.ihi, 2),
            ])}
          />
        </div>
        <div className="lg:col-span-5">
          <AccessibleChart
            title={`Struktur Pangsa ADHB (${tahunFokus})`}
            subtitle="Klik potongan sektor untuk membuka detail sektor."
            option={donutOpt}
            onPointClick={(name) => {
              if (name !== 'Lainnya') store.selectSektor(name);
            }}
            exportFileName={`donut_pangsa_${tahunFokus}`}
            tableHeaders={['Sektor', 'Pangsa (%)']}
            tableRows={sekNow.map((s) => [s.kode_sektor, formatAngkaId(s.pangsa_adhb_pct, 2)])}
          />
        </div>
      </div>

      <AccessibleChart
        title={`Pangsa ADHB (%) vs Sumber Pertumbuhan / SoG (pp) — Top 10 Sektor (${tahunFokus})`}
        subtitle="Klik batang sektor untuk drill-down ke rincian subsektor."
        option={pangsaSogOpt}
        height={340}
        onPointClick={(kode) => store.selectSektor(kode)}
        exportFileName={`pangsa_vs_sog_${tahunFokus}`}
        tableHeaders={['Kode', 'Pangsa (%)', 'SoG (pp)']}
        tableRows={top10.map((s) => [
          s.kode_sektor,
          formatAngkaId(s.pangsa_adhb_pct, 2),
          formatAngkaId(s.sumber_pertumbuhan_pp, 2, true),
        ])}
      />

      {/* Macro Narrative */}
      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--ink)]">Ringkasan Narasi Deterministik ({tahunFokus})</h2>
        <p className="text-xs sm:text-sm text-[var(--ink-2)] bg-[var(--surface-2)] rounded-xl p-3.5 leading-relaxed">
          {narasi.ringkasan}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl p-3.5 bg-[var(--surface-2)]/70 space-y-1.5">
            <div className="font-bold text-[var(--adhb)]">Faktor Pendorong</div>
            {narasi.faktor.map((f, i) => (
              <div key={i} className="text-[var(--ink-2)]">• {f}</div>
            ))}
          </div>
          <div className="rounded-xl p-3.5 bg-[var(--surface-2)]/70 space-y-1.5">
            <div className="font-bold text-[var(--warn)]">Dampak Struktural</div>
            {narasi.dampak.map((d, i) => (
              <div key={i} className="text-[var(--ink-2)]">• {d}</div>
            ))}
          </div>
          <div className="rounded-xl p-3.5 bg-[var(--surface-2)]/70 space-y-1.5">
            <div className="font-bold text-[var(--pos)]">Arah Tindak Lanjut</div>
            {narasi.solusi.map((s, i) => (
              <div key={i} className="text-[var(--ink-2)]">• {s}</div>
            ))}
            <div className="text-[10px] italic text-[var(--ink-3)] pt-1">{narasi.solusiDisclaimer}</div>
          </div>
        </div>
      </section>

      {/* Analytic Table 17 Sectors with Reconciliation Footer */}
      <section className="card p-5 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--ink)]">
            Tabel Analitik 17 Sektor Lapangan Usaha ({tahunFokus})
          </h2>
          {recon && (
            <div className="flex items-center gap-3 text-xs font-num">
              <span className={`inline-flex items-center gap-1 ${recon.pangsa_ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                {recon.pangsa_ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                ∑ Pangsa = {formatAngkaId(recon.sum_pangsa, 2)}%
              </span>
              <span className={`inline-flex items-center gap-1 ${recon.sog_ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                {recon.sog_ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                ∑ SoG = {formatAngkaId(recon.sum_sog, 2, true)} pp (YoY: {formatPersenId(recon.yoy_makro, 2)})
              </span>
            </div>
          )}
        </div>

        <table className="w-full text-xs text-left border-collapse font-num">
          <thead>
            <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
              <th className="py-2 pr-3 sticky left-0 bg-[var(--surface)]">Kode</th>
              <th className="py-2 pr-3">Lapangan Usaha</th>
              <th className="py-2 pr-3 text-right">ADHB ({unitSingkat})</th>
              <th className="py-2 pr-3 text-right">ADHK ({unitSingkat})</th>
              <th className="py-2 pr-3 text-right">Pangsa (%)</th>
              <th className="py-2 pr-3 text-right">YoY (%)</th>
              <th className="py-2 pr-3 text-right">SoG (pp)</th>
              <th className="py-2 pr-3 text-right">IHI</th>
              <th className="py-2 pr-3 text-right">Inflasi IHI</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {sekNow.map((s) => (
              <tr
                key={s.kode_sektor}
                onClick={() => store.selectSektor(s.kode_sektor)}
                className="hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <td className="py-2 pr-3 font-bold text-[var(--adhb)] sticky left-0 bg-[var(--surface)]">
                  {s.kode_sektor}
                </td>
                <td className="py-2 pr-3 font-sans font-medium text-[var(--ink)]">{s.nama_sektor}</td>
                <td className="py-2 pr-3 text-right">{formatNilaiSkala(s.adhb, satuanIn, satuanOut, store.desimal, false)}</td>
                <td className="py-2 pr-3 text-right">{formatNilaiSkala(s.adhk, satuanIn, satuanOut, store.desimal, false)}</td>
                <td className="py-2 pr-3 text-right">{formatAngkaId(s.pangsa_adhb_pct, 2)}%</td>
                <td className={`py-2 pr-3 text-right font-semibold ${(s.yoy_adhk_pct ?? 0) < 0 ? 'text-[var(--neg)]' : 'text-[var(--pos)]'}`}>
                  {formatPersenId(s.yoy_adhk_pct, 2)}
                </td>
                <td className="py-2 pr-3 text-right">{formatAngkaId(s.sumber_pertumbuhan_pp, 2, true)}</td>
                <td className="py-2 pr-3 text-right">{formatAngkaId(s.ihi, 2)}</td>
                <td className="py-2 pr-3 text-right">{formatPersenId(s.laju_ihi_pct, 2)}</td>
                <td className="py-2 font-sans text-[var(--ink-3)]">{STATUS_LABELS[s.status_data]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

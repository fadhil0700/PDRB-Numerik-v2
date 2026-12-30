import { useMemo, useState } from 'react';
import {
  computeKlassen,
  computeLocationQuotient,
  computeShiftShare,
} from '../../core/regional';
import { formatAngkaId, formatPersenId } from '../../core/constants/units';
import { AccessibleChart } from '../../components/charts/AccessibleChart';
import type { HierarchicalCalcResult } from '../../core/types/domain';

export function RegionalAnalysisPage({
  wilayahDaerahNama,
  calcDaerah,
  wilayahAcuanNama,
  calcAcuan,
  tahunFokus,
}: {
  wilayahDaerahNama: string;
  calcDaerah: HierarchicalCalcResult;
  wilayahAcuanNama: string | null;
  calcAcuan: HierarchicalCalcResult | null;
  tahunFokus: number;
}) {
  const [tab, setTab] = useState<'lq' | 'klassen' | 'shiftshare'>('lq');
  const [lqMode, setLqMode] = useState<'adhk' | 'adhb'>('adhk');

  const yearsOverlap = useMemo(() => {
    if (!calcAcuan) return [];
    const setA = new Set(calcAcuan.total.map((t) => t.tahun));
    return calcDaerah.total
      .map((t) => t.tahun)
      .filter((y) => setA.has(y))
      .sort((a, b) => a - b);
  }, [calcDaerah, calcAcuan]);

  const [t0, setT0] = useState<number>(yearsOverlap[0] ?? 2020);
  const [t1, setT1] = useState<number>(yearsOverlap[yearsOverlap.length - 1] ?? 2024);

  if (!calcAcuan || !wilayahAcuanNama || yearsOverlap.length === 0) {
    return (
      <div className="card p-6 space-y-2">
        <h2 className="text-base font-bold text-[var(--ink)]">Analisis Regional (LQ · Klassen · Shift-Share)</h2>
        <p className="text-xs text-[var(--ink-2)]">
          Modul ini aktif otomatis jika tersedia minimal 2 wilayah dengan tahun dasar sama dan periode overlap (misalnya Kabupaten Purwakarta vs Provinsi Jawa Barat dari data sampel).
        </p>
      </div>
    );
  }

  const effT0 = yearsOverlap.includes(t0) ? t0 : yearsOverlap[0]!;
  const effT1 = yearsOverlap.includes(t1) ? t1 : yearsOverlap[yearsOverlap.length - 1]!;

  const lqRows = computeLocationQuotient(
    calcDaerah.sektor.filter((s) => s.tahun === tahunFokus),
    calcAcuan.sektor.filter((s) => s.tahun === tahunFokus),
    lqMode
  );

  const klassenRows = computeKlassen(calcDaerah.sektor, calcAcuan.sektor);
  const ssRows = computeShiftShare(
    calcDaerah.sektor.filter((s) => s.tahun === effT0),
    calcDaerah.sektor.filter((s) => s.tahun === effT1),
    calcAcuan.sektor.filter((s) => s.tahun === effT0),
    calcAcuan.sektor.filter((s) => s.tahun === effT1)
  );

  return (
    <div className="space-y-5">
      <div className="card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          Daerah: <strong>{wilayahDaerahNama}</strong> · Acuan Regional: <strong>{wilayahAcuanNama}</strong>
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ['lq', 'Location Quotient (LQ)'],
              ['klassen', 'Tipologi Klassen'],
              ['shiftshare', 'Shift-Share'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === id ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {tab === 'lq' && (
        <div className="space-y-4">
          <div className="flex items-center justify-end gap-2 text-xs">
            <span>Basis LQ:</span>
            <button
              type="button"
              onClick={() => setLqMode('adhk')}
              className={`px-2.5 py-1 rounded-lg font-semibold ${lqMode === 'adhk' ? 'btn-primary' : 'btn-secondary'}`}
            >
              ADHK (Default)
            </button>
            <button
              type="button"
              onClick={() => setLqMode('adhb')}
              className={`px-2.5 py-1 rounded-lg font-semibold ${lqMode === 'adhb' ? 'btn-primary' : 'btn-secondary'}`}
            >
              ADHB
            </button>
          </div>

          <AccessibleChart
            title={`Location Quotient (LQ ${lqMode.toUpperCase()}) — ${tahunFokus}`}
            subtitle="LQ > 1,0 menunjukkan sektor Basis (unggulan relatif terhadap wilayah acuan)."
            option={{
              tooltip: { trigger: 'axis' },
              grid: { top: 24, left: 16, right: 32, bottom: 24, containLabel: true },
              xAxis: { type: 'category', data: lqRows.map((r) => r.kode) },
              yAxis: { type: 'value', name: 'LQ' },
              series: [
                {
                  type: 'bar',
                  data: lqRows.map((r) => ({
                    value: Number((r.lq ?? 0).toFixed(2)),
                    itemStyle: { color: (r.lq ?? 0) > 1 ? '#059669' : '#64748B' },
                  })),
                  markLine: {
                    symbol: 'none',
                    lineStyle: { type: 'dashed', color: '#DC2626' },
                    data: [{ yAxis: 1.0 }],
                  },
                },
              ],
            }}
            tableHeaders={['Kode', 'Sektor', 'Pangsa Daerah', 'Pangsa Acuan', 'LQ', 'Status']}
            tableRows={lqRows.map((r) => [
              r.kode,
              r.nama,
              `${formatAngkaId(r.shareDaerahPct, 2)}%`,
              `${formatAngkaId(r.shareAcuanPct, 2)}%`,
              formatAngkaId(r.lq, 2),
              r.status,
            ])}
          />
        </div>
      )}

      {tab === 'klassen' && (
        <div className="space-y-4">
          <AccessibleChart
            title="Tipologi Klassen (Rata-Rata Pertumbuhan vs Kontribusi)"
            subtitle="Sumbu X = Rata-rata YoY Daerah (%), Sumbu Y = Rata-rata Pangsa Daerah (%)."
            height={380}
            option={{
              tooltip: { trigger: 'item' },
              grid: { top: 32, left: 20, right: 24, bottom: 28, containLabel: true },
              xAxis: { type: 'value', name: 'Avg YoY (%)' },
              yAxis: { type: 'value', name: 'Avg Pangsa (%)' },
              series: [
                {
                  type: 'scatter',
                  symbolSize: 15,
                  label: { show: true, position: 'top', formatter: '{b}' },
                  data: klassenRows.map((r) => ({
                    name: r.kode,
                    value: [Number(r.avgGrowthDaerah.toFixed(2)), Number(r.avgShareDaerah.toFixed(2))],
                  })),
                },
              ],
            }}
            tableHeaders={['Kode', 'Sektor', 'Avg YoY Daerah', 'Avg YoY Acuan', 'Avg Pangsa Daerah', 'Kuadran']}
            tableRows={klassenRows.map((r) => [
              r.kode,
              r.nama,
              formatPersenId(r.avgGrowthDaerah, 2),
              formatPersenId(r.avgGrowthAcuan, 2),
              `${formatAngkaId(r.avgShareDaerah, 2)}%`,
              r.quadrant,
            ])}
          />
        </div>
      )}

      {tab === 'shiftshare' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <span>Tahun Awal (t₀):</span>
              <select value={effT0} onChange={(e) => setT0(Number(e.target.value))} className="input-field font-num text-xs">
                {yearsOverlap.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span>Tahun Akhir (t₁):</span>
              <select value={effT1} onChange={(e) => setT1(Number(e.target.value))} className="input-field font-num text-xs">
                {yearsOverlap.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>

          <AccessibleChart
            title={`Dekomposisi Shift-Share (${effT0} → ${effT1})`}
            subtitle="N_i (National/Regional Share) + M_i (Industry Mix) + C_i (Competitive Shift) = ΔE_i."
            option={{
              tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
              legend: { top: 0, left: 0 },
              grid: { top: 44, left: 16, right: 20, bottom: 24, containLabel: true },
              xAxis: { type: 'category', data: ssRows.map((r) => r.kode) },
              yAxis: { type: 'value' },
              series: [
                { name: 'Regional Share (N_i)', type: 'bar', stack: 'ss', data: ssRows.map((r) => Number(r.nationalShare.toFixed(2))) },
                { name: 'Industry Mix (M_i)', type: 'bar', stack: 'ss', data: ssRows.map((r) => Number(r.industryMix.toFixed(2))) },
                { name: 'Competitive Shift (C_i)', type: 'bar', stack: 'ss', data: ssRows.map((r) => Number(r.competitiveShift.toFixed(2))) },
              ],
            }}
            tableHeaders={['Kode', 'N_i', 'M_i', 'C_i', 'Δ Aktual', 'Residual']}
            tableRows={ssRows.map((r) => [
              r.kode,
              formatAngkaId(r.nationalShare, 2),
              formatAngkaId(r.industryMix, 2),
              formatAngkaId(r.competitiveShift, 2),
              formatAngkaId(r.deltaActual, 2),
              r.identityResidual < 1e-9 ? '0 (OK)' : r.identityResidual.toExponential(2),
            ])}
          />
        </div>
      )}
    </div>
  );
}

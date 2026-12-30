import { useMemo, useState } from 'react';
import {
  buildNaturalCubicSpline,
  forecastHoltGrid,
  forecastRegression,
  leaveOneOutSplineValidation,
  linkBaseYearSeries,
  simulateWhatIf,
} from '../../core/numerical';
import {
  faktorKonversi,
  formatAngkaId,
  formatPersenId,
  SATUAN_SINGKAT,
} from '../../core/constants/units';
import { AccessibleChart } from '../../components/charts/AccessibleChart';
import type { HierarchicalCalcResult, SatuanCode } from '../../core/types/domain';

export function NumericalLabPage({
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
  const [tab, setTab] = useState<'forecast' | 'spline' | 'whatif' | 'linking'>('forecast');
  const [targetKode, setTargetKode] = useState<string>('TOTAL');
  const [horizon, setHorizon] = useState<number>(2);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [linkFactorDemo, setLinkFactorDemo] = useState<number>(1.32);

  const factor = faktorKonversi(satuanIn, satuanOut);
  const unitS = SATUAN_SINGKAT[satuanOut];

  const seriesPoints = useMemo(() => {
    if (targetKode === 'TOTAL') {
      return calc.total
        .filter((t) => t.total_adhk !== null)
        .map((t) => ({ t: t.tahun, y: (t.total_adhk ?? 0) * factor }))
        .sort((a, b) => a.t - b.t);
    }
    return calc.sektor
      .filter((s) => s.kode_sektor === targetKode && s.adhk !== null)
      .map((s) => ({ t: s.tahun, y: (s.adhk ?? 0) * factor }))
      .sort((a, b) => a.t - b.t);
  }, [calc, targetKode, factor]);

  const forecasts = useMemo(() => {
    if (seriesPoints.length < 3) return null;
    try {
      const ols = forecastRegression(seriesPoints, 1, horizon);
      const poly2 = forecastRegression(seriesPoints, 2, horizon);
      const holt = forecastHoltGrid(seriesPoints, horizon);
      const models = [ols, poly2, holt];
      const best = [...models].sort((a, b) => {
        const ma = a.holdout?.mape ?? a.inSample.mape ?? Infinity;
        const mb = b.holdout?.mape ?? b.inSample.mape ?? Infinity;
        return ma - mb;
      })[0];
      return { ols, poly2, holt, best };
    } catch {
      return null;
    }
  }, [seriesPoints, horizon]);

  const splineData = useMemo(() => {
    if (seriesPoints.length < 3) return null;
    const pts = seriesPoints.map((p) => ({ x: p.t, y: p.y }));
    const sp = buildNaturalCubicSpline(pts);
    const loo = leaveOneOutSplineValidation(pts);
    return { sp, loo };
  }, [seriesPoints]);

  // What-If top 5 sectors
  const whatIfSectors = useMemo(() => {
    const cur = calc.sektor.filter((s) => s.tahun === tahunFokus && s.adhk !== null);
    const prevMap = new Map(
      calc.sektor.filter((s) => s.tahun === tahunFokus - 1).map((s) => [s.kode_sektor, s])
    );
    return cur
      .map((s) => {
        const p = prevMap.get(s.kode_sektor);
        if (!p || p.adhk === null || p.adhk === 0 || s.adhk === null) return null;
        return {
          kode: s.kode_sektor,
          nama: s.nama_sektor,
          prevAdhk: p.adhk * factor,
          curAdhk: s.adhk * factor,
          baseYoyPct: s.yoy_adhk_pct ?? 0,
          pangsa: s.pangsa_adhb_pct ?? 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.pangsa - a.pangsa);
  }, [calc.sektor, tahunFokus, factor]);

  const whatIfRes = useMemo(
    () => simulateWhatIf(whatIfSectors, deltas),
    [whatIfSectors, deltas]
  );

  // Demo linking (mengilustrasikan chain linking seri 2018-2020 ke basis baru 2020-2024)
  const linkingDemo = useMemo(() => {
    if (seriesPoints.length < 2) return null;
    const first = seriesPoints[0]!;
    const oldSeries = [
      { tahun: first.t - 2, value: (first.y * 0.91) / linkFactorDemo },
      { tahun: first.t - 1, value: (first.y * 0.96) / linkFactorDemo },
      { tahun: first.t, value: first.y / linkFactorDemo },
    ];
    const newSeries = seriesPoints.map((p) => ({ tahun: p.t, value: p.y }));
    return linkBaseYearSeries(oldSeries, newSeries);
  }, [seriesPoints, linkFactorDemo]);

  const sektorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of calc.sektor) {
      if (!map.has(s.kode_sektor)) map.set(s.kode_sektor, s.nama_sektor);
    }
    return Array.from(map.entries());
  }, [calc.sektor]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['forecast', 'Peramalan (OLS · Poly2 · Holt)'],
              ['spline', 'Natural Cubic Spline & LOO'],
              ['whatif', 'Simulator What-If'],
              ['linking', 'Linking Tahun Dasar'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
                tab === id ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {tab !== 'whatif' && (
          <select
            aria-label="Pilih seri sektor"
            value={targetKode}
            onChange={(e) => setTargetKode(e.target.value)}
            className="input-field text-xs font-semibold max-w-xs"
          >
            <option value="TOTAL">Total PDRB (ADHK)</option>
            {sektorOptions.map(([k, n]) => (
              <option key={k} value={k}>
                {k} · {n}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* TAB 1: FORECAST */}
      {tab === 'forecast' && forecasts && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <strong>Proyeksi deterministik, bukan angka resmi.</strong> Model terbaik (berdasarkan MAPE holdout/in-sample):{' '}
              <span className="px-2 py-0.5 rounded bg-[var(--pos-soft)] text-[var(--pos)] font-bold uppercase">
                {forecasts.best?.model}
              </span>
            </div>
            <label className="flex items-center gap-2">
              <span>Horizon:</span>
              <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className="input-field text-xs font-num">
                {[1, 2, 3].map((h) => (
                  <option key={h} value={h}>{h} tahun</option>
                ))}
              </select>
            </label>
          </div>

          <AccessibleChart
            title={`Proyeksi ADHK (${unitS}) — ${targetKode}`}
            option={{
              tooltip: { trigger: 'axis' },
              legend: { top: 0, left: 0 },
              grid: { top: 44, left: 16, right: 20, bottom: 16, containLabel: true },
              xAxis: {
                type: 'category',
                data: [
                  ...seriesPoints.map((p) => String(p.t)),
                  ...forecasts.ols.forecasts.map((f) => `${f.t} (P)`),
                ],
              },
              yAxis: { type: 'value', name: unitS },
              series: [
                {
                  name: 'Aktual',
                  type: 'line',
                  data: [...seriesPoints.map((p) => Number(p.y.toFixed(2))), ...Array(horizon).fill(null)],
                  lineStyle: { width: 3 },
                },
                {
                  name: 'OLS',
                  type: 'line',
                  lineStyle: { type: 'dashed' },
                  data: [
                    ...forecasts.ols.fitted.map((f) => Number(f.value.toFixed(2))),
                    ...forecasts.ols.forecasts.map((f) => Number(f.value.toFixed(2))),
                  ],
                },
                {
                  name: 'Poly2',
                  type: 'line',
                  lineStyle: { type: 'dotted' },
                  data: [
                    ...forecasts.poly2.fitted.map((f) => Number(f.value.toFixed(2))),
                    ...forecasts.poly2.forecasts.map((f) => Number(f.value.toFixed(2))),
                  ],
                },
                {
                  name: `Holt (α=${forecasts.holt.coefficients.alpha}, β=${forecasts.holt.coefficients.beta})`,
                  type: 'line',
                  data: [
                    null,
                    ...forecasts.holt.fitted.map((f) => Number(f.value.toFixed(2))),
                    ...forecasts.holt.forecasts.map((f) => Number(f.value.toFixed(2))),
                  ],
                },
              ],
            }}
            tableHeaders={['Model', 'MAE (In)', 'RMSE (In)', 'MAPE (In)', 'MAPE (Holdout)', `Proyeksi ${forecasts.ols.forecasts[0]?.t}`]}
            tableRows={[forecasts.ols, forecasts.poly2, forecasts.holt].map((m) => [
              m.model.toUpperCase(),
              formatAngkaId(m.inSample.mae, 2),
              formatAngkaId(m.inSample.rmse, 2),
              formatAngkaId(m.inSample.mape, 2) + '%',
              m.holdout ? formatAngkaId(m.holdout.mape, 2) + '%' : '—',
              formatAngkaId(m.forecasts[0]?.value, 2),
            ])}
          />

          <div className="card p-4 overflow-x-auto">
            <table className="w-full text-xs text-left font-num">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3 text-right">MAE In-Sample</th>
                  <th className="py-2 pr-3 text-right">RMSE In-Sample</th>
                  <th className="py-2 pr-3 text-right">MAPE In-Sample</th>
                  <th className="py-2 pr-3 text-right">MAPE Holdout</th>
                  {forecasts.ols.forecasts.map((f) => (
                    <th key={f.t} className="py-2 text-right">Proyeksi {f.t}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {[forecasts.ols, forecasts.poly2, forecasts.holt].map((m) => (
                  <tr key={m.model}>
                    <td className="py-2 pr-3 font-bold uppercase">{m.model}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(m.inSample.mae, 2)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(m.inSample.rmse, 2)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(m.inSample.mape, 2)}%</td>
                    <td className="py-2 pr-3 text-right font-semibold">
                      {m.holdout ? `${formatAngkaId(m.holdout.mape, 2)}%` : '—'}
                    </td>
                    {m.forecasts.map((f) => (
                      <td key={f.t} className="py-2 text-right font-bold text-[var(--adhb)]">
                        {formatAngkaId(f.value, 2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SPLINE */}
      {tab === 'spline' && splineData && (
        <div className="space-y-4">
          <div className="card p-5 space-y-3 overflow-x-auto">
            <h2 className="text-sm font-bold text-[var(--ink)]">
              Koefisien Natural Cubic Spline — S_k(x) = a + b(x−x_k) + c(x−x_k)² + d(x−x_k)³
            </h2>
            <table className="w-full text-xs text-left font-num">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
                  <th className="py-2 pr-3">Interval</th>
                  <th className="py-2 pr-3 text-right">a_k</th>
                  <th className="py-2 pr-3 text-right">b_k</th>
                  <th className="py-2 pr-3 text-right">c_k</th>
                  <th className="py-2 text-right">d_k</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {splineData.sp.segments.map((seg, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3 font-bold">[{seg.x0}, {seg.x1}]</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(seg.a, 4)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(seg.b, 4)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(seg.c, 4)}</td>
                    <td className="py-2 text-right">{formatAngkaId(seg.d, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card p-5 space-y-3 overflow-x-auto">
            <h2 className="text-sm font-bold text-[var(--ink)]">Leave-One-Out Validation (Titik Interior)</h2>
            <table className="w-full text-xs text-left font-num">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
                  <th className="py-2 pr-3">Tahun</th>
                  <th className="py-2 pr-3 text-right">Aktual</th>
                  <th className="py-2 pr-3 text-right">Prediksi Spline</th>
                  <th className="py-2 text-right">Galat (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {splineData.loo.map((r) => (
                  <tr key={r.x}>
                    <td className="py-2 pr-3 font-bold">{r.x}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.actual, 2)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.predicted, 2)}</td>
                    <td className="py-2 text-right">{formatAngkaId(r.pctError, 2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: WHAT-IF */}
      {tab === 'whatif' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--ink)]">Skenario Δ Pertumbuhan 5 Sektor Dominan</h2>
              <button type="button" onClick={() => setDeltas({})} className="btn-secondary px-2.5 py-1 text-[11px]">
                Reset
              </button>
            </div>
            {whatIfSectors.slice(0, 5).map((s) => {
              const d = deltas[s.kode] ?? 0;
              return (
                <div key={s.kode} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[var(--ink)] truncate pr-2">
                      {s.kode} · {s.nama}
                    </span>
                    <span className="font-num font-bold text-[var(--adhb)]">
                      {d > 0 ? `+${d}` : d} pp
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={d}
                    onChange={(e) => setDeltas((prev) => ({ ...prev, [s.kode]: Number(e.target.value) }))}
                    className="w-full accent-[#1E3A8A]"
                  />
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-3 gap-3 font-num">
              <div className="card p-4">
                <div className="font-sans text-xs text-[var(--ink-3)]">YoY Baseline ({tahunFokus})</div>
                <div className="text-xl font-bold">{formatPersenId(whatIfRes.baseTotalYoyPct, 2)}</div>
              </div>
              <div className="card p-4">
                <div className="font-sans text-xs text-[var(--ink-3)]">YoY Skenario</div>
                <div className="text-xl font-bold text-[var(--adhb)]">{formatPersenId(whatIfRes.simTotalYoyPct, 2)}</div>
              </div>
              <div className="card p-4">
                <div className="font-sans text-xs text-[var(--ink-3)]">Dampak Total</div>
                <div className={`text-xl font-bold ${whatIfRes.deltaTotalYoyPp < 0 ? 'text-[var(--neg)]' : 'text-[var(--pos)]'}`}>
                  {formatAngkaId(whatIfRes.deltaTotalYoyPp, 2, true)} pp
                </div>
              </div>
            </div>

            <AccessibleChart
              title="Dampak Perubahan SoG per Sektor (pp)"
              option={{
                tooltip: { trigger: 'axis' },
                grid: { top: 24, left: 16, right: 20, bottom: 24, containLabel: true },
                xAxis: { type: 'category', data: whatIfRes.sectors.slice(0, 8).map((s) => s.kode) },
                yAxis: { type: 'value', name: 'pp' },
                series: [
                  { name: 'SoG Baseline', type: 'bar', data: whatIfRes.sectors.slice(0, 8).map((s) => Number(s.baseSogPp.toFixed(2))) },
                  { name: 'SoG Skenario', type: 'bar', data: whatIfRes.sectors.slice(0, 8).map((s) => Number(s.simSogPp.toFixed(2))) },
                ],
              }}
              height={260}
            />
          </div>
        </div>
      )}

      {/* TAB 4: LINKING */}
      {tab === 'linking' && linkingDemo && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--ink)]">Chain Linking Tahun Dasar (Backcasting)</h2>
              <p className="text-xs text-[var(--ink-3)]">
                Menghubungkan seri tahun dasar lama ke seri tahun dasar baru memakai faktor rantai periode overlap. Catatan: hasil linking tidak aditif antar-sektor.
              </p>
            </div>
            <label className="text-xs flex items-center gap-2 font-num">
              <span>Rasio basis (simulasi):</span>
              <input
                type="number"
                step="0.05"
                value={linkFactorDemo}
                onChange={(e) => setLinkFactorDemo(Math.max(0.1, Number(e.target.value)))}
                className="input-field w-20 text-xs"
              />
            </label>
          </div>

          <div className="text-xs font-num bg-[var(--surface-2)] rounded-xl p-3">
            Faktor rantai terhitung: <strong>{formatAngkaId(linkingDemo.chainFactor, 4)}</strong> · Tahun overlap:{' '}
            <strong>{linkingDemo.overlapYears.join(', ')}</strong>
          </div>

          <AccessibleChart
            title={`Seri Tersambung (Linked Series — ${unitS})`}
            option={{
              tooltip: { trigger: 'axis' },
              xAxis: { type: 'category', data: linkingDemo.linked.map((r) => String(r.tahun)) },
              yAxis: { type: 'value', name: unitS },
              series: [
                {
                  name: 'Nilai Tersambung',
                  type: 'line',
                  smooth: 0.2,
                  data: linkingDemo.linked.map((r) => Number(r.value.toFixed(2))),
                },
              ],
            }}
            height={260}
          />
        </div>
      )}
    </div>
  );
}

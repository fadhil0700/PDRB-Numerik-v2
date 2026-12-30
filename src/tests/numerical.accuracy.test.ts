import { describe, it, expect } from 'vitest';
import {
  buildNaturalCubicSpline,
  computeErrorMetrics,
  forecastRegression,
  runHolt,
  simulateWhatIf,
} from '../core/numerical';

describe('numerical.accuracy — spline, OLS/Poly2, Holt, MAPE, What-If', () => {
  it('Natural Cubic Spline: residual simpul < 1e-9 dan S"(x0) = S"(xn) = 0', () => {
    const pts = [
      { x: 2020, y: 100 },
      { x: 2021, y: 112 },
      { x: 2022, y: 121 },
      { x: 2024, y: 148 },
    ];
    const sp = buildNaturalCubicSpline(pts);
    for (const p of pts) {
      expect(Math.abs(sp.evaluate(p.x) - p.y)).toBeLessThan(1e-9);
    }
    expect(Math.abs(sp.secondDerivativeAt(2020))).toBeLessThan(1e-9);
    expect(Math.abs(sp.secondDerivativeAt(2024))).toBeLessThan(1e-9);
    expect(() => sp.evaluate(2025)).toThrow(); // ekstrapolasi dilarang
  });

  it('Poly2 merekonstruksi y = 2u^2 + 3u + 5 dengan error < 1e-9', () => {
    const pts = [0, 1, 2, 3, 4].map((u) => ({ t: 2020 + u, y: 2 * u * u + 3 * u + 5 }));
    const res = forecastRegression(pts, 2, 2);
    expect(res.coefficients.b0).toBeCloseTo(5, 9);
    expect(res.coefficients.b1).toBeCloseTo(3, 9);
    expect(res.coefficients.b2).toBeCloseTo(2, 9);
    expect(res.forecasts[0]!.value).toBeCloseTo(2 * 25 + 3 * 5 + 5, 9);
  });

  it('Holt 0-based cocok dengan perhitungan manual 5 titik (alpha=0.5, beta=0.4)', () => {
    // Manual: y=[10, 12, 15, 19, 24]
    // L0=10, T0=2
    // t=1: yhat1=12, L1=0.5*12+0.5*12=12, T1=0.4*(2)+0.6*2=2
    // t=2: yhat2=14, L2=0.5*15+0.5*14=14.5, T2=0.4*(2.5)+0.6*2=2.2
    // t=3: yhat3=16.7, L3=0.5*19+0.5*16.7=17.85, T3=0.4*(3.35)+0.6*2.2=2.66
    // t=4: yhat4=20.51, L4=0.5*24+0.5*20.51=22.255, T4=0.4*(4.405)+0.6*2.66=3.358
    // forecast h=1: 22.255 + 3.358 = 25.613
    const pts = [10, 12, 15, 19, 24].map((y, i) => ({ t: 2020 + i, y }));
    const res = runHolt(pts, 0.5, 0.4, 1);
    expect(res.fitted[0]!.value).toBeCloseTo(12, 9);
    expect(res.fitted[1]!.value).toBeCloseTo(14, 9);
    expect(res.fitted[2]!.value).toBeCloseTo(16.7, 9);
    expect(res.fitted[3]!.value).toBeCloseTo(20.51, 9);
    expect(res.forecasts[0]!.value).toBeCloseTo(25.613, 9);
  });

  it('MAPE mengecualikan y=0 dan menghasilkan null saat semua y=0', () => {
    const m1 = computeErrorMetrics([0, 100], [5, 110]);
    expect(m1.excludedZeroCount).toBe(1);
    expect(m1.mape).toBeCloseTo(10, 9);

    const m2 = computeErrorMetrics([0, 0], [1, 2]);
    expect(m2.mape).toBeNull();
    expect(m2.excludedZeroCount).toBe(2);
  });

  it('What-If delta = 0 identik dengan baseline', () => {
    const sim = simulateWhatIf(
      [
        { kode: 'A', nama: 'Pertanian', prevAdhk: 100, curAdhk: 105, baseYoyPct: 5 },
        { kode: 'C', nama: 'Industri', prevAdhk: 200, curAdhk: 220, baseYoyPct: 10 },
      ],
      {}
    );
    expect(sim.simTotalYoyPct).toBeCloseTo(sim.baseTotalYoyPct, 9);
    expect(Math.abs(sim.deltaTotalYoyPp)).toBeLessThan(1e-9);
  });
});

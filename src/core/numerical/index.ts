import { InsufficientDataPointsError, SingularMatrixError } from '../types/errors';

/** Thomas algorithm untuk sistem tridiagonal A x = d */
export function solveTridiagonal(
  lower: number[],
  diag: number[],
  upper: number[],
  rhs: number[]
): number[] {
  const n = diag.length;
  if (n === 0) return [];
  if (n === 1) {
    if (Math.abs(diag[0]!) < 1e-12) throw new SingularMatrixError('Pivot tridiagonal = 0');
    return [rhs[0]! / diag[0]!];
  }
  const cPrime = new Array<number>(n).fill(0);
  const dPrime = new Array<number>(n).fill(0);
  if (Math.abs(diag[0]!) < 1e-12) throw new SingularMatrixError('Pivot tridiagonal awal = 0');
  cPrime[0] = upper[0]! / diag[0]!;
  dPrime[0] = rhs[0]! / diag[0]!;

  for (let i = 1; i < n; i++) {
    const denom = diag[i]! - lower[i - 1]! * cPrime[i - 1]!;
    if (Math.abs(denom) < 1e-12) throw new SingularMatrixError(`Pivot tridiagonal baris ${i} = 0`);
    cPrime[i] = i < n - 1 ? upper[i]! / denom : 0;
    dPrime[i] = (rhs[i]! - lower[i - 1]! * dPrime[i - 1]!) / denom;
  }

  const x = new Array<number>(n).fill(0);
  x[n - 1] = dPrime[n - 1]!;
  for (let i = n - 2; i >= 0; i--) {
    x[i] = dPrime[i]! - cPrime[i]! * x[i + 1]!;
  }
  return x;
}

export interface SplineSegment {
  x0: number;
  x1: number;
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface NaturalCubicSplineResult {
  segments: SplineSegment[];
  isLinearFallback: boolean;
  warning: string | null;
  evaluate: (x: number) => number;
  secondDerivativeAt: (x: number) => number;
}

/**
 * Natural Cubic Spline (PRD 7.5):
 * S_k(x) = a_k + b_k(x-x_k) + c_k(x-x_k)^2 + d_k(x-x_k)^3, c_0 = c_n = 0.
 * Minimal 3 titik (2 titik -> fallback interpolasi linear dengan peringatan).
 * Ekstrapolasi di luar [x_0, x_n] dilarang untuk imputasi.
 */
export function buildNaturalCubicSpline(
  rawPoints: Array<{ x: number; y: number }>
): NaturalCubicSplineResult {
  const pts = [...rawPoints].sort((a, b) => a.x - b.x);
  if (pts.length < 2) {
    throw new InsufficientDataPointsError(3, pts.length, 'Natural Cubic Spline');
  }
  for (let i = 1; i < pts.length; i++) {
    if (pts[i]!.x <= pts[i - 1]!.x) {
      throw new SingularMatrixError('Absis x harus menaik ketat (h_k > 0).');
    }
  }

  if (pts.length === 2) {
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const slope = (p1.y - p0.y) / (p1.x - p0.x);
    const seg: SplineSegment = { x0: p0.x, x1: p1.x, a: p0.y, b: slope, c: 0, d: 0 };
    return {
      segments: [seg],
      isLinearFallback: true,
      warning: 'Hanya tersedia 2 titik; menggunakan interpolasi linear.',
      evaluate: (x: number) => {
        if (x < p0.x || x > p1.x) throw new Error('Ekstrapolasi di luar [x0, xn] dilarang.');
        return p0.y + slope * (x - p0.x);
      },
      secondDerivativeAt: () => 0,
    };
  }

  const n = pts.length - 1; // n segments, n+1 points
  const h: number[] = [];
  for (let k = 0; k < n; k++) h.push(pts[k + 1]!.x - pts[k]!.x);

  // Solve for c_1 .. c_{n-1} (m = n - 1 unknowns)
  const m = n - 1;
  const lower: number[] = [];
  const diag: number[] = [];
  const upper: number[] = [];
  const rhs: number[] = [];

  for (let k = 1; k <= m; k++) {
    if (k > 1) lower.push(h[k - 1]!);
    diag.push(2 * (h[k - 1]! + h[k]!));
    if (k < m) upper.push(h[k]!);
    rhs.push(
      3 *
        ((pts[k + 1]!.y - pts[k]!.y) / h[k]! - (pts[k]!.y - pts[k - 1]!.y) / h[k - 1]!)
    );
  }

  const cInner = solveTridiagonal(lower, diag, upper, rhs);
  const c = [0, ...cInner, 0];

  const segments: SplineSegment[] = [];
  for (let k = 0; k < n; k++) {
    const a = pts[k]!.y;
    const b = (pts[k + 1]!.y - pts[k]!.y) / h[k]! - (h[k]! / 3) * (2 * c[k]! + c[k + 1]!);
    const d = (c[k + 1]! - c[k]!) / (3 * h[k]!);
    segments.push({ x0: pts[k]!.x, x1: pts[k + 1]!.x, a, b, c: c[k]!, d });
  }

  const findSeg = (x: number): SplineSegment => {
    const minX = pts[0]!.x;
    const maxX = pts[pts.length - 1]!.x;
    if (x < minX - 1e-12 || x > maxX + 1e-12) {
      throw new Error(`Ekstrapolasi di luar rentang [${minX}, ${maxX}] dilarang untuk imputasi.`);
    }
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      if (x <= seg.x1 || i === segments.length - 1) return seg;
    }
    return segments[segments.length - 1]!;
  };

  return {
    segments,
    isLinearFallback: false,
    warning: null,
    evaluate: (x: number) => {
      const seg = findSeg(x);
      const dx = x - seg.x0;
      return seg.a + seg.b * dx + seg.c * dx * dx + seg.d * dx * dx * dx;
    },
    secondDerivativeAt: (x: number) => {
      const seg = findSeg(x);
      const dx = x - seg.x0;
      return 2 * seg.c + 6 * seg.d * dx;
    },
  };
}

export function leaveOneOutSplineValidation(
  points: Array<{ x: number; y: number }>
): Array<{ x: number; actual: number; predicted: number; absError: number; pctError: number | null }> {
  const pts = [...points].sort((a, b) => a.x - b.x);
  const out: Array<{ x: number; actual: number; predicted: number; absError: number; pctError: number | null }> = [];
  if (pts.length < 4) return out;
  // Only interior points (no extrapolation)
  for (let i = 1; i < pts.length - 1; i++) {
    const subset = pts.filter((_, idx) => idx !== i);
    const sp = buildNaturalCubicSpline(subset);
    const pred = sp.evaluate(pts[i]!.x);
    const absErr = Math.abs(pred - pts[i]!.y);
    const pctErr = pts[i]!.y !== 0 ? (absErr / Math.abs(pts[i]!.y)) * 100 : null;
    out.push({ x: pts[i]!.x, actual: pts[i]!.y, predicted: pred, absError: absErr, pctError: pctErr });
  }
  return out;
}

/** Gauss-Jordan dengan partial pivoting */
export function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]!]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col]![col]!);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r]![col]!);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-12) throw new SingularMatrixError('Pivot < 1e-12 pada sistem linear.');
    if (pivotRow !== col) {
      const tmp = M[col]!;
      M[col] = M[pivotRow]!;
      M[pivotRow] = tmp;
    }

    const pivot = M[col]![col]!;
    for (let c = col; c <= n; c++) M[col]![c] = M[col]![c]! / pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r]![col]!;
      for (let c = col; c <= n; c++) {
        M[r]![c] = M[r]![c]! - factor * M[col]![c]!;
      }
    }
  }
  return M.map((row) => row[n]!);
}

export interface ErrorMetrics {
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  excludedZeroCount: number;
}

export function computeErrorMetrics(actual: number[], predicted: number[]): ErrorMetrics {
  const n = Math.min(actual.length, predicted.length);
  if (n === 0) return { mae: null, rmse: null, mape: null, excludedZeroCount: 0 };
  let sumAbs = 0;
  let sumSq = 0;
  let sumPct = 0;
  let nonZeroCount = 0;
  let excludedZeroCount = 0;

  for (let i = 0; i < n; i++) {
    const a = actual[i]!;
    const p = predicted[i]!;
    const err = Math.abs(a - p);
    sumAbs += err;
    sumSq += err * err;
    if (a !== 0) {
      sumPct += err / Math.abs(a);
      nonZeroCount++;
    } else {
      excludedZeroCount++;
    }
  }
  return {
    mae: sumAbs / n,
    rmse: Math.sqrt(sumSq / n),
    mape: nonZeroCount > 0 ? (sumPct / nonZeroCount) * 100 : null,
    excludedZeroCount,
  };
}

export interface ForecastOutput {
  model: 'ols' | 'poly2' | 'holt';
  coefficients: Record<string, number>;
  fitted: Array<{ t: number; value: number }>;
  forecasts: Array<{ t: number; value: number }>;
  inSample: ErrorMetrics;
  holdout: ErrorMetrics | null;
}

function fitPoly(
  pts: Array<{ t: number; y: number }>,
  degree: 1 | 2
): { beta: number[]; t0: number; predict: (t: number) => number } {
  const req = degree + 1;
  if (pts.length < req) {
    throw new InsufficientDataPointsError(req, pts.length, degree === 1 ? 'Regresi Linear' : 'Polinomial Derajat 2');
  }
  const t0 = pts[0]!.t;
  const cols = degree + 1;
  const XtX: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
  const Xty: number[] = new Array<number>(cols).fill(0);

  for (const p of pts) {
    const u = p.t - t0;
    const powers = degree === 1 ? [1, u] : [1, u, u * u];
    for (let r = 0; r < cols; r++) {
      Xty[r] = Xty[r]! + powers[r]! * p.y;
      for (let c = 0; c < cols; c++) {
        XtX[r]![c] = XtX[r]![c]! + powers[r]! * powers[c]!;
      }
    }
  }
  const beta = solveLinearSystem(XtX, Xty);
  const predict = (t: number) => {
    const u = t - t0;
    return degree === 1 ? beta[0]! + beta[1]! * u : beta[0]! + beta[1]! * u + beta[2]! * u * u;
  };
  return { beta, t0, predict };
}

export function forecastRegression(
  rawPts: Array<{ t: number; y: number }>,
  degree: 1 | 2,
  horizon = 2
): ForecastOutput {
  const pts = [...rawPts].sort((a, b) => a.t - b.t);
  const { beta, t0, predict } = fitPoly(pts, degree);
  const fitted = pts.map((p) => ({ t: p.t, value: predict(p.t) }));
  const lastT = pts[pts.length - 1]!.t;
  const forecasts = Array.from({ length: horizon }, (_, idx) => {
    const t = lastT + idx + 1;
    return { t, value: predict(t) };
  });
  const inSample = computeErrorMetrics(
    pts.map((p) => p.y),
    fitted.map((f) => f.value)
  );

  // Holdout evaluation (PRD 6.3: n >= 5 -> 1 pt for 5-7, 2 pts for >= 8)
  let holdout: ErrorMetrics | null = null;
  if (pts.length >= 5) {
    const hCount = pts.length >= 8 ? 2 : 1;
    const train = pts.slice(0, pts.length - hCount);
    const test = pts.slice(pts.length - hCount);
    if (train.length >= degree + 1) {
      const trModel = fitPoly(train, degree);
      holdout = computeErrorMetrics(
        test.map((p) => p.y),
        test.map((p) => trModel.predict(p.t))
      );
    }
  }

  return {
    model: degree === 1 ? 'ols' : 'poly2',
    coefficients:
      degree === 1
        ? { b0: beta[0]!, b1: beta[1]!, t0 }
        : { b0: beta[0]!, b1: beta[1]!, b2: beta[2]!, t0 },
    fitted,
    forecasts,
    inSample,
    holdout,
  };
}

/**
 * Holt's Linear Trend (0-based, PRD 7.5):
 * L_0 = y_0, T_0 = y_1 - y_0;
 * For t = 1..m-1: y_hat_t = L_{t-1} + T_{t-1}, L_t = a*y_t + (1-a)*(L_{t-1}+T_{t-1}), T_t = b*(L_t-L_{t-1}) + (1-b)*T_{t-1}.
 */
export function runHolt(
  rawPts: Array<{ t: number; y: number }>,
  alpha: number,
  beta: number,
  horizon = 2
): {
  fitted: Array<{ t: number; value: number }>;
  forecasts: Array<{ t: number; value: number }>;
  sse: number;
  inSample: ErrorMetrics;
  lastLevel: number;
  lastTrend: number;
} {
  const pts = [...rawPts].sort((a, b) => a.t - b.t);
  if (pts.length < 2) throw new InsufficientDataPointsError(2, pts.length, 'Holt Linear Trend');

  let L = pts[0]!.y;
  let T = pts[1]!.y - pts[0]!.y;
  const fitted: Array<{ t: number; value: number }> = [];
  const actualsForErr: number[] = [];
  const predsForErr: number[] = [];
  let sse = 0;

  for (let i = 1; i < pts.length; i++) {
    const yHat = L + T;
    const y = pts[i]!.y;
    fitted.push({ t: pts[i]!.t, value: yHat });
    actualsForErr.push(y);
    predsForErr.push(yHat);
    sse += (y - yHat) * (y - yHat);

    const prevL = L;
    L = alpha * y + (1 - alpha) * (L + T);
    T = beta * (L - prevL) + (1 - beta) * T;
  }

  const lastT = pts[pts.length - 1]!.t;
  const forecasts = Array.from({ length: horizon }, (_, idx) => ({
    t: lastT + idx + 1,
    value: L + (idx + 1) * T,
  }));

  return {
    fitted,
    forecasts,
    sse,
    inSample: computeErrorMetrics(actualsForErr, predsForErr),
    lastLevel: L,
    lastTrend: T,
  };
}

export function forecastHoltGrid(
  rawPts: Array<{ t: number; y: number }>,
  horizon = 2,
  manualAlpha?: number,
  manualBeta?: number
): ForecastOutput {
  const pts = [...rawPts].sort((a, b) => a.t - b.t);
  if (pts.length < 2) throw new InsufficientDataPointsError(2, pts.length, 'Holt Linear Trend');

  const gridVals = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const findBest = (series: Array<{ t: number; y: number }>) => {
    let bestA = 0.1;
    let bestB = 0.1;
    let bestSse = Infinity;
    for (const a of gridVals) {
      for (const b of gridVals) {
        const res = runHolt(series, a, b, 1);
        if (res.sse < bestSse - 1e-12) {
          bestSse = res.sse;
          bestA = a;
          bestB = b;
        }
      }
    }
    return { alpha: bestA, beta: bestB };
  };

  const chosen =
    manualAlpha !== undefined && manualBeta !== undefined
      ? { alpha: manualAlpha, beta: manualBeta }
      : findBest(pts);
  const full = runHolt(pts, chosen.alpha, chosen.beta, horizon);

  let holdout: ErrorMetrics | null = null;
  if (pts.length >= 5) {
    const hCount = pts.length >= 8 ? 2 : 1;
    const train = pts.slice(0, pts.length - hCount);
    const test = pts.slice(pts.length - hCount);
    const trParams =
      manualAlpha !== undefined && manualBeta !== undefined ? chosen : findBest(train);
    const trRun = runHolt(train, trParams.alpha, trParams.beta, hCount);
    holdout = computeErrorMetrics(
      test.map((p) => p.y),
      trRun.forecasts.map((f) => f.value)
    );
  }

  return {
    model: 'holt',
    coefficients: {
      alpha: chosen.alpha,
      beta: chosen.beta,
      lastLevel: full.lastLevel,
      lastTrend: full.lastTrend,
    },
    fitted: full.fitted,
    forecasts: full.forecasts,
    inSample: full.inSample,
    holdout,
  };
}

/** Linking Tahun Dasar (Chain Linking, PRD 6.2) */
export function linkBaseYearSeries(
  oldSeries: Array<{ tahun: number; value: number }>,
  newSeries: Array<{ tahun: number; value: number }>
): {
  chainFactor: number;
  overlapYears: number[];
  ratioDeviation: number;
  linked: Array<{ tahun: number; value: number; isLinked: boolean }>;
} {
  const newMap = new Map(newSeries.map((r) => [r.tahun, r.value]));
  const ratios: number[] = [];
  const overlapYears: number[] = [];

  for (const r of oldSeries) {
    const nv = newMap.get(r.tahun);
    if (nv !== undefined && r.value !== 0) {
      ratios.push(nv / r.value);
      overlapYears.push(r.tahun);
    }
  }
  if (ratios.length === 0) {
    throw new InsufficientDataPointsError(1, 0, 'Linking Tahun Dasar (periode overlap)');
  }
  const chainFactor = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  const ratioDeviation =
    ratios.length > 1 ? Math.max(...ratios) - Math.min(...ratios) : 0;

  const linkedMap = new Map<number, { tahun: number; value: number; isLinked: boolean }>();
  for (const r of oldSeries) {
    if (!newMap.has(r.tahun)) {
      linkedMap.set(r.tahun, { tahun: r.tahun, value: r.value * chainFactor, isLinked: true });
    }
  }
  for (const r of newSeries) {
    linkedMap.set(r.tahun, { tahun: r.tahun, value: r.value, isLinked: false });
  }
  const linked = Array.from(linkedMap.values()).sort((a, b) => a.tahun - b.tahun);
  return { chainFactor, overlapYears, ratioDeviation, linked };
}

/** What-If Simulator (PRD 7.5): ADHK*_i,t = ADHK_i,t-1 * (1 + (g_i,t + delta_g_i)/100) */
export function simulateWhatIf(
  sectors: Array<{
    kode: string;
    nama: string;
    prevAdhk: number;
    curAdhk: number;
    baseYoyPct: number;
  }>,
  deltasPp: Record<string, number>
): {
  baseTotalPrevAdhk: number;
  baseTotalCurAdhk: number;
  baseTotalYoyPct: number;
  simTotalCurAdhk: number;
  simTotalYoyPct: number;
  deltaTotalYoyPp: number;
  sectors: Array<{
    kode: string;
    nama: string;
    deltaPp: number;
    baseSogPp: number;
    simSogPp: number;
    deltaSogPp: number;
    simAdhk: number;
  }>;
} {
  const baseTotalPrevAdhk = sectors.reduce((a, s) => a + s.prevAdhk, 0);
  const baseTotalCurAdhk = sectors.reduce((a, s) => a + s.curAdhk, 0);
  const baseTotalYoyPct =
    baseTotalPrevAdhk !== 0 ? ((baseTotalCurAdhk - baseTotalPrevAdhk) / baseTotalPrevAdhk) * 100 : 0;

  let simTotalCurAdhk = 0;
  const outSectors = sectors.map((s) => {
    const deltaPp = deltasPp[s.kode] ?? 0;
    const simAdhk = s.prevAdhk * (1 + (s.baseYoyPct + deltaPp) / 100);
    simTotalCurAdhk += simAdhk;
    const baseSogPp = baseTotalPrevAdhk !== 0 ? ((s.curAdhk - s.prevAdhk) / baseTotalPrevAdhk) * 100 : 0;
    const simSogPp = baseTotalPrevAdhk !== 0 ? ((simAdhk - s.prevAdhk) / baseTotalPrevAdhk) * 100 : 0;
    return {
      kode: s.kode,
      nama: s.nama,
      deltaPp,
      baseSogPp,
      simSogPp,
      deltaSogPp: simSogPp - baseSogPp,
      simAdhk,
    };
  });

  const simTotalYoyPct = outSectors.reduce((a, s) => a + s.simSogPp, 0);
  return {
    baseTotalPrevAdhk,
    baseTotalCurAdhk,
    baseTotalYoyPct,
    simTotalCurAdhk,
    simTotalYoyPct,
    deltaTotalYoyPp: simTotalYoyPct - baseTotalYoyPct,
    sectors: outSectors,
  };
}

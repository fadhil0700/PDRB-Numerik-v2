import { formatAngkaId } from '../constants/units';
import type { AnomaliItem, SektorMetric, TotalMetric } from '../types/domain';

export interface AnomalyRulesConfig {
  kontraksiTinggiPct: number;
  shiftPangsaPp: number;
  inflasiTinggiPct: number;
  deflasiDalamPct: number;
  gapNomRiilPp: number;
  ayunanYoyPp: number;
  modZThreshold: number;
}

export const DEFAULT_ANOMALY_RULES: AnomalyRulesConfig = {
  kontraksiTinggiPct: -5.0,
  shiftPangsaPp: 2.0,
  inflasiTinggiPct: 10.0,
  deflasiDalamPct: -5.0,
  gapNomRiilPp: 5.0,
  ayunanYoyPp: 3.0,
  modZThreshold: 3.5,
};

export function computeCagr(
  points: Array<{ tahun: number; value: number | null }>
): number | null {
  const valid = points
    .filter((p): p is { tahun: number; value: number } => p.value !== null && Number.isFinite(p.value))
    .sort((a, b) => a.tahun - b.tahun);
  if (valid.length < 2) return null;
  const v0 = valid[0]!.value;
  const v1 = valid[valid.length - 1]!.value;
  const n = valid[valid.length - 1]!.tahun - valid[0]!.tahun;
  if (v0 <= 0 || v1 <= 0 || n <= 0) return null;
  return (Math.pow(v1 / v0, 1.0 / n) - 1.0) * 100.0;
}

export function decomposePriceVolume(
  yoyNominalPct: number | null,
  yoyRiilPct: number | null,
  inflasiIhiPct: number | null
): {
  driver: 'volume' | 'harga' | 'kontraksi_volume' | 'seimbang' | 'unknown';
  identityResidual: number | null;
} {
  if (yoyNominalPct === null || yoyRiilPct === null || inflasiIhiPct === null) {
    return { driver: 'unknown', identityResidual: null };
  }
  const lhs = 1 + yoyNominalPct / 100;
  const rhs = (1 + yoyRiilPct / 100) * (1 + inflasiIhiPct / 100);
  const identityResidual = Math.abs(lhs - rhs);
  if (yoyRiilPct < 0) return { driver: 'kontraksi_volume', identityResidual };
  if (Math.abs(inflasiIhiPct) > Math.abs(yoyRiilPct) && inflasiIhiPct > 0) {
    return { driver: 'harga', identityResidual };
  }
  if (yoyRiilPct > inflasiIhiPct) return { driver: 'volume', identityResidual };
  return { driver: 'seimbang', identityResidual };
}

/** Kuartil metode linear (type-7, sama dengan numpy.percentile default). */
export function quantileType7(sorted: number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (pos - lo) * (sorted[hi]! - sorted[lo]!);
}

/**
 * Deteksi outlier pertumbuhan sesuai PRD 7.5:
 * Modified Z-Score |M_i| > 3.5; jika MAD = 0 -> Tukey IQR (type-7). Minimal 4 titik.
 */
export function detectGrowthOutliers(
  points: Array<{ tahun: number; value: number }>,
  modZThreshold = 3.5
): Array<{ tahun: number; value: number; method: 'mod_z' | 'iqr'; score: number }> {
  if (points.length < 4) return [];
  const sorted = points.map((p) => p.value).sort((a, b) => a - b);
  const median = quantileType7(sorted, 0.5);
  const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = quantileType7(absDevs, 0.5);

  const outliers: Array<{ tahun: number; value: number; method: 'mod_z' | 'iqr'; score: number }> = [];
  if (mad > 0) {
    for (const p of points) {
      const mz = (0.6745 * (p.value - median)) / mad;
      if (Math.abs(mz) > modZThreshold) {
        outliers.push({ tahun: p.tahun, value: p.value, method: 'mod_z', score: mz });
      }
    }
    return outliers;
  }

  // Fallback Tukey IQR saat MAD = 0
  const q1 = quantileType7(sorted, 0.25);
  const q3 = quantileType7(sorted, 0.75);
  const iqr = q3 - q1;
  if (iqr <= 0) return [];
  const lo = q1 - 1.5 * iqr;
  const hi = q3 + 1.5 * iqr;
  for (const p of points) {
    if (p.value < lo || p.value > hi) {
      outliers.push({ tahun: p.tahun, value: p.value, method: 'iqr', score: (p.value - median) / iqr });
    }
  }
  return outliers;
}

type SeriInput = {
  tahun: number;
  yoy_adhk_pct: number | null;
  yoy_adhb_pct: number | null;
  ihi: number | null;
  laju_ihi_pct: number | null;
  delta_pangsa_pp: number | null;
};

export function detectSeriesAnomalies(
  seri: SeriInput[],
  total: TotalMetric[],
  namaEntitas: string,
  rules: AnomalyRulesConfig = DEFAULT_ANOMALY_RULES
): AnomaliItem[] {
  const out: AnomaliItem[] = [];
  if (seri.length === 0) return out;
  const s = [...seri].sort((a, b) => a.tahun - b.tahun);
  const totMap = new Map(total.map((t) => [t.tahun, t.yoy_adhk_pct]));

  for (let i = 0; i < s.length; i++) {
    const r = s[i]!;
    const yoy = r.yoy_adhk_pct;
    const yoyNom = r.yoy_adhb_pct;
    const lajuIhi = r.laju_ihi_pct;
    const dp = r.delta_pangsa_pp;
    const yoyMakro = totMap.get(r.tahun) ?? null;

    if (yoy !== null) {
      if (yoy < 0) {
        const tingkat = yoy < rules.kontraksiTinggiPct ? 'tinggi' : 'sedang';
        const ctx =
          yoyMakro !== null && yoyMakro > 0
            ? ` Berlawanan arah dengan makro PDRB (${formatAngkaId(yoyMakro, 2, true)}%).`
            : '';
        out.push({
          tingkat,
          tahun: String(r.tahun),
          judul: `Kontraksi riil ${formatAngkaId(yoy, 2, true)}%`,
          penjelasan: `Output riil (ADHK) ${namaEntitas} pada ${r.tahun} terkontraksi ${formatAngkaId(Math.abs(yoy), 2)}%.${ctx}`,
        });
      }

      if (i > 0) {
        const prevYoy = s[i - 1]!.yoy_adhk_pct;
        if (prevYoy !== null) {
          const swing = yoy - prevYoy;
          if (Math.abs(swing) > rules.ayunanYoyPp) {
            const arah = swing > 0 ? 'percepatan' : 'perlambatan';
            out.push({
              tingkat: 'info',
              tahun: String(r.tahun),
              judul: `${arah === 'percepatan' ? 'Percepatan' : 'Perlambatan'} YoY (${formatAngkaId(swing, 2, true)} pp)`,
              penjelasan: `Laju YoY bergeser dari ${formatAngkaId(prevYoy, 2, true)}% (${r.tahun - 1}) menjadi ${formatAngkaId(yoy, 2, true)}% (${r.tahun}).`,
            });
          }
        }
      }

      if (yoyNom !== null && Math.abs(yoyNom - yoy) > rules.gapNomRiilPp) {
        out.push({
          tingkat: 'info',
          tahun: String(r.tahun),
          judul: `Pertumbuhan didorong harga (selisih nominal–riil ${formatAngkaId(yoyNom - yoy, 2, true)} pp)`,
          penjelasan: `YoY ADHB (${formatAngkaId(yoyNom, 2, true)}%) berbeda jauh dari YoY ADHK (${formatAngkaId(yoy, 2, true)}%).`,
        });
      }
    }

    if (dp !== null && Math.abs(dp) > rules.shiftPangsaPp) {
      out.push({
        tingkat: 'sedang',
        tahun: String(r.tahun),
        judul: `Pergeseran pangsa tajam (${formatAngkaId(dp, 2, true)} pp)`,
        penjelasan: `Pangsa ADHB ${namaEntitas} bergeser ${formatAngkaId(Math.abs(dp), 2)} poin persentase dalam 1 tahun.`,
      });
    }

    if (lajuIhi !== null && (lajuIhi > rules.inflasiTinggiPct || lajuIhi < rules.deflasiDalamPct)) {
      out.push({
        tingkat: 'sedang',
        tahun: String(r.tahun),
        judul: `Tekanan harga implisit ekstrem (${formatAngkaId(lajuIhi, 2, true)}%)`,
        penjelasan: `Inflasi implisit berada di luar kisaran wajar [${rules.deflasiDalamPct}%, +${rules.inflasiTinggiPct}%], menandakan dorongan harga, bukan volume.`,
      });
    }
  }

  const yoyPts = s
    .filter((r): r is SeriInput & { yoy_adhk_pct: number } => r.yoy_adhk_pct !== null)
    .map((r) => ({ tahun: r.tahun, value: r.yoy_adhk_pct }));

  for (const o of detectGrowthOutliers(yoyPts, rules.modZThreshold)) {
    out.push({
      tingkat: 'tinggi',
      tahun: String(o.tahun),
      judul: `Outlier pertumbuhan (${formatAngkaId(o.value, 2, true)}%)`,
      penjelasan: `Pertumbuhan ${o.tahun} terdeteksi sebagai outlier statistik (${o.method === 'mod_z' ? 'Modified Z-Score' : 'Tukey IQR'}).`,
    });
  }

  const rank: Record<AnomaliItem['tingkat'], number> = { tinggi: 0, sedang: 1, info: 2 };
  return out.sort((a, b) => rank[a.tingkat] - rank[b.tingkat] || a.tahun.localeCompare(b.tahun));
}

export function detectAllAnomalies(
  sektor: SektorMetric[],
  total: TotalMetric[],
  tahunFokus?: number
): Array<{ kode: string; entitas: string; item: AnomaliItem }> {
  const kodes = Array.from(new Set(sektor.map((s) => s.kode_sektor)));
  const res: Array<{ kode: string; entitas: string; item: AnomaliItem }> = [];
  for (const kode of kodes) {
    const seri = sektor.filter((s) => s.kode_sektor === kode);
    if (seri.length === 0) continue;
    const nama = seri[0]!.nama_sektor;
    for (const item of detectSeriesAnomalies(seri, total, nama)) {
      if (tahunFokus === undefined || item.tahun === String(tahunFokus)) {
        res.push({ kode, entitas: nama, item });
      }
    }
  }
  return res;
}

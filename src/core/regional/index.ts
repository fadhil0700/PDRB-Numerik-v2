import { BaseYearMismatchError } from '../types/errors';
import type { SektorMetric } from '../types/domain';

export interface LqResultRow {
  kode: string;
  nama: string;
  shareDaerahPct: number;
  shareAcuanPct: number;
  lq: number | null;
  status: 'Basis' | 'Non-Basis' | '—';
}

export function computeLocationQuotient(
  daerah: SektorMetric[],
  acuan: SektorMetric[],
  mode: 'adhk' | 'adhb' = 'adhk'
): LqResultRow[] {
  const tdD = daerah[0]?.tahun_dasar;
  const tdA = acuan[0]?.tahun_dasar;
  if (tdD !== undefined && tdA !== undefined && tdD !== tdA) {
    throw new BaseYearMismatchError([tdD, tdA]);
  }

  const getVal = (s: SektorMetric) => (mode === 'adhk' ? s.adhk ?? 0 : s.adhb);
  const totD = daerah.reduce((a, s) => a + getVal(s), 0);
  const totA = acuan.reduce((a, s) => a + getVal(s), 0);
  const mapA = new Map(acuan.map((s) => [s.kode_sektor, s]));

  return daerah.map((sd) => {
    const sa = mapA.get(sd.kode_sektor);
    const vD = getVal(sd);
    const vA = sa ? getVal(sa) : 0;
    const sD = totD > 0 ? vD / totD : 0;
    const sA = totA > 0 ? vA / totA : 0;
    const lq = sA > 0 ? sD / sA : null;
    return {
      kode: sd.kode_sektor,
      nama: sd.nama_sektor,
      shareDaerahPct: sD * 100,
      shareAcuanPct: sA * 100,
      lq,
      status: lq === null ? '—' : lq > 1.0 ? 'Basis' : 'Non-Basis',
    };
  });
}

export type KlassenQuadrant =
  | 'I: Maju & Tumbuh Pesat'
  | 'II: Maju tapi Tertekan'
  | 'III: Potensial / Berkembang Cepat'
  | 'IV: Relatif Tertinggal';

export interface KlassenRow {
  kode: string;
  nama: string;
  avgGrowthDaerah: number;
  avgGrowthAcuan: number;
  avgShareDaerah: number;
  avgShareAcuan: number;
  quadrant: KlassenQuadrant;
}

/**
 * Tipologi Klassen (PRD 7.7):
 * I: g_d > g_r dan s_d > s_r
 * II: g_d < g_r dan s_d > s_r
 * III: g_d > g_r dan s_d < s_r
 * IV: selainnya (nilai tepat sama masuk ke "tidak lebih besar")
 */
export function classifyKlassenPoint(
  gD: number,
  gR: number,
  sD: number,
  sR: number
): KlassenQuadrant {
  if (gD > gR && sD > sR) return 'I: Maju & Tumbuh Pesat';
  if (gD <= gR && sD > sR) return 'II: Maju tapi Tertekan';
  if (gD > gR && sD <= sR) return 'III: Potensial / Berkembang Cepat';
  return 'IV: Relatif Tertinggal';
}

export function computeKlassen(
  daerahAll: SektorMetric[],
  acuanAll: SektorMetric[]
): KlassenRow[] {
  const kodes = Array.from(new Set(daerahAll.map((s) => s.kode_sektor)));
  const out: KlassenRow[] = [];

  for (const kode of kodes) {
    const dRows = daerahAll.filter((s) => s.kode_sektor === kode);
    const aRows = acuanAll.filter((s) => s.kode_sektor === kode);
    if (dRows.length === 0 || aRows.length === 0) continue;

    const dG = dRows.map((r) => r.yoy_adhk_pct).filter((v): v is number => v !== null);
    const aG = aRows.map((r) => r.yoy_adhk_pct).filter((v): v is number => v !== null);
    const dS = dRows.map((r) => r.pangsa_adhb_pct).filter((v): v is number => v !== null);
    const aS = aRows.map((r) => r.pangsa_adhb_pct).filter((v): v is number => v !== null);
    if (dG.length === 0 || aG.length === 0 || dS.length === 0 || aS.length === 0) continue;

    const avgGD = dG.reduce((a, b) => a + b, 0) / dG.length;
    const avgGA = aG.reduce((a, b) => a + b, 0) / aG.length;
    const avgSD = dS.reduce((a, b) => a + b, 0) / dS.length;
    const avgSA = aS.reduce((a, b) => a + b, 0) / aS.length;

    out.push({
      kode,
      nama: dRows[0]!.nama_sektor,
      avgGrowthDaerah: avgGD,
      avgGrowthAcuan: avgGA,
      avgShareDaerah: avgSD,
      avgShareAcuan: avgSA,
      quadrant: classifyKlassenPoint(avgGD, avgGA, avgSD, avgSA),
    });
  }
  return out;
}

export interface ShiftShareRow {
  kode: string;
  nama: string;
  e0: number;
  e1: number;
  deltaActual: number;
  nationalShare: number; // N_i
  industryMix: number; // M_i
  competitiveShift: number; // C_i
  identityResidual: number;
}

export function computeShiftShare(
  daerahT0: SektorMetric[],
  daerahT1: SektorMetric[],
  acuanT0: SektorMetric[],
  acuanT1: SektorMetric[]
): ShiftShareRow[] {
  const mapD1 = new Map(daerahT1.map((s) => [s.kode_sektor, s]));
  const mapA0 = new Map(acuanT0.map((s) => [s.kode_sektor, s]));
  const mapA1 = new Map(acuanT1.map((s) => [s.kode_sektor, s]));

  const totA0 = acuanT0.reduce((a, s) => a + (s.adhk ?? 0), 0);
  const totA1 = acuanT1.reduce((a, s) => a + (s.adhk ?? 0), 0);
  const gTotR = totA0 !== 0 ? (totA1 - totA0) / totA0 : 0;

  const rows: ShiftShareRow[] = [];
  for (const sd0 of daerahT0) {
    const sd1 = mapD1.get(sd0.kode_sektor);
    const sa0 = mapA0.get(sd0.kode_sektor);
    const sa1 = mapA1.get(sd0.kode_sektor);
    if (!sd1 || !sa0 || !sa1) continue;
    const e0 = sd0.adhk ?? 0;
    const e1 = sd1.adhk ?? 0;
    const a0 = sa0.adhk ?? 0;
    const a1 = sa1.adhk ?? 0;
    if (e0 === 0 || a0 === 0) continue;

    const gD = (e1 - e0) / e0;
    const gR = (a1 - a0) / a0;
    const N = e0 * gTotR;
    const M = e0 * (gR - gTotR);
    const C = e0 * (gD - gR);
    const deltaActual = e1 - e0;
    rows.push({
      kode: sd0.kode_sektor,
      nama: sd0.nama_sektor,
      e0,
      e1,
      deltaActual,
      nationalShare: N,
      industryMix: M,
      competitiveShift: C,
      identityResidual: Math.abs(N + M + C - deltaActual),
    });
  }
  return rows;
}

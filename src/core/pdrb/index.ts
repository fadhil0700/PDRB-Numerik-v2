import { KBLI_ORDER } from '../catalog';
import {
  SCALE_TO_RUPIAH,
  faktorKonversi,
  formatAngkaId,
  formatNilaiSkala,
} from '../constants/units';
import { BaseYearMismatchError } from '../types/errors';
import type {
  CleanPdrbRow,
  FormulaTrace,
  HierarchicalCalcResult,
  MakroMetric,
  PeriodReconciliation,
  SatuanCode,
  SektorMetric,
  StatusData,
  SubsektorMetric,
  TotalMetric,
} from '../types/domain';

const STATUS_PRIORITY: StatusData[] = [
  'IMPUTASI_NUMERIK',
  'ESTIMASI',
  'SANGAT_SEMENTARA',
  'SEMENTARA',
  'TETAP',
];

function prioritizeStatus(list: StatusData[]): StatusData {
  for (const s of STATUS_PRIORITY) {
    if (list.includes(s)) return s;
  }
  return 'TETAP';
}

function periodKey(tahun: number, triwulan: 0 | 1 | 2 | 3 | 4): string {
  return triwulan === 0 ? `${tahun}` : `${tahun}-Q${triwulan}`;
}

function prevQuarter(
  tahun: number,
  triwulan: 0 | 1 | 2 | 3 | 4
): { tahun: number; triwulan: 0 | 1 | 2 | 3 | 4 } | null {
  if (triwulan === 0) return null;
  if (triwulan === 1) return { tahun: tahun - 1, triwulan: 4 };
  return { tahun, triwulan: (triwulan - 1) as 1 | 2 | 3 | 4 };
}

function safeDivPct(num: number | null, den: number | null): number | null {
  if (num === null || den === null || !Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    return null;
  }
  return (num / den) * 100.0;
}

function safeGrowthPct(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || !Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) {
    return null;
  }
  return (cur / prev - 1.0) * 100.0;
}

export function computeHhi(sharesPct: Array<number | null>): {
  hhi: number | null;
  status: TotalMetric['hhi_status'];
} {
  const valid = sharesPct.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return { hhi: null, status: null };
  const hhi = valid.reduce((acc, s) => acc + Math.pow(s / 100, 2), 0);
  const status =
    hhi < 0.15 ? 'Terdiversifikasi' : hhi <= 0.25 ? 'Moderat' : 'Sangat Terkonsentrasi';
  return { hhi, status };
}

/**
 * Mesin akuntansi PDRB berjenjang (Subsektor -> Sektor -> Total Makro).
 * Menolak campuran tahun_dasar dengan BaseYearMismatchError.
 */
export function computeHierarchicalPdrb(rows: CleanPdrbRow[]): HierarchicalCalcResult {
  if (rows.length === 0) {
    return {
      sub: [],
      sektor: [],
      makro: [],
      total: [],
      audit_math: {
        has_penduduk: false,
        jml_duplikat: 0,
        has_multi_subsektor: false,
        per_periode: {},
      },
    };
  }

  // Guardrail: larang campuran tahun_dasar
  const baseYears = Array.from(new Set(rows.map((r) => r.tahun_dasar))).sort((a, b) => a - b);
  if (baseYears.length > 1) {
    throw new BaseYearMismatchError(baseYears);
  }
  const tahunDasar = baseYears[0]!;

  // Normalisasi ke satuan bersama (satuan baris pertama)
  const targetSatuan: SatuanCode = rows[0]!.satuan;
  const normRows: CleanPdrbRow[] = rows.map((r) => {
    if (r.satuan === targetSatuan) return r;
    const f = faktorKonversi(r.satuan, targetSatuan);
    return {
      ...r,
      adhb: r.adhb * f,
      adhk: r.adhk !== null ? r.adhk * f : null,
      satuan: targetSatuan,
    };
  });

  // Duplicate count
  const seen = new Set<string>();
  let jmlDuplikat = 0;
  for (const r of normRows) {
    const k = `${r.tahun}|${r.triwulan}|${r.kode_sektor}|${r.subsektor}`;
    if (seen.has(k)) jmlDuplikat++;
    else seen.add(k);
  }

  // LEVEL 1: SUBSEKTOR
  const subAggMap = new Map<string, { row: CleanPdrbRow; statuses: StatusData[]; hasNullAdhk: boolean }>();
  for (const r of normRows) {
    const k = `${r.tahun}|${r.triwulan}|${r.kode_sektor}|${r.subsektor}`;
    const ex = subAggMap.get(k);
    if (!ex) {
      subAggMap.set(k, {
        row: { ...r },
        statuses: [r.status_data],
        hasNullAdhk: r.adhk === null,
      });
    } else {
      ex.row.adhb += r.adhb;
      if (r.adhk === null) ex.hasNullAdhk = true;
      else ex.row.adhk = (ex.row.adhk ?? 0) + r.adhk;
      if (r.penduduk !== null) {
        ex.row.penduduk =
          ex.row.penduduk === null ? r.penduduk : Math.max(ex.row.penduduk, r.penduduk);
      }
      ex.statuses.push(r.status_data);
    }
  }

  const subBase: CleanPdrbRow[] = Array.from(subAggMap.values()).map(
    ({ row, statuses, hasNullAdhk }) => ({
      ...row,
      adhk: hasNullAdhk ? null : row.adhk,
      status_data: prioritizeStatus(statuses),
    })
  );

  // LEVEL 2: SEKTOR
  const sekAggMap = new Map<
    string,
    {
      tahun: number;
      triwulan: 0 | 1 | 2 | 3 | 4;
      kode_sektor: string;
      nama_sektor: string;
      kelompok_makro: string;
      adhb: number;
      adhk: number;
      hasNullAdhk: boolean;
      penduduk: number | null;
      subSet: Set<string>;
      statuses: StatusData[];
      labels: Set<string>;
    }
  >();

  for (const r of subBase) {
    const k = `${r.tahun}|${r.triwulan}|${r.kode_sektor}`;
    const ex = sekAggMap.get(k);
    if (!ex) {
      sekAggMap.set(k, {
        tahun: r.tahun,
        triwulan: r.triwulan,
        kode_sektor: r.kode_sektor,
        nama_sektor: r.nama_sektor,
        kelompok_makro: r.kelompok_makro,
        adhb: r.adhb,
        adhk: r.adhk ?? 0,
        hasNullAdhk: r.adhk === null,
        penduduk: r.penduduk,
        subSet: new Set([r.subsektor]),
        statuses: [r.status_data],
        labels: new Set([r.metode_label]),
      });
    } else {
      ex.adhb += r.adhb;
      if (r.adhk === null) ex.hasNullAdhk = true;
      else ex.adhk += r.adhk;
      if (r.penduduk !== null) {
        ex.penduduk = ex.penduduk === null ? r.penduduk : Math.max(ex.penduduk, r.penduduk);
      }
      ex.subSet.add(r.subsektor);
      ex.statuses.push(r.status_data);
      ex.labels.add(r.metode_label);
    }
  }

  // LEVEL 3: TOTAL MAKRO
  const totAggMap = new Map<
    string,
    {
      tahun: number;
      triwulan: 0 | 1 | 2 | 3 | 4;
      total_adhb: number;
      total_adhk: number;
      hasNullAdhk: boolean;
      penduduk: number | null;
      sekSet: Set<string>;
      jml_subsektor: number;
      statuses: StatusData[];
    }
  >();

  for (const s of sekAggMap.values()) {
    const pk = periodKey(s.tahun, s.triwulan);
    const ex = totAggMap.get(pk);
    if (!ex) {
      totAggMap.set(pk, {
        tahun: s.tahun,
        triwulan: s.triwulan,
        total_adhb: s.adhb,
        total_adhk: s.hasNullAdhk ? 0 : s.adhk,
        hasNullAdhk: s.hasNullAdhk,
        penduduk: s.penduduk,
        sekSet: new Set([s.kode_sektor]),
        jml_subsektor: s.subSet.size,
        statuses: [...s.statuses],
      });
    } else {
      ex.total_adhb += s.adhb;
      if (s.hasNullAdhk) ex.hasNullAdhk = true;
      else ex.total_adhk += s.adhk;
      if (s.penduduk !== null) {
        ex.penduduk = ex.penduduk === null ? s.penduduk : Math.max(ex.penduduk, s.penduduk);
      }
      ex.sekSet.add(s.kode_sektor);
      ex.jml_subsektor += s.subSet.size;
      ex.statuses.push(...s.statuses);
    }
  }

  const totSorted = Array.from(totAggMap.values()).sort((a, b) =>
    a.tahun !== b.tahun ? a.tahun - b.tahun : a.triwulan - b.triwulan
  );
  const totByPeriod = new Map<string, TotalMetric>();
  const hasPenduduk = totSorted.some((t) => t.penduduk !== null && t.penduduk > 0);

  const computeCtC = (
    tahun: number,
    triwulan: 0 | 1 | 2 | 3 | 4,
    getAdhk: (y: number, q: 1 | 2 | 3 | 4) => number | null
  ): number | null => {
    if (triwulan === 0) return null;
    let curSum = 0;
    let prevSum = 0;
    for (let q = 1; q <= triwulan; q++) {
      const c = getAdhk(tahun, q as 1 | 2 | 3 | 4);
      const p = getAdhk(tahun - 1, q as 1 | 2 | 3 | 4);
      if (c === null || p === null) return null;
      curSum += c;
      prevSum += p;
    }
    return safeGrowthPct(curSum, prevSum);
  };

  const total: TotalMetric[] = totSorted.map((t) => {
    const adhkVal = t.hasNullAdhk ? null : t.total_adhk;
    const ihi = safeDivPct(t.total_adhb, adhkVal);
    const prevY = totByPeriod.get(periodKey(t.tahun - 1, t.triwulan));
    const pq = prevQuarter(t.tahun, t.triwulan);
    const prevQ = pq ? totByPeriod.get(periodKey(pq.tahun, pq.triwulan)) : undefined;

    const ctc = computeCtC(t.tahun, t.triwulan, (y, q) => {
      const rec = totAggMap.get(periodKey(y, q));
      return rec && !rec.hasNullAdhk ? rec.total_adhk : null;
    });

    const rpScale = SCALE_TO_RUPIAH[targetSatuan];
    const perKapAdhb =
      t.penduduk && t.penduduk > 0 ? (t.total_adhb * rpScale) / t.penduduk : null;
    const perKapAdhk =
      t.penduduk && t.penduduk > 0 && adhkVal !== null ? (adhkVal * rpScale) / t.penduduk : null;

    const metric: TotalMetric = {
      tahun: t.tahun,
      triwulan: t.triwulan,
      tahun_dasar: tahunDasar,
      satuan: targetSatuan,
      total_adhb: t.total_adhb,
      total_adhk: adhkVal,
      penduduk: t.penduduk,
      jml_sektor: t.sekSet.size,
      jml_subsektor: t.jml_subsektor,
      status_data: prioritizeStatus(t.statuses),
      ihi,
      yoy_adhb_pct: safeGrowthPct(t.total_adhb, prevY?.total_adhb ?? null),
      yoy_adhk_pct: safeGrowthPct(adhkVal, prevY?.total_adhk ?? null),
      qtq_adhk_pct: t.triwulan === 0 ? null : safeGrowthPct(adhkVal, prevQ?.total_adhk ?? null),
      ctc_adhk_pct: ctc,
      laju_ihi_pct: safeGrowthPct(ihi, prevY?.ihi ?? null),
      pdrb_per_kapita_adhb_rp: perKapAdhb,
      pdrb_per_kapita_adhk_rp: perKapAdhk,
      hhi: null,
      hhi_status: null,
    };
    totByPeriod.set(periodKey(t.tahun, t.triwulan), metric);
    return metric;
  });

  // SEKTOR metrics
  const sekLookup = new Map<string, SektorMetric>();
  const kodeOrder = new Map<string, number>(KBLI_ORDER.map((k, i) => [k, i]));
  const sekValsAsc = Array.from(sekAggMap.values()).sort((a, b) =>
    a.tahun !== b.tahun ? a.tahun - b.tahun : a.triwulan - b.triwulan
  );

  const sektorRaw: SektorMetric[] = sekValsAsc.map((s) => {
    const pk = periodKey(s.tahun, s.triwulan);
    const prevPk = periodKey(s.tahun - 1, s.triwulan);
    const tot = totByPeriod.get(pk);
    const prevTot = totByPeriod.get(prevPk);
    const prevSek = sekLookup.get(`${prevPk}|${s.kode_sektor}`);
    const pq = prevQuarter(s.tahun, s.triwulan);
    const prevQSek = pq ? sekLookup.get(`${periodKey(pq.tahun, pq.triwulan)}|${s.kode_sektor}`) : undefined;

    const adhkVal = s.hasNullAdhk ? null : s.adhk;
    const pangsaAdhb = safeDivPct(s.adhb, tot?.total_adhb ?? null);
    const pangsaAdhk = safeDivPct(adhkVal, tot?.total_adhk ?? null);
    const ihi = safeDivPct(s.adhb, adhkVal);

    const ctc = computeCtC(s.tahun, s.triwulan, (y, q) => {
      const rec = sekAggMap.get(`${y}|${q}|${s.kode_sektor}`);
      return rec && !rec.hasNullAdhk ? rec.adhk : null;
    });

    const sog =
      adhkVal !== null &&
      prevSek?.adhk !== null &&
      prevSek?.adhk !== undefined &&
      prevTot?.total_adhk !== null &&
      prevTot?.total_adhk !== undefined &&
      prevTot.total_adhk !== 0
        ? ((adhkVal - prevSek.adhk) / prevTot.total_adhk) * 100.0
        : null;

    const metric: SektorMetric = {
      tahun: s.tahun,
      triwulan: s.triwulan,
      tahun_dasar: tahunDasar,
      kode_sektor: s.kode_sektor,
      nama_sektor: s.nama_sektor,
      kelompok_makro: s.kelompok_makro,
      adhb: s.adhb,
      adhk: adhkVal,
      satuan: targetSatuan,
      penduduk: s.penduduk,
      jml_subsektor: s.subSet.size,
      status_data: prioritizeStatus(s.statuses),
      metode_label: Array.from(s.labels).sort().join(', '),
      pangsa_adhb_pct: pangsaAdhb,
      pangsa_adhk_pct: pangsaAdhk,
      ihi,
      yoy_adhb_pct: safeGrowthPct(s.adhb, prevSek?.adhb ?? null),
      yoy_adhk_pct: safeGrowthPct(adhkVal, prevSek?.adhk ?? null),
      qtq_adhk_pct: s.triwulan === 0 ? null : safeGrowthPct(adhkVal, prevQSek?.adhk ?? null),
      ctc_adhk_pct: ctc,
      laju_ihi_pct: safeGrowthPct(ihi, prevSek?.ihi ?? null),
      delta_pangsa_pp:
        pangsaAdhb !== null && prevSek?.pangsa_adhb_pct !== null && prevSek?.pangsa_adhb_pct !== undefined
          ? pangsaAdhb - prevSek.pangsa_adhb_pct
          : null,
      sumber_pertumbuhan_pp: sog,
    };
    sekLookup.set(`${pk}|${s.kode_sektor}`, metric);
    return metric;
  });

  // Populate HHI on TotalMetric from ADHB sector shares
  for (const t of total) {
    const pk = periodKey(t.tahun, t.triwulan);
    const sList = sektorRaw.filter((s) => periodKey(s.tahun, s.triwulan) === pk);
    const { hhi, status } = computeHhi(sList.map((s) => s.pangsa_adhb_pct));
    t.hhi = hhi;
    t.hhi_status = status;
  }

  const sektor = [...sektorRaw].sort((a, b) => {
    if (b.tahun !== a.tahun) return b.tahun - a.tahun;
    if (b.triwulan !== a.triwulan) return b.triwulan - a.triwulan;
    const oa = kodeOrder.get(a.kode_sektor) ?? 999;
    const ob = kodeOrder.get(b.kode_sektor) ?? 999;
    return oa !== ob ? oa - ob : a.kode_sektor.localeCompare(b.kode_sektor);
  });

  // SUBSEKTOR metrics
  const subLookup = new Map<string, SubsektorMetric>();
  const subAsc = [...subBase].sort((a, b) =>
    a.tahun !== b.tahun ? a.tahun - b.tahun : a.triwulan - b.triwulan
  );

  const subRaw: SubsektorMetric[] = subAsc.map((r) => {
    const pk = periodKey(r.tahun, r.triwulan);
    const prevPk = periodKey(r.tahun - 1, r.triwulan);
    const sek = sekLookup.get(`${pk}|${r.kode_sektor}`);
    const prevSek = sekLookup.get(`${prevPk}|${r.kode_sektor}`);
    const tot = totByPeriod.get(pk);
    const prevTot = totByPeriod.get(prevPk);
    const prevSub = subLookup.get(`${prevPk}|${r.kode_sektor}|${r.subsektor}`);
    const pq = prevQuarter(r.tahun, r.triwulan);
    const prevQSub = pq
      ? subLookup.get(`${periodKey(pq.tahun, pq.triwulan)}|${r.kode_sektor}|${r.subsektor}`)
      : undefined;

    const pangsaSektor = safeDivPct(r.adhb, sek?.adhb ?? null);
    const pangsaAdhb = safeDivPct(r.adhb, tot?.total_adhb ?? null);
    const pangsaAdhk = safeDivPct(r.adhk, tot?.total_adhk ?? null);
    const ihi = safeDivPct(r.adhb, r.adhk);

    const ctc = computeCtC(r.tahun, r.triwulan, (y, q) => {
      const rec = subAggMap.get(`${y}|${q}|${r.kode_sektor}|${r.subsektor}`);
      return rec && !rec.hasNullAdhk ? rec.row.adhk : null;
    });

    const sogSektor =
      r.adhk !== null &&
      prevSub?.adhk !== null &&
      prevSub?.adhk !== undefined &&
      prevSek?.adhk !== null &&
      prevSek?.adhk !== undefined &&
      prevSek.adhk !== 0
        ? ((r.adhk - prevSub.adhk) / prevSek.adhk) * 100.0
        : null;

    const sogTotal =
      r.adhk !== null &&
      prevSub?.adhk !== null &&
      prevSub?.adhk !== undefined &&
      prevTot?.total_adhk !== null &&
      prevTot?.total_adhk !== undefined &&
      prevTot.total_adhk !== 0
        ? ((r.adhk - prevSub.adhk) / prevTot.total_adhk) * 100.0
        : null;

    const metric: SubsektorMetric = {
      ...r,
      pangsa_sektor_pct: pangsaSektor,
      pangsa_adhb_pct: pangsaAdhb,
      pangsa_adhk_pct: pangsaAdhk,
      ihi,
      yoy_adhb_pct: safeGrowthPct(r.adhb, prevSub?.adhb ?? null),
      yoy_adhk_pct: safeGrowthPct(r.adhk, prevSub?.adhk ?? null),
      qtq_adhk_pct: r.triwulan === 0 ? null : safeGrowthPct(r.adhk, prevQSub?.adhk ?? null),
      ctc_adhk_pct: ctc,
      laju_ihi_pct: safeGrowthPct(ihi, prevSub?.ihi ?? null),
      delta_pangsa_pp:
        pangsaAdhb !== null && prevSub?.pangsa_adhb_pct !== null && prevSub?.pangsa_adhb_pct !== undefined
          ? pangsaAdhb - prevSub.pangsa_adhb_pct
          : null,
      delta_pangsa_sektor_pp:
        pangsaSektor !== null &&
        prevSub?.pangsa_sektor_pct !== null &&
        prevSub?.pangsa_sektor_pct !== undefined
          ? pangsaSektor - prevSub.pangsa_sektor_pct
          : null,
      sog_sektor_pp: sogSektor,
      sumber_pertumbuhan_pp: sogTotal,
    };
    subLookup.set(`${pk}|${r.kode_sektor}|${r.subsektor}`, metric);
    return metric;
  });

  const sub = [...subRaw].sort((a, b) => {
    if (b.tahun !== a.tahun) return b.tahun - a.tahun;
    if (b.triwulan !== a.triwulan) return b.triwulan - a.triwulan;
    if (a.kode_sektor !== b.kode_sektor) return a.kode_sektor.localeCompare(b.kode_sektor);
    return b.adhb - a.adhb;
  });

  // MAKRO (Primer/Sekunder/Tersier)
  const makMap = new Map<
    string,
    {
      tahun: number;
      triwulan: 0 | 1 | 2 | 3 | 4;
      kelompok_makro: string;
      adhb: number;
      adhk: number;
      hasNullAdhk: boolean;
      pangsa_adhb_pct: number;
      pangsa_adhk_pct: number;
      sogSum: number;
      hasSog: boolean;
      sekSet: Set<string>;
      jml_subsektor: number;
    }
  >();

  for (const s of sektorRaw) {
    const k = `${s.tahun}|${s.triwulan}|${s.kelompok_makro}`;
    const ex = makMap.get(k);
    if (!ex) {
      makMap.set(k, {
        tahun: s.tahun,
        triwulan: s.triwulan,
        kelompok_makro: s.kelompok_makro,
        adhb: s.adhb,
        adhk: s.adhk ?? 0,
        hasNullAdhk: s.adhk === null,
        pangsa_adhb_pct: s.pangsa_adhb_pct ?? 0,
        pangsa_adhk_pct: s.pangsa_adhk_pct ?? 0,
        sogSum: s.sumber_pertumbuhan_pp ?? 0,
        hasSog: s.sumber_pertumbuhan_pp !== null,
        sekSet: new Set([s.kode_sektor]),
        jml_subsektor: s.jml_subsektor,
      });
    } else {
      ex.adhb += s.adhb;
      if (s.adhk === null) ex.hasNullAdhk = true;
      else ex.adhk += s.adhk;
      ex.pangsa_adhb_pct += s.pangsa_adhb_pct ?? 0;
      ex.pangsa_adhk_pct += s.pangsa_adhk_pct ?? 0;
      if (s.sumber_pertumbuhan_pp !== null) {
        ex.sogSum += s.sumber_pertumbuhan_pp;
        ex.hasSog = true;
      }
      ex.sekSet.add(s.kode_sektor);
      ex.jml_subsektor += s.jml_subsektor;
    }
  }

  const makLookup = new Map<string, MakroMetric>();
  const makAsc = Array.from(makMap.values()).sort((a, b) =>
    a.tahun !== b.tahun
      ? a.tahun - b.tahun
      : a.triwulan !== b.triwulan
        ? a.triwulan - b.triwulan
        : a.kelompok_makro.localeCompare(b.kelompok_makro)
  );
  const makro: MakroMetric[] = makAsc.map((m) => {
    const adhkVal = m.hasNullAdhk ? null : m.adhk;
    const ihi = safeDivPct(m.adhb, adhkVal);
    const prev = makLookup.get(`${m.tahun - 1}|${m.triwulan}|${m.kelompok_makro}`);
    const metric: MakroMetric = {
      tahun: m.tahun,
      triwulan: m.triwulan,
      kelompok_makro: m.kelompok_makro,
      adhb: m.adhb,
      adhk: adhkVal,
      pangsa_adhb_pct: m.pangsa_adhb_pct,
      pangsa_adhk_pct: m.hasNullAdhk ? null : m.pangsa_adhk_pct,
      sumber_pertumbuhan_pp: m.hasSog ? m.sogSum : null,
      jml_sektor: m.sekSet.size,
      jml_subsektor: m.jml_subsektor,
      ihi,
      yoy_adhb_pct: safeGrowthPct(m.adhb, prev?.adhb ?? null),
      yoy_adhk_pct: safeGrowthPct(adhkVal, prev?.adhk ?? null),
      laju_ihi_pct: safeGrowthPct(ihi, prev?.ihi ?? null),
    };
    makLookup.set(`${m.tahun}|${m.triwulan}|${m.kelompok_makro}`, metric);
    return metric;
  });

  // Reconciliation audit per period
  const perPeriode: Record<string, PeriodReconciliation> = {};
  for (const rt of total) {
    const pk = periodKey(rt.tahun, rt.triwulan);
    const stSek = sektor.filter((s) => periodKey(s.tahun, s.triwulan) === pk);
    const sumPangsa =
      stSek.length > 0 ? stSek.reduce((a, s) => a + (s.pangsa_adhb_pct ?? 0), 0) : null;

    const missingSog = stSek.filter((s) => s.sumber_pertumbuhan_pp === null);
    const sogVerifiable = rt.yoy_adhk_pct !== null && missingSog.length === 0;
    const sumSog = stSek.some((s) => s.sumber_pertumbuhan_pp !== null)
      ? stSek.reduce((a, s) => a + (s.sumber_pertumbuhan_pp ?? 0), 0)
      : null;
    const selSog =
      sogVerifiable && sumSog !== null && rt.yoy_adhk_pct !== null
        ? Math.abs(sumSog - rt.yoy_adhk_pct)
        : null;

    const stSub = sub.filter((s) => periodKey(s.tahun, s.triwulan) === pk);
    const sumSubAdhb = stSub.reduce((a, s) => a + s.adhb, 0);
    const selRollup = Math.abs(sumSubAdhb - rt.total_adhb);

    perPeriode[pk] = {
      sum_pangsa: sumPangsa,
      pangsa_ok: sumPangsa !== null && Math.abs(sumPangsa - 100.0) < 1e-6,
      sum_sog: sumSog,
      yoy_makro: rt.yoy_adhk_pct,
      selisih_sog: selSog,
      sog_verifiable: sogVerifiable,
      sog_ok: !sogVerifiable || (selSog !== null && selSog < 1e-9),
      sog_note: !sogVerifiable
        ? rt.yoy_adhk_pct === null
          ? 'Tahun awal (belum ada periode pembanding)'
          : `Identitas tidak dapat diverifikasi: data sektor ${missingSog.map((m) => m.kode_sektor).join(', ')} tidak lengkap`
        : 'OK (selisih < 10⁻⁹)',
      selisih_rollup: selRollup,
      rollup_ok: selRollup < 1e-6,
    };
  }

  const maxSubPerSek = sektor.reduce((m, s) => Math.max(m, s.jml_subsektor), 0);

  return {
    sub,
    sektor,
    makro,
    total,
    audit_math: {
      has_penduduk: hasPenduduk,
      jml_duplikat: jmlDuplikat,
      has_multi_subsektor: maxSubPerSek > 1,
      per_periode: perPeriode,
    },
  };
}

function escapeLatexText(s: string): string {
  return s.replace(/[\\{}%$&#_^~]/g, '');
}

export function buildFormulaTrace(
  metric: 'yoy' | 'pangsa' | 'sog' | 'ihi' | 'hhi',
  params: {
    label: string;
    curAdhb?: number | null;
    curAdhk?: number | null;
    prevAdhk?: number | null;
    totalAdhb?: number | null;
    prevTotalAdhk?: number | null;
    result?: number | null;
    satuanIn: SatuanCode;
    satuanOut: SatuanCode;
    desimal?: number;
  }
): FormulaTrace {
  const dec = params.desimal ?? 2;
  const f = (v: number | null | undefined) =>
    formatNilaiSkala(v, params.satuanIn, params.satuanOut, dec, false);
  const safeLbl = escapeLatexText(params.label);

  if (metric === 'yoy') {
    return {
      title: `Pertumbuhan Riil YoY — ${params.label}`,
      latexFormula: String.raw`g^{\text{YoY}}_{t} = \left(\frac{\text{ADHK}_{t}}{\text{ADHK}_{t-1}} - 1\right) \times 100\%`,
      latexSubstitution: String.raw`g^{\text{YoY}}_{\text{${safeLbl}}} = \left(\frac{${f(params.curAdhk)}}{${f(params.prevAdhk)}} - 1\right) \times 100\% = ${formatAngkaId(params.result, dec, true)}\%`,
      resultFormatted: `${formatAngkaId(params.result, dec, true)}%`,
      interpretation: 'Mengukur perubahan volume produksi riil bebas inflasi dibanding periode yang sama tahun sebelumnya.',
    };
  }
  if (metric === 'pangsa') {
    return {
      title: `Pangsa ADHB — ${params.label}`,
      latexFormula: String.raw`s_{i,t} = \frac{\text{ADHB}_{i,t}}{\text{ADHB}_{\text{Total},t}} \times 100\%`,
      latexSubstitution: String.raw`s_{\text{${safeLbl}}} = \frac{${f(params.curAdhb)}}{${f(params.totalAdhb)}} \times 100\% = ${formatAngkaId(params.result, dec)}\%`,
      resultFormatted: `${formatAngkaId(params.result, dec)}%`,
      interpretation: 'Menunjukkan proporsi kontribusi nominal sektor terhadap total kue PDRB wilayah.',
    };
  }
  if (metric === 'sog') {
    return {
      title: `Sumber Pertumbuhan (SoG) — ${params.label}`,
      latexFormula: String.raw`\text{SoG}_{i,t} = \frac{\text{ADHK}_{i,t} - \text{ADHK}_{i,t-1}}{\text{ADHK}_{\text{Total},t-1}} \times 100`,
      latexSubstitution: String.raw`\text{SoG}_{\text{${safeLbl}}} = \frac{${f(params.curAdhk)} - ${f(params.prevAdhk)}}{${f(params.prevTotalAdhk)}} \times 100 = ${formatAngkaId(params.result, dec, true)}\text{ pp}`,
      resultFormatted: `${formatAngkaId(params.result, dec, true)} pp`,
      interpretation: 'Andil sektor dalam poin persentase terhadap laju pertumbuhan riil total PDRB.',
    };
  }
  if (metric === 'ihi') {
    return {
      title: `Indeks Harga Implisit (IHI) — ${params.label}`,
      latexFormula: String.raw`\text{IHI}_{t} = \frac{\text{ADHB}_{t}}{\text{ADHK}_{t}} \times 100`,
      latexSubstitution: String.raw`\text{IHI}_{\text{${safeLbl}}} = \frac{${f(params.curAdhb)}}{${f(params.curAdhk)}} \times 100 = ${formatAngkaId(params.result, dec)}`,
      resultFormatted: formatAngkaId(params.result, dec),
      interpretation: 'Mengukur perubahan tingkat harga produsen rata-rata relatif terhadap tahun dasar (100).',
    };
  }
  return {
    title: 'Indeks Konsentrasi Herfindahl-Hirschman (HHI)',
    latexFormula: String.raw`\text{HHI}_{t} = \sum_{i=1}^{17} \left(\frac{s_{i,t}}{100}\right)^2`,
    latexSubstitution: String.raw`\text{HHI}_{t} = ${formatAngkaId(params.result, 4)}`,
    resultFormatted: formatAngkaId(params.result, 4),
    interpretation: '< 0,15 terdiversifikasi · 0,15–0,25 moderat · > 0,25 sangat terkonsentrasi.',
  };
}

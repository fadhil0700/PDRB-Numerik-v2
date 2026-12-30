import { computeHierarchicalPdrb } from '../pdrb';
import type { CleanPdrbRow } from '../types/domain';

export interface DiffCellRow {
  key: string;
  tahun: number;
  kode_sektor: string;
  nama_sektor: string;
  subsektor: string;
  adhbBefore: number | null;
  adhbAfter: number | null;
  deltaAdhb: number | null;
  adhkBefore: number | null;
  adhkAfter: number | null;
  deltaAdhk: number | null;
  yoyBeforePct: number | null;
  yoyAfterPct: number | null;
  deltaYoyPp: number | null;
  changed: boolean;
}

export interface RevisionDiffSummary {
  totalCells: number;
  changedCells: number;
  macroShifts: Array<{
    tahun: number;
    yoyBeforePct: number | null;
    yoyAfterPct: number | null;
    deltaYoyPp: number | null;
    deltaAdhb: number;
  }>;
  rows: DiffCellRow[];
}

export function computeRevisionDiff(
  beforeRows: CleanPdrbRow[],
  afterRows: CleanPdrbRow[]
): RevisionDiffSummary {
  const calcB = computeHierarchicalPdrb(beforeRows);
  const calcA = computeHierarchicalPdrb(afterRows);

  const mapB = new Map(
    calcB.sub.map((r) => [`${r.tahun}|${r.kode_sektor}|${r.subsektor}`, r])
  );
  const mapA = new Map(
    calcA.sub.map((r) => [`${r.tahun}|${r.kode_sektor}|${r.subsektor}`, r])
  );
  const allKeys = Array.from(new Set([...mapB.keys(), ...mapA.keys()])).sort();

  const rows: DiffCellRow[] = allKeys.map((key) => {
    const b = mapB.get(key);
    const a = mapA.get(key);
    const adhbB = b?.adhb ?? null;
    const adhbA = a?.adhb ?? null;
    const adhkB = b?.adhk ?? null;
    const adhkA = a?.adhk ?? null;
    const yoyB = b?.yoy_adhk_pct ?? null;
    const yoyA = a?.yoy_adhk_pct ?? null;
    const deltaAdhb = adhbB !== null && adhbA !== null ? adhbA - adhbB : null;
    const deltaAdhk = adhkB !== null && adhkA !== null ? adhkA - adhkB : null;
    const deltaYoyPp = yoyB !== null && yoyA !== null ? yoyA - yoyB : null;

    const changed =
      adhbB === null ||
      adhbA === null ||
      Math.abs((adhbA ?? 0) - (adhbB ?? 0)) > 1e-6 ||
      Math.abs((adhkA ?? 0) - (adhkB ?? 0)) > 1e-6;

    return {
      key,
      tahun: a?.tahun ?? b?.tahun ?? 0,
      kode_sektor: a?.kode_sektor ?? b?.kode_sektor ?? '—',
      nama_sektor: a?.nama_sektor ?? b?.nama_sektor ?? '—',
      subsektor: a?.subsektor ?? b?.subsektor ?? '—',
      adhbBefore: adhbB,
      adhbAfter: adhbA,
      deltaAdhb,
      adhkBefore: adhkB,
      adhkAfter: adhkA,
      deltaAdhk,
      yoyBeforePct: yoyB,
      yoyAfterPct: yoyA,
      deltaYoyPp,
      changed,
    };
  });

  const totBMap = new Map(calcB.total.map((t) => [t.tahun, t]));
  const totAMap = new Map(calcA.total.map((t) => [t.tahun, t]));
  const years = Array.from(new Set([...totBMap.keys(), ...totAMap.keys()])).sort((a, b) => a - b);

  const macroShifts = years.map((tahun) => {
    const tb = totBMap.get(tahun);
    const ta = totAMap.get(tahun);
    const yB = tb?.yoy_adhk_pct ?? null;
    const yA = ta?.yoy_adhk_pct ?? null;
    return {
      tahun,
      yoyBeforePct: yB,
      yoyAfterPct: yA,
      deltaYoyPp: yB !== null && yA !== null ? yA - yB : null,
      deltaAdhb: (ta?.total_adhb ?? 0) - (tb?.total_adhb ?? 0),
    };
  });

  return {
    totalCells: rows.length,
    changedCells: rows.filter((r) => r.changed).length,
    macroShifts,
    rows,
  };
}

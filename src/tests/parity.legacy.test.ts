import { describe, it, expect } from 'vitest';
import cleanGolden from './fixtures/golden/clean_sim.json';
import dirtyGolden from './fixtures/golden/dirty_sim.json';
import rawDerivGolden from './fixtures/golden/raw_derivation.json';
import wideGolden from './fixtures/golden/wide_bps.json';
import { fuzzyMapColumns, processRawRows, unpivotWideTable } from '../core/ingestion';
import { computeHierarchicalPdrb } from '../core/pdrb';
import { bangunIndeksDariInflasi } from '../core/derivation';
import type { RawRow } from '../core/types/domain';

function expectRelClose(actual: number | null, expected: number | null, tol = 1e-6) {
  if (expected === null) {
    expect(actual).toBeNull();
    return;
  }
  expect(actual).not.toBeNull();
  const denom = Math.max(Math.abs(expected), 1);
  expect(Math.abs((actual as number) - expected) / denom).toBeLessThan(tol);
}

describe('parity.legacy — golden fixture parity Python -> TypeScript (<1e-6)', () => {
  it('1. clean_sim: cocok 100% jumlah baris, total ADHB/ADHK, YoY, IHI', () => {
    const raw = cleanGolden.input_rows as RawRow[];
    const { mapping } = fuzzyMapColumns(Object.keys(raw[0]!));
    const { clean, dropped } = processRawRows(raw, mapping, { metodeHitung: 'direct' });
    expect(clean.length).toBe(cleanGolden.clean_count);
    expect(dropped.length).toBe(cleanGolden.audit_count);

    const calc = computeHierarchicalPdrb(clean);
    for (const gt of cleanGolden.calc.total) {
      const ts = calc.total.find((t) => t.tahun === gt.tahun)!;
      expectRelClose(ts.total_adhb, gt.total_adhb);
      expectRelClose(ts.total_adhk, gt.total_adhk);
      expectRelClose(ts.yoy_adhk_pct, gt.yoy_adhk_pct);
      expectRelClose(ts.ihi, gt.ihi);
    }
  });

  it('2. dirty_sim: menyaring baris TOTAL & catatan identik dengan Python', () => {
    const raw = dirtyGolden.input_rows as RawRow[];
    const { mapping } = fuzzyMapColumns(Object.keys(raw[0]!));
    const { clean, dropped } = processRawRows(raw, mapping, { metodeHitung: 'direct' });
    expect(clean.length).toBe(dirtyGolden.clean_count);
    expect(dropped.length).toBe(dirtyGolden.audit_count);

    const calc = computeHierarchicalPdrb(clean);
    for (const gt of dirtyGolden.calc.total) {
      const ts = calc.total.find((t) => t.tahun === gt.tahun)!;
      expectRelClose(ts.total_adhb, gt.total_adhb);
      expectRelClose(ts.total_adhk, gt.total_adhk);
    }
  });

  it('3. raw_derivation (produksi_harga + revaluasi): parity < 1e-6', () => {
    const raw = rawDerivGolden.input_rows as RawRow[];
    const { mapping } = fuzzyMapColumns(Object.keys(raw[0]!));
    const { clean } = processRawRows(raw, mapping, {
      metodeHitung: 'produksi_harga',
      metodeAdhkProduksi: 'revaluasi',
    });
    expect(clean.length).toBe(rawDerivGolden.clean_count);
    const calc = computeHierarchicalPdrb(clean);
    for (const gt of rawDerivGolden.calc.total) {
      const ts = calc.total.find((t) => t.tahun === gt.tahun)!;
      expectRelClose(ts.total_adhb, gt.total_adhb);
      expectRelClose(ts.total_adhk, gt.total_adhk);
    }
  });

  it('4. wide_bps + deflasi indeks inflasi: parity < 1e-4 (PRD 7.4 unrounded float64)', () => {
    const unpivoted = unpivotWideTable(wideGolden.wide_rows as RawRow[], 'adhb');
    const { mapping } = fuzzyMapColumns(Object.keys(unpivoted[0]!));
    const infMap: Record<number, number> = {};
    for (let y = 2010; y <= 2023; y++) infMap[y] = 3.0;
    const { indeks } = bangunIndeksDariInflasi([2021, 2022, 2023], infMap, 2010);
    const { clean } = processRawRows(unpivoted, mapping, {
      metodeHitung: 'deflasi_dari_adhb',
      indeksHargaMap: indeks,
      tahunDasar: 2010,
    });
    expect(clean.length).toBe(wideGolden.clean_count);
    const calc = computeHierarchicalPdrb(clean);
    for (const gt of wideGolden.calc.total) {
      const ts = calc.total.find((t) => t.tahun === gt.tahun)!;
      expectRelClose(ts.total_adhb, gt.total_adhb, 1e-4);
      expectRelClose(ts.total_adhk, gt.total_adhk, 1e-4);
    }
  });
});

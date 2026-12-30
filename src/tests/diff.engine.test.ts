import { describe, it, expect } from 'vitest';
import { computeRevisionDiff } from '../core/diff';
import type { CleanPdrbRow } from '../core/types/domain';

function mk(tahun: number, adhb: number, adhk: number): CleanPdrbRow {
  return {
    tahun,
    triwulan: 0,
    tahun_dasar: 2010,
    kode_sektor: 'C',
    nama_sektor: 'Industri Pengolahan',
    kelompok_makro: 'Sekunder',
    kode_sub: 'C.00',
    subsektor: 'Industri',
    match_level: 'test',
    matched_keyword: '',
    adhb,
    adhk,
    satuan: 'JUTA_RP',
    penduduk: null,
    status_data: 'SEMENTARA',
    metode_derivasi: 'direct',
    metode_label: 'direct',
  };
}

describe('diff.engine — perubahan sel & pergeseran pertumbuhan agregat', () => {
  it('mendeteksi revisi nilai & menghitung delta YoY agregat', () => {
    const before = [mk(2022, 1000, 1000), mk(2023, 1080, 1050)]; // YoY 5.0%
    const after = [mk(2022, 1000, 1000), mk(2023, 1100, 1060)]; // YoY 6.0%
    const diff = computeRevisionDiff(before, after);
    expect(diff.changedCells).toBe(1);
    const shift2023 = diff.macroShifts.find((m) => m.tahun === 2023)!;
    expect(shift2023.deltaYoyPp).toBeCloseTo(1.0, 9);
  });
});

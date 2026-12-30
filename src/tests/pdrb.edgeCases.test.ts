import { describe, it, expect } from 'vitest';
import { computeHierarchicalPdrb } from '../core/pdrb';
import { BaseYearMismatchError } from '../core/types/errors';
import { isTotalOrNoteRow } from '../core/constants/totalRowRegex';
import type { CleanPdrbRow } from '../core/types/domain';

const sampleRow = (over: Partial<CleanPdrbRow> = {}): CleanPdrbRow => ({
  tahun: 2022,
  triwulan: 0,
  tahun_dasar: 2010,
  kode_sektor: 'A',
  nama_sektor: 'Pertanian',
  kelompok_makro: 'Primer',
  kode_sub: 'A.1',
  subsektor: 'Pangan',
  match_level: 'test',
  matched_keyword: '',
  adhb: 100,
  adhk: 80,
  satuan: 'JUTA_RP',
  penduduk: null,
  status_data: 'TETAP',
  metode_derivasi: 'direct',
  metode_label: 'direct',
  ...over,
});

describe('pdrb.edgeCases — guardrail, penyebut 0, tahun dasar, baris rekap, CtC', () => {
  it('tahun pertama YoY/SoG = null, CtC & QtQ pada tahunan = null', () => {
    const res = computeHierarchicalPdrb([sampleRow({ tahun: 2021 })]);
    expect(res.total[0]!.yoy_adhk_pct).toBeNull();
    expect(res.total[0]!.ctc_adhk_pct).toBeNull();
    expect(res.total[0]!.qtq_adhk_pct).toBeNull();
  });

  it('penyebut nol menghasilkan null, bukan Infinity atau NaN', () => {
    const res = computeHierarchicalPdrb([
      sampleRow({ tahun: 2021, adhb: 0, adhk: 0 }),
      sampleRow({ tahun: 2022, adhb: 100, adhk: 50 }),
    ]);
    const t2022 = res.total.find((t) => t.tahun === 2022)!;
    expect(t2022.yoy_adhk_pct).toBeNull();
    expect(res.total[0]!.ihi).toBeNull();
  });

  it('campuran tahun_dasar melempar BaseYearMismatchError', () => {
    expect(() =>
      computeHierarchicalPdrb([
        sampleRow({ tahun: 2021, tahun_dasar: 2010 }),
        sampleRow({ tahun: 2022, tahun_dasar: 2015 }),
      ])
    ).toThrow(BaseYearMismatchError);
  });

  it('baris rekap terfilter, namun baris berkode katalog valid tidak terfilter', () => {
    expect(isTotalOrNoteRow('Grand Total', false)).toBe(true);
    expect(isTotalOrNoteRow('Produk Domestik Regional Bruto', false)).toBe(true);
    expect(isTotalOrNoteRow('SUB-TOTAL', false)).toBe(true);
    expect(isTotalOrNoteRow('Catatan: * sementara', false)).toBe(true);
    expect(isTotalOrNoteRow('Jumlah Jasa Total', true)).toBe(false);
  });
});

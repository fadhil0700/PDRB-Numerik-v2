import { describe, it, expect } from 'vitest';
import { computeHierarchicalPdrb } from '../core/pdrb';
import type { CleanPdrbRow } from '../core/types/domain';

describe('pdrb.hierarchy — rollup bottom-up subsektor -> sektor -> total', () => {
  it('menjumlahkan subsektor ke sektor dan sektor ke total secara eksak', () => {
    const base: Omit<CleanPdrbRow, 'kode_sektor' | 'nama_sektor' | 'kode_sub' | 'subsektor' | 'adhb' | 'adhk'> = {
      tahun: 2023,
      triwulan: 0,
      tahun_dasar: 2010,
      kelompok_makro: 'Primer',
      match_level: 'test',
      matched_keyword: '',
      satuan: 'JUTA_RP',
      penduduk: null,
      status_data: 'TETAP',
      metode_derivasi: 'direct',
      metode_label: 'direct',
    };
    const rows: CleanPdrbRow[] = [
      { ...base, kode_sektor: 'A', nama_sektor: 'Pertanian', kode_sub: 'A.1', subsektor: 'Pangan', adhb: 120, adhk: 80 },
      { ...base, kode_sektor: 'A', nama_sektor: 'Pertanian', kode_sub: 'A.2', subsektor: 'Hortikultura', adhb: 80, adhk: 50 },
      { ...base, kelompok_makro: 'Sekunder', kode_sektor: 'C', nama_sektor: 'Industri', kode_sub: 'C.1', subsektor: 'Makanan', adhb: 300, adhk: 200 },
    ];
    const res = computeHierarchicalPdrb(rows);
    const sekA = res.sektor.find((s) => s.kode_sektor === 'A')!;
    expect(sekA.adhb).toBe(200);
    expect(sekA.adhk).toBe(130);
    expect(sekA.jml_subsektor).toBe(2);
    expect(res.total[0]!.total_adhb).toBe(500);
    expect(res.audit_math.per_periode['2023']!.rollup_ok).toBe(true);
  });
});

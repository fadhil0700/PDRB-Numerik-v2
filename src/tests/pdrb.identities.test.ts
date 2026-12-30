import { describe, it, expect } from 'vitest';
import { computeHierarchicalPdrb } from '../core/pdrb';
import type { CleanPdrbRow } from '../core/types/domain';

function mkRow(overrides: Partial<CleanPdrbRow>): CleanPdrbRow {
  return {
    tahun: 2022,
    triwulan: 0,
    tahun_dasar: 2010,
    kode_sektor: 'A',
    nama_sektor: 'Pertanian, Kehutanan, dan Perikanan',
    kelompok_makro: 'Primer',
    kode_sub: 'A.1',
    subsektor: 'Tanaman Pangan',
    match_level: 'test',
    matched_keyword: '',
    adhb: 100,
    adhk: 100,
    satuan: 'JUTA_RP',
    penduduk: 1000,
    status_data: 'TETAP',
    metode_derivasi: 'direct',
    metode_label: 'direct',
    ...overrides,
  };
}

describe('pdrb.identities — identitas akuntansi & skala per kapita', () => {
  it('memenuhi ∑ pangsa = 100, ∑ SoG = YoY total (<1e-9), IHI tahun dasar = 100', () => {
    const rows: CleanPdrbRow[] = [
      mkRow({ tahun: 2010, kode_sektor: 'A', kode_sub: 'A.1', adhb: 400, adhk: 400, penduduk: 1000 }),
      mkRow({ tahun: 2010, kode_sektor: 'C', nama_sektor: 'Industri Pengolahan', kelompok_makro: 'Sekunder', kode_sub: 'C.1', subsektor: 'Makanan', adhb: 600, adhk: 600, penduduk: 1000 }),
      mkRow({ tahun: 2011, kode_sektor: 'A', kode_sub: 'A.1', adhb: 440, adhk: 420, penduduk: 1000 }),
      mkRow({ tahun: 2011, kode_sektor: 'C', nama_sektor: 'Industri Pengolahan', kelompok_makro: 'Sekunder', kode_sub: 'C.1', subsektor: 'Makanan', adhb: 700, adhk: 660, penduduk: 1000 }),
    ];

    const res = computeHierarchicalPdrb(rows);
    const t2010 = res.total.find((t) => t.tahun === 2010)!;
    const t2011 = res.total.find((t) => t.tahun === 2011)!;
    expect(t2010.ihi).toBeCloseTo(100, 9);
    expect(t2011.yoy_adhk_pct).toBeCloseTo(8.0, 9);

    const chk = res.audit_math.per_periode['2011']!;
    expect(chk.sum_pangsa).toBeCloseTo(100, 9);
    expect(chk.pangsa_ok).toBe(true);
    expect(chk.selisih_sog!).toBeLessThan(1e-9);
    expect(chk.sog_ok).toBe(true);

    // Skala per kapita: 1000 Juta Rp / 1000 jiwa = 1.000.000 Rp/jiwa
    expect(t2010.pdrb_per_kapita_adhb_rp).toBeCloseTo(1_000_000, 6);

    // Cek skala MILIAR_RP
    const rowsMiliar = rows.map((r) => ({ ...r, satuan: 'MILIAR_RP' as const }));
    const resM = computeHierarchicalPdrb(rowsMiliar);
    expect(resM.total[0]!.pdrb_per_kapita_adhb_rp).toBeCloseTo(1_000_000_000, 6);
  });
});

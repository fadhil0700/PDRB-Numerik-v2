import { describe, it, expect } from 'vitest';
import { detectSeriesAnomalies, computeCagr } from '../core/anomaly';
import { buatNarasiMakro } from '../core/narrative';
import { computeHierarchicalPdrb } from '../core/pdrb';
import type { CleanPdrbRow } from '../core/types/domain';

describe('anomaly.narrative — deteksi anomali & narasi deterministik', () => {
  it('memicu tingkat tinggi untuk kontraksi < -5% dan sedang untuk -2%', () => {
    const seri = [
      { tahun: 2020, yoy_adhk_pct: -6.5, yoy_adhb_pct: -5.0, ihi: 140, laju_ihi_pct: 1.5, delta_pangsa_pp: -2.5 },
      { tahun: 2021, yoy_adhk_pct: -2.0, yoy_adhb_pct: 4.0, ihi: 155, laju_ihi_pct: 11.0, delta_pangsa_pp: 0.2 },
    ];
    const items = detectSeriesAnomalies(seri, [], 'Transportasi');
    expect(items.some((a) => a.tingkat === 'tinggi' && a.tahun === '2020')).toBe(true);
    expect(items.some((a) => a.tingkat === 'sedang' && a.tahun === '2021')).toBe(true);
    expect(items.some((a) => a.judul.includes('Tekanan harga implisit'))).toBe(true);
    expect(items.some((a) => a.judul.includes('Pergeseran pangsa'))).toBe(true);
  });

  it('menghitung CAGR tepat dan menghasilkan narasi makro yang hanya merujuk sektor nyata', () => {
    expect(computeCagr([{ tahun: 2020, value: 100 }, { tahun: 2022, value: 121 }])).toBeCloseTo(10, 8);
    expect(computeCagr([{ tahun: 2020, value: 0 }, { tahun: 2022, value: 121 }])).toBeNull();

    const row = (tahun: number, adhb: number, adhk: number): CleanPdrbRow => ({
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
      status_data: 'TETAP',
      metode_derivasi: 'direct',
      metode_label: 'direct',
    });
    const calc = computeHierarchicalPdrb([row(2022, 1000, 700), row(2023, 1100, 770)]);
    const nar = buatNarasiMakro(calc.total, calc.sektor, calc.makro, {
      tahunFokus: 2023,
      wilayah: 'Purwakarta',
      satuanIn: 'JUTA_RP',
      satuanOut: 'JUTA_RP',
      desimal: 2,
    });
    expect(nar.ringkasan).toContain('+10,00%');
    expect(nar.solusiDisclaimer).toContain('bukan rekomendasi kebijakan resmi');
  });
});

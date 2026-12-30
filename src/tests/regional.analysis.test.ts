import { describe, it, expect } from 'vitest';
import {
  classifyKlassenPoint,
  computeLocationQuotient,
  computeShiftShare,
} from '../core/regional';
import type { SektorMetric } from '../core/types/domain';

function mkSek(kode: string, adhk: number, tahun = 2023): SektorMetric {
  return {
    tahun,
    triwulan: 0,
    tahun_dasar: 2010,
    kode_sektor: kode,
    nama_sektor: `Sektor ${kode}`,
    kelompok_makro: 'Sekunder',
    adhb: adhk * 1.5,
    adhk,
    satuan: 'JUTA_RP',
    penduduk: null,
    jml_subsektor: 1,
    status_data: 'TETAP',
    metode_label: 'direct',
    pangsa_adhb_pct: null,
    pangsa_adhk_pct: null,
    ihi: 150,
    yoy_adhb_pct: null,
    yoy_adhk_pct: null,
    qtq_adhk_pct: null,
    ctc_adhk_pct: null,
    laju_ihi_pct: null,
    delta_pangsa_pp: null,
    sumber_pertumbuhan_pp: null,
  };
}

describe('regional.analysis — LQ, Klassen 4 kuadran & Shift-Share', () => {
  it('menghitung LQ Basis (>1) dan Non-Basis (<=1)', () => {
    const d = [mkSek('C', 60), mkSek('A', 40)];
    const r = [mkSek('C', 300), mkSek('A', 700)];
    const lq = computeLocationQuotient(d, r, 'adhk');
    const c = lq.find((x) => x.kode === 'C')!;
    const a = lq.find((x) => x.kode === 'A')!;
    expect(c.lq).toBeCloseTo(2.0, 9);
    expect(c.status).toBe('Basis');
    expect(a.lq).toBeCloseTo(0.4 / 0.7, 9);
    expect(a.status).toBe('Non-Basis');
  });

  it('mengklasifikasikan 4 kuadran Klassen termasuk kasus batas tepat sama', () => {
    expect(classifyKlassenPoint(6, 5, 20, 10)).toBe('I: Maju & Tumbuh Pesat');
    expect(classifyKlassenPoint(4, 5, 20, 10)).toBe('II: Maju tapi Tertekan');
    expect(classifyKlassenPoint(6, 5, 5, 10)).toBe('III: Potensial / Berkembang Cepat');
    expect(classifyKlassenPoint(4, 5, 5, 10)).toBe('IV: Relatif Tertinggal');
    // Kasus batas tepat sama masuk "tidak lebih besar"
    expect(classifyKlassenPoint(5, 5, 10, 10)).toBe('IV: Relatif Tertinggal');
  });

  it('identitas Shift-Share N_i + M_i + C_i = E_1 - E_0 (<1e-9)', () => {
    const d0 = [mkSek('A', 100, 2020), mkSek('C', 300, 2020)];
    const d1 = [mkSek('A', 112, 2024), mkSek('C', 390, 2024)];
    const r0 = [mkSek('A', 1000, 2020), mkSek('C', 2000, 2020)];
    const r1 = [mkSek('A', 1100, 2024), mkSek('C', 2500, 2024)];
    const ss = computeShiftShare(d0, d1, r0, r1);
    expect(ss.length).toBe(2);
    for (const row of ss) {
      expect(row.identityResidual).toBeLessThan(1e-9);
    }
  });
});

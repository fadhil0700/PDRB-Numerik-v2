import { describe, it, expect } from 'vitest';
import {
  SEKTOR_MASTER,
  SUBSEKTOR_MASTER,
  normalisasiKodeSektor,
  classifyTwoLevel,
  ambilInfoMetodologi,
} from '../core/catalog';

describe('catalog.classification — 17 sektor & 2-level KBLI', () => {
  it('memiliki tepat 17 sektor termasuk M,N dan R,S,T,U serta >= 62 subsektor', () => {
    expect(SEKTOR_MASTER.length).toBe(17);
    const kodes = SEKTOR_MASTER.map((s) => s.kode);
    expect(kodes).toContain('M,N');
    expect(kodes).toContain('R,S,T,U');
    expect(SUBSEKTOR_MASTER.length).toBeGreaterThanOrEqual(62);
  });

  it('menormalisasi variasi kode sektor termasuk C., m, r-u', () => {
    expect(normalisasiKodeSektor('c')).toBe('C');
    expect(normalisasiKodeSektor('C.')).toBe('C');
    expect(normalisasiKodeSektor('m')).toBe('M,N');
    expect(normalisasiKodeSektor('r-u')).toBe('R,S,T,U');
    expect(normalisasiKodeSektor('R,S,T,U')).toBe('R,S,T,U');
  });

  it('mengklasifikasi subsektor via keyword tanpa kode sektor', () => {
    const m1 = classifyTwoLevel('', 'Tanaman Pangan');
    expect(m1.kode_sektor).toBe('A');
    expect(m1.match_level).toBe('subsektor_keyword');

    const m2 = classifyTwoLevel('', 'Telekomunikasi');
    expect(m2.kode_sektor).toBe('J');

    const m3 = classifyTwoLevel('C', 'Industri Makanan dan Minuman');
    expect(m3.kode_sektor).toBe('C');
    expect(ambilInfoMetodologi('C', m3.kode_sub).ruang_lingkup.length).toBeGreaterThan(10);
  });
});

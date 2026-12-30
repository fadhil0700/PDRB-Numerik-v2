import { describe, it, expect } from 'vitest';
import {
  bangunIndeksDariInflasi,
  deriveRow,
  deteksiRekomendasiMetode,
  hitungKalkulatorMandiri,
} from '../core/derivation';

describe('derivation.methods — 6 metode BPS & indeks inflasi', () => {
  it('membangun indeks maju & mundur dari tahun dasar = 100 tanpa pembulatan', () => {
    const { indeks } = bangunIndeksDariInflasi(
      [2009, 2010, 2011, 2012],
      { 2010: 5, 2011: 10, 2012: 10 },
      2010
    );
    expect(indeks[2010]).toBe(100);
    expect(indeks[2011]).toBeCloseTo(110, 10);
    expect(indeks[2012]).toBeCloseTo(121, 10);
    expect(indeks[2009]).toBeCloseTo(100 / 1.05, 10);
  });

  it('menjalankan seluruh 6 metode derivasi dengan tepat', () => {
    expect(deriveRow({ metode: 'direct', adhb_raw: 150, adhk_raw: 100 }).adhk).toBe(100);
    expect(deriveRow({ metode: 'deflasi_dari_adhb', adhb_raw: 150, indeks_harga: 150 }).adhk).toBeCloseTo(100, 9);
    expect(deriveRow({ metode: 'reflasi_dari_adhk', adhk_raw: 100, indeks_harga: 150 }).adhb).toBeCloseTo(150, 9);

    const prod = deriveRow({
      metode: 'produksi_harga',
      volume: 1000,
      harga_berlaku: 5000,
      harga_dasar: 3000,
      rasio_ntb: 0.5,
      metode_adhk_produksi: 'revaluasi',
    });
    expect(prod.adhb).toBe(2_500_000);
    expect(prod.adhk).toBe(1_500_000);

    const ntb = deriveRow({
      metode: 'ntb_output_biaya',
      output_val: 500,
      konsumsi_antara: 200,
      indeks_harga: 150,
    });
    expect(ntb.adhb).toBe(300);
    expect(ntb.adhk).toBeCloseTo(200, 9);

    const biaya = deriveRow({
      metode: 'pendekatan_biaya',
      belanja_pegawai: 100,
      surplus_usaha: 50,
      penyusutan: 30,
      pajak_neto: 20,
      indeks_harga: 100,
    });
    expect(biaya.adhb).toBe(200);
    expect(biaya.adhk).toBe(200);
  });

  it('mengembalikan null + alasan saat komponen wajib kurang (bukan 0)', () => {
    const res = deriveRow({ metode: 'deflasi_dari_adhb', adhb_raw: 100, indeks_harga: null });
    expect(res.adhk).toBeNull();
    expect(res.alasanGagal).toBeTruthy();
  });

  it('deteksi rekomendasi metode & kalkulator mandiri bekerja', () => {
    expect(deteksiRekomendasiMetode({ adhb: 'ADHB', adhk: null })).toBe('deflasi_dari_adhb');
    expect(deteksiRekomendasiMetode({ volume: 'Q', harga_berlaku: 'P' })).toBe('produksi_harga');
    const k = hitungKalkulatorMandiri('revaluasi', { volume: 10, harga_berlaku: 20, harga_dasar: 10, rasio_ntb: 0.5 });
    expect(k.adhb).toBe(100);
    expect(k.adhk).toBe(50);
    expect(k.ihi).toBe(200);
  });
});

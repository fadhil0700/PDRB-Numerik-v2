import { describe, it, expect } from 'vitest';
import {
  parseNumberAndStatus,
  validateFileBuffer,
  unpivotWideTable,
  mergeWideAdhbAdhk,
} from '../core/ingestion';
import { InvalidFileSignatureError } from '../core/types/errors';

describe('ingestion.security — normalizer, status bintang, magic bytes, wide unpivot', () => {
  it('menormalisasi seluruh format angka & tanda bintang sesuai PRD 7.3', () => {
    const r1 = parseNumberAndStatus('47.918.050,39**', 'Indonesia');
    expect(r1.value).toBeCloseTo(47918050.39, 6);
    expect(r1.status).toBe('SANGAT_SEMENTARA');

    const r2 = parseNumberAndStatus('1,234.56', 'Internasional');
    expect(r2.value).toBeCloseTo(1234.56, 6);

    const r3 = parseNumberAndStatus('1.234', 'Indonesia');
    expect(r3.value).toBe(1234);

    const r4 = parseNumberAndStatus('(1.234,5)', 'Indonesia');
    expect(r4.value).toBeCloseTo(-1234.5, 6);

    for (const empty of ['-', 'NA', 'n.a.', '…', '']) {
      expect(parseNumberAndStatus(empty).value).toBeNull();
    }
  });

  it('menolak file .xlsx palsu dan CSV berisi NUL byte', () => {
    expect(() => validateFileBuffer(new Uint8Array([0x00, 0x01, 0x02, 0x03]), 'fake.xlsx')).toThrow(
      InvalidFileSignatureError
    );
    expect(() => validateFileBuffer(new Uint8Array([0x41, 0x00, 0x42]), 'bad.csv')).toThrow(
      InvalidFileSignatureError
    );
    expect(validateFileBuffer(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'ok.xlsx').kind).toBe('xlsx');
  });

  it('unpivot tabel wide BPS & menggabungkan sheet ADHB + ADHK', () => {
    const wideB = [{ Kategori: 'A', 'Lapangan Usaha': 'Tanaman Pangan', '2022*': '100,00', '2023**': '110,00' }];
    const wideK = [{ Kategori: 'A', 'Lapangan Usaha': 'Tanaman Pangan', '2022*': '70,00', '2023**': '75,00' }];
    const unp = unpivotWideTable(wideB, 'adhb');
    expect(unp.length).toBe(2);
    expect(unp[0]!.status_angka).toBe('SEMENTARA');
    expect(unp[1]!.status_angka).toBe('SANGAT_SEMENTARA');

    const merged = mergeWideAdhbAdhk(wideB, wideK);
    expect(merged[0]!.adhk).toBe('70,00');
    expect(merged[1]!.adhk).toBe('75,00');
  });
});

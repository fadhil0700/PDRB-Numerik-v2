import { describe, it, expect } from 'vitest';
import {
  sanitizeSpreadsheetString,
  buildWorkbook6Sheets,
  headerTahunBps,
} from '../core/export';
import { computeHierarchicalPdrb } from '../core/pdrb';
import type { CleanPdrbRow } from '../core/types/domain';

describe('export.sanitization — formula injection, 6 sheet berumus, header BPS', () => {
  it('menetralisir string formula injection tanpa menyentuh angka negatif number', () => {
    expect(sanitizeSpreadsheetString('=CMD|"/c calc"!A0')).toBe("'=CMD|\"/c calc\"!A0");
    expect(sanitizeSpreadsheetString('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeSpreadsheetString('-123')).toBe("'-123");
    expect(sanitizeSpreadsheetString('@evil')).toBe("'@evil");
    expect(sanitizeSpreadsheetString(-123.45)).toBe(-123.45);
    expect(headerTahunBps(2023, 'SEMENTARA')).toBe('2023*');
    expect(headerTahunBps(2024, 'SANGAT_SEMENTARA')).toBe('2024**');
  });

  it('membangun workbook 6 sheet dengan rumus hidup pada Pangsa/Pertumbuhan/Deflator & Lampiran BPS', async () => {
    const mk = (tahun: number, adhb: number, adhk: number, status: 'TETAP' | 'SEMENTARA'): CleanPdrbRow => ({
      tahun,
      triwulan: 0,
      tahun_dasar: 2010,
      kode_sektor: 'A',
      nama_sektor: 'Pertanian',
      kelompok_makro: 'Primer',
      kode_sub: 'A.00',
      subsektor: 'Pertanian',
      match_level: 'test',
      matched_keyword: '',
      adhb,
      adhk,
      satuan: 'JUTA_RP',
      penduduk: null,
      status_data: status,
      metode_derivasi: 'direct',
      metode_label: 'direct',
    });
    const calc = computeHierarchicalPdrb([mk(2022, 100, 80, 'TETAP'), mk(2023, 120, 90, 'SEMENTARA')]);
    const wb = await buildWorkbook6Sheets({
      wilayah: 'Purwakarta',
      calc,
      satuanIn: 'JUTA_RP',
      satuanOut: 'JUTA_RP',
      isSintetis: true,
    });
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Ringkasan_Makro',
      'Data_Bersih',
      'Pangsa_ADHB',
      'Pertumbuhan_SoG',
      'Deflator_Implisit',
      'Lampiran_Tabel_BPS',
    ]);
    const ws3 = wb.getWorksheet('Pangsa_ADHB')!;
    const cellFormula = ws3.getCell('D2').value as { formula?: string };
    expect(cellFormula.formula).toContain('/C');

    const ws6 = wb.getWorksheet('Lampiran_Tabel_BPS')!;
    expect(ws6.getRow(3).getCell(4).value).toBe('2023*');
  });
});

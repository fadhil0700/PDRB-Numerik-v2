import ExcelJS from 'exceljs';
import { KBLI_ORDER } from '../catalog';
import { faktorKonversi, SATUAN_LABEL } from '../constants/units';
import type {
  HierarchicalCalcResult,
  SatuanCode,
  StatusData,
} from '../types/domain';

/**
 * Cegah Excel/CSV formula injection (PRD 9.1):
 * Prefiks "'" untuk string berawalan =, +, -, @, \t, \r. Angka negatif number tidak disentuh.
 */
export function sanitizeSpreadsheetString(val: unknown): string | number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const s = String(val);
  if (s.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(s[0]!)) {
    return "'" + s;
  }
  return s;
}

export function headerTahunBps(tahun: number, status?: StatusData): string {
  if (status === 'SANGAT_SEMENTARA') return `${tahun}**`;
  if (status === 'SEMENTARA') return `${tahun}*`;
  return String(tahun);
}

export interface WideBpsTable {
  headers: string[];
  tahunHeaders: string[];
  rows: Array<{ Kategori: string; 'Lapangan Usaha': string; [k: string]: string | number | null }>;
}

export function bangunTabelLampiranBps(
  calc: HierarchicalCalcResult,
  kind: 'adhb' | 'adhk' | 'distribusi' | 'laju_adhk' | 'ihi',
  satuanIn: SatuanCode,
  satuanOut: SatuanCode,
  tahunList?: number[]
): WideBpsTable {
  const allYears = Array.from(new Set(calc.total.map((t) => t.tahun))).sort((a, b) => a - b);
  const years = (tahunList && tahunList.length > 0 ? tahunList.filter((y) => allYears.includes(y)) : allYears).sort(
    (a, b) => a - b
  );
  const statusMap = new Map(calc.total.map((t) => [t.tahun, t.status_data]));
  const tahunHeaders = years.map((y) => headerTahunBps(y, statusMap.get(y)));
  const factor = faktorKonversi(satuanIn, satuanOut);

  const orderMap = new Map(KBLI_ORDER.map((k, i) => [k, i]));
  const katMap = new Map<string, string>();
  for (const s of calc.sektor) {
    if (years.includes(s.tahun) && !katMap.has(s.kode_sektor)) {
      katMap.set(s.kode_sektor, s.nama_sektor);
    }
  }
  const kats = Array.from(katMap.entries()).sort(
    (a, b) => (orderMap.get(a[0]) ?? 999) - (orderMap.get(b[0]) ?? 999)
  );

  const sekLookup = new Map(calc.sektor.map((s) => [`${s.kode_sektor}|${s.tahun}`, s]));
  const totLookup = new Map(calc.total.map((t) => [t.tahun, t]));

  const rows: WideBpsTable['rows'] = kats.map(([kode, nama]) => {
    const out: WideBpsTable['rows'][number] = { Kategori: kode, 'Lapangan Usaha': nama };
    years.forEach((y, idx) => {
      const hdr = tahunHeaders[idx]!;
      const rec = sekLookup.get(`${kode}|${y}`);
      if (!rec) {
        out[hdr] = null;
        return;
      }
      if (kind === 'adhb') out[hdr] = rec.adhb * factor;
      else if (kind === 'adhk') out[hdr] = rec.adhk !== null ? rec.adhk * factor : null;
      else if (kind === 'distribusi') out[hdr] = rec.pangsa_adhb_pct;
      else if (kind === 'laju_adhk') out[hdr] = rec.yoy_adhk_pct;
      else out[hdr] = rec.ihi;
    });
    return out;
  });

  const totRow: WideBpsTable['rows'][number] = {
    Kategori: '',
    'Lapangan Usaha': 'Produk Domestik Regional Bruto',
  };
  years.forEach((y, idx) => {
    const hdr = tahunHeaders[idx]!;
    const rec = totLookup.get(y);
    if (!rec) {
      totRow[hdr] = null;
      return;
    }
    if (kind === 'adhb') totRow[hdr] = rec.total_adhb * factor;
    else if (kind === 'adhk') totRow[hdr] = rec.total_adhk !== null ? rec.total_adhk * factor : null;
    else if (kind === 'distribusi') totRow[hdr] = 100;
    else if (kind === 'laju_adhk') totRow[hdr] = rec.yoy_adhk_pct;
    else totRow[hdr] = rec.ihi;
  });
  rows.push(totRow);

  return { headers: ['Kategori', 'Lapangan Usaha', ...tahunHeaders], tahunHeaders, rows };
}

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Bangun Workbook Excel 6 sheet sesuai PRD 6 (US-9.1):
 * 1. Ringkasan_Makro
 * 2. Data_Bersih
 * 3. Pangsa_ADHB (berumus hidup + result)
 * 4. Pertumbuhan_SoG (berumus hidup + result)
 * 5. Deflator_Implisit (berumus hidup + result)
 * 6. Lampiran_Tabel_BPS (format wide gaya BPS dengan * / **)
 */
export async function buildWorkbook6Sheets(opts: {
  wilayah: string;
  calc: HierarchicalCalcResult;
  satuanIn: SatuanCode;
  satuanOut: SatuanCode;
  isSintetis?: boolean;
  tahunList?: number[];
}): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PDRB-Numerik v2 (Local Browser)';
  wb.created = new Date();

  const factor = faktorKonversi(opts.satuanIn, opts.satuanOut);
  const allYears = Array.from(new Set(opts.calc.total.map((t) => t.tahun))).sort((a, b) => a - b);
  const years = (
    opts.tahunList && opts.tahunList.length > 0
      ? opts.tahunList.filter((y) => allYears.includes(y))
      : allYears
  ).sort((a, b) => a - b);

  const navyFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A8A' },
  };
  const bpsGreenFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFA9D08E' },
  };
  const bpsZebraFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2EFDA' },
  };
  const hdrFont: Partial<ExcelJS.Font> = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  const numFmt = '#,##0.00';

  const styleHeaderRow = (ws: ExcelJS.Worksheet, rowNum = 1) => {
    const row = ws.getRow(rowNum);
    row.height = 24;
    row.eachCell((cell) => {
      cell.fill = navyFill;
      cell.font = hdrFont;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    ws.views = [{ state: 'frozen', ySplit: rowNum, showGridLines: true }];
  };

  // --- SHEET 1: Ringkasan_Makro ---
  const ws1 = wb.addWorksheet('Ringkasan_Makro');
  ws1.addRow(['Wilayah', sanitizeSpreadsheetString(opts.wilayah)]);
  ws1.addRow(['Satuan Export', SATUAN_LABEL[opts.satuanOut]]);
  ws1.addRow(['Tahun Dasar', opts.calc.total[0]?.tahun_dasar ?? 2010]);
  if (opts.isSintetis) {
    ws1.addRow(['Catatan', 'Data Sintetis — Bukan Angka Resmi BPS']);
  }
  ws1.addRow([]);
  const s1HdrRow = ws1.rowCount + 1;
  ws1.addRow(['Tahun', 'Total ADHB', 'Total ADHK', 'YoY ADHK (%)', 'IHI', 'Inflasi IHI (%)', 'HHI', 'Status']);
  styleHeaderRow(ws1, s1HdrRow);
  for (const t of opts.calc.total.filter((x) => years.includes(x.tahun))) {
    const r = ws1.addRow([
      t.tahun,
      t.total_adhb * factor,
      t.total_adhk !== null ? t.total_adhk * factor : null,
      t.yoy_adhk_pct,
      t.ihi,
      t.laju_ihi_pct,
      t.hhi,
      sanitizeSpreadsheetString(t.status_data),
    ]);
    [2, 3, 4, 5, 6].forEach((c) => {
      if (typeof r.getCell(c).value === 'number') r.getCell(c).numFmt = numFmt;
    });
    if (typeof r.getCell(7).value === 'number') r.getCell(7).numFmt = '0.0000';
  }
  ws1.columns.forEach((c) => (c.width = 18));

  // --- SHEET 2: Data_Bersih ---
  const ws2 = wb.addWorksheet('Data_Bersih');
  ws2.addRow([
    'Tahun',
    'Kode Sektor',
    'Nama Sektor',
    'Kode Subsektor',
    'Subsektor',
    'ADHB',
    'ADHK',
    'Tahun Dasar',
    'Satuan',
    'Status',
    'Metode Derivasi',
  ]);
  styleHeaderRow(ws2, 1);
  for (const s of opts.calc.sub.filter((x) => years.includes(x.tahun))) {
    const r = ws2.addRow([
      s.tahun,
      sanitizeSpreadsheetString(s.kode_sektor),
      sanitizeSpreadsheetString(s.nama_sektor),
      sanitizeSpreadsheetString(s.kode_sub),
      sanitizeSpreadsheetString(s.subsektor),
      s.adhb * factor,
      s.adhk !== null ? s.adhk * factor : null,
      s.tahun_dasar,
      SATUAN_LABEL[opts.satuanOut],
      sanitizeSpreadsheetString(s.status_data),
      sanitizeSpreadsheetString(s.metode_derivasi),
    ]);
    r.getCell(6).numFmt = numFmt;
    if (typeof r.getCell(7).value === 'number') r.getCell(7).numFmt = numFmt;
  }
  ws2.columns.forEach((c, idx) => (c.width = idx === 2 || idx === 4 ? 36 : 16));

  // Helper: Sektor rows ordered by year & KBLI
  const sekRows = opts.calc.sektor
    .filter((s) => years.includes(s.tahun))
    .sort((a, b) => a.tahun - b.tahun || KBLI_ORDER.indexOf(a.kode_sektor) - KBLI_ORDER.indexOf(b.kode_sektor));
  const latestYear = years[years.length - 1];
  const latestSek = sekRows.filter((s) => s.tahun === latestYear);
  const prevSekMap = new Map(
    sekRows.filter((s) => s.tahun === (latestYear ?? 0) - 1).map((s) => [s.kode_sektor, s])
  );

  // --- SHEET 3: Pangsa_ADHB (berumus hidup) ---
  const ws3 = wb.addWorksheet('Pangsa_ADHB');
  ws3.addRow(['Kode', 'Lapangan Usaha', `ADHB (${latestYear ?? ''})`, 'Pangsa ADHB (%)']);
  styleHeaderRow(ws3, 1);
  const lastDataRow3 = 1 + latestSek.length;
  const totalRow3 = lastDataRow3 + 1;
  latestSek.forEach((s, i) => {
    const rNum = 2 + i;
    const r = ws3.addRow([
      sanitizeSpreadsheetString(s.kode_sektor),
      sanitizeSpreadsheetString(s.nama_sektor),
      s.adhb * factor,
      {
        formula: `IF(C${totalRow3}=0,0,(C${rNum}/C${totalRow3})*100)`,
        result: s.pangsa_adhb_pct ?? 0,
      },
    ]);
    r.getCell(3).numFmt = numFmt;
    r.getCell(4).numFmt = numFmt;
  });
  const totAdhbLatest = latestSek.reduce((a, s) => a + s.adhb * factor, 0);
  const tr3 = ws3.addRow([
    '',
    'TOTAL PDRB',
    { formula: `SUM(C2:C${lastDataRow3})`, result: totAdhbLatest },
    { formula: `SUM(D2:D${lastDataRow3})`, result: 100 },
  ]);
  tr3.font = { bold: true };
  tr3.getCell(3).numFmt = numFmt;
  tr3.getCell(4).numFmt = numFmt;
  ws3.getColumn(1).width = 12;
  ws3.getColumn(2).width = 42;
  ws3.getColumn(3).width = 18;
  ws3.getColumn(4).width = 18;

  // --- SHEET 4: Pertumbuhan_SoG (berumus hidup) ---
  const ws4 = wb.addWorksheet('Pertumbuhan_SoG');
  ws4.addRow([
    'Kode',
    'Lapangan Usaha',
    `ADHK ${(latestYear ?? 0) - 1}`,
    `ADHK ${latestYear ?? ''}`,
    'YoY ADHK (%)',
    'SoG (pp)',
  ]);
  styleHeaderRow(ws4, 1);
  const lastDataRow4 = 1 + latestSek.length;
  const totalRow4 = lastDataRow4 + 1;
  latestSek.forEach((s, i) => {
    const rNum = 2 + i;
    const prev = prevSekMap.get(s.kode_sektor);
    const prevVal = prev?.adhk !== null && prev?.adhk !== undefined ? prev.adhk * factor : null;
    const curVal = s.adhk !== null ? s.adhk * factor : null;
    const r = ws4.addRow([
      sanitizeSpreadsheetString(s.kode_sektor),
      sanitizeSpreadsheetString(s.nama_sektor),
      prevVal,
      curVal,
      {
        formula: `IF(OR(C${rNum}=0,C${rNum}=""),"",((D${rNum}/C${rNum})-1)*100)`,
        result: s.yoy_adhk_pct ?? 0,
      },
      {
        formula: `IF(C${totalRow4}=0,0,((D${rNum}-C${rNum})/C${totalRow4})*100)`,
        result: s.sumber_pertumbuhan_pp ?? 0,
      },
    ]);
    [3, 4, 5, 6].forEach((c) => (r.getCell(c).numFmt = numFmt));
  });
  const totPrevK = latestSek.reduce((a, s) => a + (prevSekMap.get(s.kode_sektor)?.adhk ?? 0) * factor, 0);
  const totCurK = latestSek.reduce((a, s) => a + (s.adhk ?? 0) * factor, 0);
  const totYoy = totPrevK > 0 ? ((totCurK / totPrevK) - 1) * 100 : 0;
  const tr4 = ws4.addRow([
    '',
    'TOTAL PDRB',
    { formula: `SUM(C2:C${lastDataRow4})`, result: totPrevK },
    { formula: `SUM(D2:D${lastDataRow4})`, result: totCurK },
    { formula: `IF(C${totalRow4}=0,0,((D${totalRow4}/C${totalRow4})-1)*100)`, result: totYoy },
    { formula: `SUM(F2:F${lastDataRow4})`, result: totYoy },
  ]);
  tr4.font = { bold: true };
  [3, 4, 5, 6].forEach((c) => (tr4.getCell(c).numFmt = numFmt));
  ws4.getColumn(1).width = 12;
  ws4.getColumn(2).width = 42;
  [3, 4, 5, 6].forEach((c) => (ws4.getColumn(c).width = 16));

  // --- SHEET 5: Deflator_Implisit (berumus hidup) ---
  const ws5 = wb.addWorksheet('Deflator_Implisit');
  ws5.addRow(['Kode', 'Lapangan Usaha', `ADHB ${latestYear ?? ''}`, `ADHK ${latestYear ?? ''}`, 'IHI']);
  styleHeaderRow(ws5, 1);
  latestSek.forEach((s, i) => {
    const rNum = 2 + i;
    const r = ws5.addRow([
      sanitizeSpreadsheetString(s.kode_sektor),
      sanitizeSpreadsheetString(s.nama_sektor),
      s.adhb * factor,
      s.adhk !== null ? s.adhk * factor : null,
      {
        formula: `IF(D${rNum}=0,0,(C${rNum}/D${rNum})*100)`,
        result: s.ihi ?? 0,
      },
    ]);
    [3, 4, 5].forEach((c) => (r.getCell(c).numFmt = numFmt));
  });
  ws5.getColumn(1).width = 12;
  ws5.getColumn(2).width = 42;
  [3, 4, 5].forEach((c) => (ws5.getColumn(c).width = 16));

  // --- SHEET 6: Lampiran_Tabel_BPS ---
  const ws6 = wb.addWorksheet('Lampiran_Tabel_BPS');
  const lamp = bangunTabelLampiranBps(opts.calc, 'adhb', opts.satuanIn, opts.satuanOut, years);
  const nCols = lamp.headers.length;
  ws6.mergeCells(1, 1, 1, nCols);
  ws6.getCell(1, 1).value = sanitizeSpreadsheetString(
    `Tabel 1. PDRB ${opts.wilayah} Atas Dasar Harga Berlaku Menurut Lapangan Usaha (${SATUAN_LABEL[opts.satuanOut]}), ${years[0] ?? ''}–${years[years.length - 1] ?? ''}`
  );
  ws6.getCell(1, 1).font = { name: 'Calibri', size: 11, bold: true };
  ws6.getRow(1).height = 28;

  const hdrR = ws6.getRow(3);
  hdrR.height = 26;
  lamp.headers.forEach((h, i) => {
    const c = hdrR.getCell(i + 1);
    c.value = h;
    c.fill = bpsGreenFill;
    c.font = { bold: true, size: 10 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const numR = ws6.getRow(4);
  lamp.headers.forEach((_, i) => {
    const c = numR.getCell(i + 1);
    c.value = `(${i + 1})`;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  lamp.rows.forEach((row, idx) => {
    const rNum = 5 + idx;
    const isTot = idx === lamp.rows.length - 1;
    const xr = ws6.getRow(rNum);
    lamp.headers.forEach((h, cIdx) => {
      const cell = xr.getCell(cIdx + 1);
      const val = row[h];
      if (isTot && cIdx >= 2) {
        const colL = colLetter(cIdx + 1);
        cell.value = {
          formula: `SUM(${colL}5:${colL}${rNum - 1})`,
          result: typeof val === 'number' ? val : 0,
        };
      } else {
        cell.value = sanitizeSpreadsheetString(val);
      }
      if (cIdx >= 2 && (typeof val === 'number' || isTot)) {
        cell.numFmt = numFmt;
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      if (isTot) {
        cell.fill = bpsGreenFill;
        cell.font = { bold: true };
      } else if (idx % 2 === 0) {
        cell.fill = bpsZebraFill;
      }
    });
  });

  let foot = 5 + lamp.rows.length + 1;
  ws6.getCell(foot++, 1).value = '* Angka sementara, ** Angka sangat sementara';
  if (opts.isSintetis) {
    ws6.getCell(foot++, 1).value = 'Catatan: Data Sintetis untuk Demo — Bukan Angka Resmi BPS';
  }
  ws6.getColumn(1).width = 12;
  ws6.getColumn(2).width = 46;
  for (let c = 3; c <= nCols; c++) ws6.getColumn(c).width = 16;
  ws6.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: true }];

  return wb;
}

export async function workbookToBlob(wb: ExcelJS.Workbook): Promise<Blob> {
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function rowsToSafeCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]!);
  const esc = (v: unknown) => {
    const safe = sanitizeSpreadsheetString(v);
    const s = safe === null ? '' : String(safe);
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}

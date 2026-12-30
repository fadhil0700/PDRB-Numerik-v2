import Fuse from 'fuse.js';
import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { COLUMN_ALIASES, normalisasiNamaKolom } from '../constants/columnAliases';
import { isTotalOrNoteRow } from '../constants/totalRowRegex';
import { tebakSatuanDariTeks } from '../constants/units';
import {
  SEKTOR_BY_KODE,
  SUBSEKTOR_BY_KODE,
  classifyTwoLevel,
  isValidCatalogCode,
  type MatchInfo,
} from '../catalog';
import {
  bangunIndeksDariInflasi,
  deriveRow,
  deteksiRekomendasiMetode,
  type CoreDerivationMethod,
} from '../derivation';
import {
  BaseYearMismatchError,
  FileLimitExceededError,
  InvalidFileSignatureError,
} from '../types/errors';
import type {
  CleanPdrbRow,
  DroppedAuditRow,
  RawRow,
  SatuanCode,
  StatusData,
} from '../types/domain';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROWS_PER_SHEET = 50_000;
export const MAX_SHEETS = 10;
export const MAX_ZIP_UNCOMPRESSED = 100 * 1024 * 1024; // 100 MB

/**
 * Validasi magic bytes & batas aman file (.xlsx / .csv) sesuai PRD 9.1.
 */
export function validateFileBuffer(
  bytes: Uint8Array,
  fileName: string
): { kind: 'xlsx' | 'csv'; encodingWarning: string | null } {
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new FileLimitExceededError(`Ukuran file ${(bytes.byteLength / 1e6).toFixed(2)} MB > 10 MB`);
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    if (
      bytes.byteLength < 4 ||
      bytes[0] !== 0x50 ||
      bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 ||
      bytes[3] !== 0x04
    ) {
      throw new InvalidFileSignatureError('Header .xlsx tidak memiliki signature ZIP (50 4B 03 04).');
    }
    // Cek ukuran tak terkompresi dari local file headers (pencegahan ZIP bomb)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let totalUncompressed = 0;
    for (let i = 0; i < bytes.byteLength - 30; i++) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x01 &&
        bytes[i + 3] === 0x02
      ) {
        // Central directory file header: uncompressed size at offset +24 (uint32 LE)
        if (i + 28 <= bytes.byteLength) {
          totalUncompressed += view.getUint32(i + 24, true);
          if (totalUncompressed > MAX_ZIP_UNCOMPRESSED) {
            throw new FileLimitExceededError('Total isi ZIP tak terkompresi melebihi 100 MB.');
          }
        }
      }
    }
    return { kind: 'xlsx', encodingWarning: null };
  }

  // CSV check: no NUL byte in first 4 KB
  const checkLen = Math.min(bytes.byteLength, 4096);
  for (let i = 0; i < checkLen; i++) {
    if (bytes[i] === 0x00) {
      throw new InvalidFileSignatureError('File CSV mengandung byte NUL (kemungkinan file biner).');
    }
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, checkLen));
    return { kind: 'csv', encodingWarning: null };
  } catch {
    return {
      kind: 'csv',
      encodingWarning: 'Encoding file bukan UTF-8 murni; dibaca sebagai Windows-1252/Latin-1.',
    };
  }
}

export async function parseFileToSheets(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ sheets: Record<string, RawRow[]>; encodingWarning: string | null }> {
  const bytes = new Uint8Array(buffer);
  const { kind, encodingWarning } = validateFileBuffer(bytes, fileName);

  if (kind === 'csv') {
    const text = encodingWarning
      ? new TextDecoder('windows-1252').decode(bytes)
      : new TextDecoder('utf-8').decode(bytes);
    const cleanText = text.replace(/^\uFEFF/, '');
    const parsed = Papa.parse<RawRow>(cleanText, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
    });
    if (parsed.data.length > MAX_ROWS_PER_SHEET) {
      throw new FileLimitExceededError(`Jumlah baris CSV (${parsed.data.length}) melebihi batas 50.000.`);
    }
    return { sheets: { Sheet1: parsed.data }, encodingWarning };
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  if (wb.worksheets.length > MAX_SHEETS) {
    throw new FileLimitExceededError(`Jumlah sheet (${wb.worksheets.length}) melebihi batas 10.`);
  }

  const sheets: Record<string, RawRow[]> = {};
  for (const ws of wb.worksheets) {
    if (ws.rowCount > MAX_ROWS_PER_SHEET) {
      throw new FileLimitExceededError(`Sheet "${ws.name}" memiliki ${ws.rowCount} baris (> 50.000).`);
    }
    const headers: string[] = [];
    const rows: RawRow[] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNum) => {
      const vals = (row.values as unknown[]).slice(1);
      if (rowNum === 1) {
        vals.forEach((v, idx) => {
          const text = String(extractExcelCellText(v) ?? '').trim();
          headers.push(text || `Kolom_${idx + 1}`);
        });
      } else {
        const obj: RawRow = {};
        headers.forEach((h, idx) => {
          obj[h] = extractExcelCellText(vals[idx]);
        });
        rows.push(obj);
      }
    });
    sheets[ws.name] = rows;
  }
  return { sheets, encodingWarning };
}

function extractExcelCellText(v: unknown): unknown {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) return obj.result;
    if ('text' in obj && typeof obj.text === 'string') return obj.text;
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((r: { text?: string }) => r.text ?? '').join('');
    }
  }
  return v;
}

/**
 * Deteksi gaya angka per kolom (PRD 7.3):
 * Keputusan apakah "1.234" ribuan atau desimal dibuat per kolom, bukan per sel.
 */
export function detectColumnNumberStyle(values: unknown[]): 'Indonesia' | 'Internasional' | 'Otomatis' {
  let indoVotes = 0;
  let intlVotes = 0;
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const s = v.replace(/\*+/g, '').replace(/rp\.?\s*/gi, '').trim();
    if (!/\d/.test(s)) continue;
    if (s.includes('.') && s.includes(',')) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) indoVotes += 2;
      else intlVotes += 2;
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
      indoVotes += 1;
    } else if (/^-?\d+,\d{1,2}$/.test(s)) {
      indoVotes += 2;
    } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      intlVotes += 2;
    } else if (/^-?\d+\.\d{1,2}$/.test(s)) {
      intlVotes += 1;
    }
  }
  if (indoVotes > intlVotes && indoVotes >= 2) return 'Indonesia';
  if (intlVotes > indoVotes && intlVotes >= 2) return 'Internasional';
  return 'Otomatis';
}

export function extractStatusFromText(raw: string): StatusData | null {
  const m = raw.match(/(\*+)/);
  if (!m) return null;
  const n = m[1]!.length;
  if (n === 1) return 'SEMENTARA';
  if (n === 2) return 'SANGAT_SEMENTARA';
  return 'ESTIMASI';
}

export function parseStatusLabel(raw: string): StatusData {
  const low = raw.trim().toLowerCase();
  if (!low || low === 'nan' || low === 'none' || low === 'tetap') return 'TETAP';
  if (low.includes('sangat') || low.includes('**')) return 'SANGAT_SEMENTARA';
  if (low.includes('sementara') || low.includes('*')) return 'SEMENTARA';
  if (low.includes('imputasi')) return 'IMPUTASI_NUMERIK';
  if (low.includes('estimasi') || low.includes('hitung')) return 'ESTIMASI';
  return 'TETAP';
}

export function parseNumberAndStatus(
  value: unknown,
  formatMode: 'Otomatis' | 'Indonesia' | 'Internasional' = 'Otomatis'
): { value: number | null; status: StatusData | null } {
  if (value === null || value === undefined) return { value: null, status: null };
  if (typeof value === 'number') {
    return { value: Number.isFinite(value) ? value : null, status: null };
  }
  let s = String(value).trim();
  if (
    !s ||
    ['-', '–', '—', '..', '...', '…', 'n/a', 'n.a.', 'na', 'null', 'none', 'nan'].includes(
      s.toLowerCase()
    )
  ) {
    return { value: null, status: null };
  }

  const status = extractStatusFromText(s);
  s = s.replace(/\*+/g, '').trim();
  s = s.replace(/^rp\.?\s*/i, '');
  s = s.replace(/[\s\u00a0]+/g, '');
  if (s.startsWith('(') && s.endsWith(')')) {
    s = '-' + s.slice(1, -1);
  }
  if (!/\d/.test(s)) return { value: null, status };

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  let sClean = s;

  if (formatMode === 'Indonesia') {
    sClean = s.replace(/\./g, '').replace(',', '.');
  } else if (formatMode === 'Internasional') {
    sClean = s.replace(/,/g, '');
  } else {
    if (hasDot && hasComma) {
      sClean = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (hasComma && !hasDot) {
      const cCount = (s.match(/,/g) ?? []).length;
      if (cCount > 1) sClean = s.replace(/,/g, '');
      else if (/^-?\d+,\d{1,2}$/.test(s) || /^-?\d+,\d{4,}$/.test(s)) sClean = s.replace(',', '.');
      else sClean = s.replace(/,/g, '');
    } else if (hasDot && !hasComma) {
      const dCount = (s.match(/\./g) ?? []).length;
      if (dCount > 1) sClean = s.replace(/\./g, '');
      // Note: single dot + 3 digits ("1.234") is thousands ONLY under Indonesia mode (PRD 7.3)
    }
  }

  const parsed = Number.parseFloat(sClean);
  return { value: Number.isFinite(parsed) ? parsed : null, status };
}

export interface WideYearCol {
  col: string;
  tahun: number;
  status: StatusData;
}

export function detectWideYearColumns(columns: string[]): WideYearCol[] {
  const out: WideYearCol[] = [];
  for (const col of columns) {
    const m = String(col).trim().match(/^((?:19|20)\d{2})\s*(\*{1,2})?$/);
    if (m) {
      const tahun = Number.parseInt(m[1]!, 10);
      const stars = m[2]?.length ?? 0;
      const status: StatusData =
        stars === 1 ? 'SEMENTARA' : stars >= 2 ? 'SANGAT_SEMENTARA' : 'TETAP';
      out.push({ col, tahun, status });
    }
  }
  return out;
}

export function unpivotWideTable(
  rows: RawRow[],
  nilaiKolom: 'adhb' | 'adhk' = 'adhb'
): RawRow[] {
  if (rows.length === 0) return [];
  const cols = Object.keys(rows[0]!);
  const yearCols = detectWideYearColumns(cols);
  if (yearCols.length === 0) return [];

  const yearSet = new Set(yearCols.map((y) => y.col));
  const nonYear = cols.filter((c) => !yearSet.has(c));

  let colNama: string | null = null;
  for (const c of nonYear) {
    const cn = normalisasiNamaKolom(c);
    if (['lapangan', 'uraian', 'subsektor', 'sektor', 'industry', 'nama'].some((k) => cn.includes(k))) {
      colNama = c;
      break;
    }
  }
  if (!colNama && nonYear.length > 0) colNama = nonYear[nonYear.length - 1]!;

  let colKode: string | null = null;
  for (const c of nonYear) {
    if (c === colNama) continue;
    const cn = normalisasiNamaKolom(c);
    if (['kode', 'kategori', 'category', 'kbli'].some((k) => cn.includes(k))) {
      colKode = c;
      break;
    }
  }

  const out: RawRow[] = [];
  for (const r of rows) {
    const namaVal = colNama ? String(r[colNama] ?? '').trim() : '';
    const kodeVal = colKode ? String(r[colKode] ?? '').trim() : '';
    for (const yc of yearCols) {
      out.push({
        tahun: yc.tahun,
        kode_kategori: kodeVal,
        subsektor: namaVal,
        [nilaiKolom]: r[yc.col],
        status_angka: yc.status,
      });
    }
  }
  return out;
}

export function mergeWideAdhbAdhk(rowsAdhb: RawRow[], rowsAdhk?: RawRow[] | null): RawRow[] {
  const longB = unpivotWideTable(rowsAdhb, 'adhb');
  if (!rowsAdhk || rowsAdhk.length === 0) return longB;
  const longK = unpivotWideTable(rowsAdhk, 'adhk');
  if (longB.length === 0) return longK;
  if (longK.length === 0) return longB;

  const mkKey = (r: RawRow) =>
    `${r.tahun}|${String(r.kode_kategori ?? '').toUpperCase().trim()}|${String(r.subsektor ?? '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ')}`;

  const kMap = new Map<string, unknown>();
  for (const r of longK) kMap.set(mkKey(r), r.adhk);
  return longB.map((r) => ({ ...r, adhk: kMap.get(mkKey(r)) ?? '' }));
}

export interface FuzzyColumnMatch {
  field: string;
  column: string | null;
  confidence: number; // 0..1
  method: 'exact' | 'substring' | 'fuzzy' | 'none';
}

export function fuzzyMapColumns(columns: string[]): {
  mapping: Record<string, string | null>;
  details: Record<string, FuzzyColumnMatch>;
} {
  const normCols = columns.map((raw) => ({ raw, norm: normalisasiNamaKolom(raw) }));
  const used = new Set<string>();
  const mapping: Record<string, string | null> = {};
  const details: Record<string, FuzzyColumnMatch> = {};

  const aliasEntries: Array<{ field: string; alias: string }> = [];
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    for (const alias of aliases) aliasEntries.push({ field, alias });
  }
  const fuse = new Fuse(aliasEntries, { keys: ['alias'], includeScore: true, threshold: 0.4 });

  // Pass 1: exact alias match
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    let found: string | null = null;
    for (const c of normCols) {
      if (used.has(c.raw)) continue;
      if (aliases.includes(c.norm)) {
        found = c.raw;
        break;
      }
    }
    if (found) {
      used.add(found);
      mapping[field] = found;
      details[field] = { field, column: found, confidence: 1.0, method: 'exact' };
    }
  }

  // Pass 2: substring & Fuse.js for remaining fields
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    if (mapping[field]) continue;
    let found: string | null = null;
    let conf = 0;
    let method: FuzzyColumnMatch['method'] = 'none';

    for (const c of normCols) {
      if (used.has(c.raw)) continue;
      if (aliases.some((a) => a.length >= 4 && c.norm.includes(a))) {
        found = c.raw;
        conf = 0.85;
        method = 'substring';
        break;
      }
    }

    if (!found) {
      let bestScore = 1;
      for (const c of normCols) {
        if (used.has(c.raw)) continue;
        const res = fuse.search(c.norm).find((r) => r.item.field === field);
        if (res && res.score !== undefined && res.score < bestScore) {
          bestScore = res.score;
          found = c.raw;
          conf = Math.max(0, Number((1 - res.score).toFixed(2)));
          method = 'fuzzy';
        }
      }
    }

    if (found && conf >= 0.55) {
      used.add(found);
      mapping[field] = found;
      details[field] = { field, column: found, confidence: conf, method };
    } else {
      mapping[field] = null;
      details[field] = { field, column: null, confidence: 0, method: 'none' };
    }
  }

  return { mapping, details };
}

function rapikanNamaTampil(namaRaw: string, matchInfo: MatchInfo): string {
  const s = namaRaw.trim().replace(/\s+/g, ' ');
  if (s === s.toLowerCase() || s === s.toUpperCase()) {
    if (matchInfo.match_level.startsWith('subsektor') && SUBSEKTOR_BY_KODE[matchInfo.kode_sub]) {
      return matchInfo.nama_sub_std;
    }
    if (SEKTOR_BY_KODE[matchInfo.kode_sektor] && matchInfo.match_level === 'sektor_agregat') {
      return SEKTOR_BY_KODE[matchInfo.kode_sektor]!.nama;
    }
    return s.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (s.includes('/') && s.length > 40) {
    const indo = s.split('/')[0]?.trim() ?? s;
    if (indo.length >= 5) return indo;
  }
  return s;
}

export interface ProcessRawOptions {
  metodeHitung?: CoreDerivationMethod;
  metodeAdhkProduksi?: 'revaluasi' | 'ekstrapolasi' | 'deflasi';
  rasioNtbDefault?: number;
  indeksHargaMap?: Record<number, number>;
  tahunDasar?: number;
  satuan?: SatuanCode;
  buangBarisTotal?: boolean;
  formatAngka?: 'Otomatis' | 'Indonesia' | 'Internasional';
  manualSubsektorOverrides?: Record<string, string>;
}

export function processRawRows(
  rawRows: RawRow[],
  mapping: Record<string, string | null>,
  opts: ProcessRawOptions = {}
): {
  clean: CleanPdrbRow[];
  dropped: DroppedAuditRow[];
  unclassified: Array<{ baris_asal: number; subsektor_raw: string; kode_raw: string }>;
  fileTotalsByYear: Record<number, { adhb: number | null; adhk: number | null }>;
} {
  const metodeHitung = opts.metodeHitung ?? 'direct';
  const metodeAdhkProduksi = opts.metodeAdhkProduksi ?? 'revaluasi';
  const rasioNtbDefault = opts.rasioNtbDefault ?? 1.0;
  const idxMap = opts.indeksHargaMap ?? {};
  const defaultTahunDasar = opts.tahunDasar ?? 2010;
  const satuan: SatuanCode = opts.satuan ?? 'JUTA_RP';
  const buangBarisTotal = opts.buangBarisTotal ?? true;
  const overrides = opts.manualSubsektorOverrides ?? {};

  // Column-level number style detection (PRD 7.3)
  const colStyle = (field: string): 'Otomatis' | 'Indonesia' | 'Internasional' => {
    if (opts.formatAngka && opts.formatAngka !== 'Otomatis') return opts.formatAngka;
    const col = mapping[field];
    if (!col) return 'Otomatis';
    return detectColumnNumberStyle(rawRows.map((r) => r[col]));
  };
  const adhbStyle = colStyle('adhb');
  const adhkStyle = colStyle('adhk');

  const get = (row: RawRow, field: string): unknown => {
    const col = mapping[field];
    return col && col in row ? row[col] : undefined;
  };

  // Pre-scan P0 for revaluasi
  const autoP0: Record<string, number> = {};
  if (metodeHitung === 'produksi_harga' && metodeAdhkProduksi === 'revaluasi' && !mapping.harga_dasar) {
    for (const r of rawRows) {
      const tVal = Number(String(get(r, 'tahun') ?? '').replace(/\*+/g, ''));
      if (Number.isFinite(tVal) && Math.trunc(tVal) === defaultTahunDasar) {
        const nm = String(get(r, 'subsektor') ?? '').trim().toLowerCase();
        const { value } = parseNumberAndStatus(get(r, 'harga_berlaku'), 'Otomatis');
        if (nm && value !== null) autoP0[nm] = value;
      }
    }
  }

  const clean: CleanPdrbRow[] = [];
  const dropped: DroppedAuditRow[] = [];
  const unclassified: Array<{ baris_asal: number; subsektor_raw: string; kode_raw: string }> = [];
  const fileTotalsByYear: Record<number, { adhb: number | null; adhk: number | null }> = {};
  const seenBaseYears = new Set<number>();

  rawRows.forEach((row, idx) => {
    const rawSub = String(get(row, 'subsektor') ?? '').trim();
    const rawKode = String(get(row, 'kode_kategori') ?? '').trim();
    const rawThn = get(row, 'tahun');
    const rawTw = get(row, 'triwulan');
    const rawStat = String(get(row, 'status_angka') ?? '').trim();
    const rawTd = get(row, 'tahun_dasar');

    const drop = (alasan: string) => {
      dropped.push({
        baris_asal: idx + 1,
        tahun_raw: rawThn === undefined || rawThn === null ? '' : String(rawThn),
        kode_raw: rawKode,
        subsektor_raw: rawSub,
        alasan_saring: alasan,
      });
    };

    if (!rawSub) {
      drop('Nama sektor/subsektor kosong');
      return;
    }

    const thnNum = Number(String(rawThn ?? '').replace(/\*+/g, '').trim());
    const hasValidCode = isValidCatalogCode(rawKode);
    if (buangBarisTotal && isTotalOrNoteRow(rawSub, hasValidCode)) {
      if (Number.isFinite(thnNum) && thnNum >= 1900 && thnNum <= 2100) {
        const bTot = parseNumberAndStatus(get(row, 'adhb'), adhbStyle).value;
        const kTot = parseNumberAndStatus(get(row, 'adhk'), adhkStyle).value;
        if (bTot !== null || kTot !== null) {
          fileTotalsByYear[Math.trunc(thnNum)] = { adhb: bTot, adhk: kTot };
        }
      }
      drop('Baris agregat (TOTAL/SUBTOTAL/JUMLAH/PDRB/Catatan)');
      return;
    }

    if (!Number.isFinite(thnNum) || thnNum < 1900 || thnNum > 2100) {
      drop('Tahun tidak valid / kosong');
      return;
    }
    const tahun = Math.trunc(thnNum);
    const twRaw = Number(String(rawTw ?? '0').replace(/[^0-9]/g, ''));
    const triwulan = (twRaw >= 1 && twRaw <= 4 ? twRaw : 0) as 0 | 1 | 2 | 3 | 4;

    const tdParsed = Number(String(rawTd ?? '').trim());
    const tahunDasar =
      Number.isFinite(tdParsed) && tdParsed >= 1980 && tdParsed <= 2100
        ? Math.trunc(tdParsed)
        : defaultTahunDasar;
    seenBaseYears.add(tahunDasar);

    const { value: adhbR, status: stA } = parseNumberAndStatus(get(row, 'adhb'), adhbStyle);
    const { value: adhkR, status: stK } = parseNumberAndStatus(get(row, 'adhk'), adhkStyle);
    const vol = parseNumberAndStatus(get(row, 'volume')).value;
    const hb = parseNumberAndStatus(get(row, 'harga_berlaku')).value;
    const hd = parseNumberAndStatus(get(row, 'harga_dasar')).value ?? autoP0[rawSub.toLowerCase()] ?? null;
    const outV = parseNumberAndStatus(get(row, 'output')).value;
    const outK = parseNumberAndStatus(get(row, 'output_adhk')).value;
    const kaV = parseNumberAndStatus(get(row, 'konsumsi_antara')).value;
    const kaK = parseNumberAndStatus(get(row, 'konsumsi_antara_adhk')).value;
    let rNtb = parseNumberAndStatus(get(row, 'rasio_ntb')).value;
    if (rNtb === null || rNtb <= 0) rNtb = rasioNtbDefault;
    else if (rNtb > 1.5) rNtb = rNtb / 100.0;

    const idxH = parseNumberAndStatus(get(row, 'indeks_harga')).value ?? idxMap[tahun] ?? null;
    const idxQ = parseNumberAndStatus(get(row, 'indeks_produksi')).value;
    const adhk0 = parseNumberAndStatus(get(row, 'adhk_basis_awal')).value;
    const upah = parseNumberAndStatus(get(row, 'belanja_pegawai')).value;
    const surplus = parseNumberAndStatus(get(row, 'surplus_usaha')).value;
    const dep = parseNumberAndStatus(get(row, 'penyusutan')).value;
    const pajak = parseNumberAndStatus(get(row, 'pajak_neto')).value;
    const jmlTk = parseNumberAndStatus(get(row, 'jumlah_tenaga_kerja')).value;
    const outTk = parseNumberAndStatus(get(row, 'output_per_tk')).value;
    const pop = parseNumberAndStatus(get(row, 'penduduk')).value;

    const derived = deriveRow({
      metode: metodeHitung,
      adhb_raw: adhbR,
      adhk_raw: adhkR,
      volume: vol,
      harga_berlaku: hb,
      harga_dasar: hd,
      output_val: outV,
      output_adhk: outK,
      konsumsi_antara: kaV,
      konsumsi_antara_adhk: kaK,
      rasio_ntb: rNtb,
      indeks_harga: idxH,
      indeks_produksi: idxQ,
      adhk_basis_awal: adhk0,
      metode_adhk_produksi: metodeAdhkProduksi,
      belanja_pegawai: upah,
      surplus_usaha: surplus,
      penyusutan: dep,
      pajak_neto: pajak,
      jumlah_tenaga_kerja: jmlTk,
      output_per_tk: outTk,
    });

    if (derived.adhb === null || derived.adhk === null) {
      drop(`Gagal hitung ADHB/ADHK (${derived.alasanGagal ?? derived.label})`);
      return;
    }

    const overrideKode = overrides[rawSub.toLowerCase()] ?? '';
    const matchInfo = classifyTwoLevel(overrideKode || rawKode, rawSub);
    if (matchInfo.match_level === 'unmapped') {
      unclassified.push({ baris_asal: idx + 1, subsektor_raw: rawSub, kode_raw: rawKode });
    }

    const namaBersih = rapikanNamaTampil(rawSub, matchInfo);
    const statusData: StatusData = rawStat
      ? parseStatusLabel(rawStat)
      : stA ?? stK ?? (metodeHitung !== 'direct' ? 'ESTIMASI' : 'TETAP');

    clean.push({
      tahun,
      triwulan,
      tahun_dasar: tahunDasar,
      kode_sektor: matchInfo.kode_sektor,
      nama_sektor: matchInfo.nama_sektor,
      kelompok_makro: matchInfo.kelompok_makro,
      kode_sub: matchInfo.kode_sub,
      subsektor: namaBersih,
      match_level: matchInfo.match_level,
      matched_keyword: matchInfo.matched_keyword,
      adhb: derived.adhb,
      adhk: derived.adhk,
      satuan,
      penduduk: pop,
      status_data: statusData,
      metode_derivasi: metodeHitung,
      metode_label: derived.label,
    });
  });

  if (seenBaseYears.size > 1) {
    throw new BaseYearMismatchError(Array.from(seenBaseYears).sort((a, b) => a - b));
  }

  return { clean, dropped, unclassified, fileTotalsByYear };
}

export interface QualityAuditReport {
  score: number;
  kategori: 'Baik' | 'Perlu Tinjauan' | 'Bermasalah';
  blocked: boolean;
  blockReason: string | null;
  droppedCount: number;
  unclassifiedCount: number;
  duplicateKeys: string[];
  negativeCount: number;
  swappedAdhbAdhkWarning: boolean;
  reconciliationDiffs: Array<{ tahun: number; sumSektor: number; fileTotal: number; diffPct: number }>;
  emptyCellPct: number;
  warnings: string[];
}

export function auditDataQuality(params: {
  clean: CleanPdrbRow[];
  dropped: DroppedAuditRow[];
  unclassifiedCount: number;
  fileTotalsByYear: Record<number, { adhb: number | null; adhk: number | null }>;
  rawRowsCount: number;
}): QualityAuditReport {
  let score = 100;
  const warnings: string[] = [];

  // 1. Unclassified (-2 per row, max -20)
  if (params.unclassifiedCount > 0) {
    score -= Math.min(20, params.unclassifiedCount * 2);
    warnings.push(`${params.unclassifiedCount} baris belum terpetakan ke katalog KBLI.`);
  }

  // 2. Duplicates (-5 per key, max -15)
  const keyCounts = new Map<string, number>();
  for (const r of params.clean) {
    const k = `${r.tahun}|Q${r.triwulan}|${r.kode_sektor}|${r.subsektor}`;
    keyCounts.set(k, (keyCounts.get(k) ?? 0) + 1);
  }
  const duplicateKeys = Array.from(keyCounts.entries())
    .filter(([, cnt]) => cnt > 1)
    .map(([k]) => k);
  if (duplicateKeys.length > 0) {
    score -= Math.min(15, duplicateKeys.length * 5);
    warnings.push(`Ditemukan ${duplicateKeys.length} kunci sektor-periode duplikat.`);
  }

  // 3. Reconciliation against file TOTAL rows
  const sumByYear = new Map<number, number>();
  for (const r of params.clean) {
    sumByYear.set(r.tahun, (sumByYear.get(r.tahun) ?? 0) + r.adhb);
  }
  const reconciliationDiffs: QualityAuditReport['reconciliationDiffs'] = [];
  let maxDiffPct = 0;
  for (const [yStr, ft] of Object.entries(params.fileTotalsByYear)) {
    const y = Number(yStr);
    const sumS = sumByYear.get(y) ?? 0;
    if (ft.adhb && ft.adhb !== 0) {
      const diffPct = (Math.abs(sumS - ft.adhb) / Math.abs(ft.adhb)) * 100;
      reconciliationDiffs.push({ tahun: y, sumSektor: sumS, fileTotal: ft.adhb, diffPct });
      if (diffPct > maxDiffPct) maxDiffPct = diffPct;
    }
  }
  if (maxDiffPct > 1.0) {
    score -= 25;
    warnings.push(`Selisih rekonsiliasi terhadap baris TOTAL file mencapai ${maxDiffPct.toFixed(2)}% (> 1%).`);
  } else if (maxDiffPct > 0.05) {
    score -= 10;
    warnings.push(`Selisih rekonsiliasi terhadap baris TOTAL file ${maxDiffPct.toFixed(2)}% (> 0,05%).`);
  }

  // 4. Negative values (warning only)
  const negativeCount = params.clean.filter((r) => r.adhb < 0 || (r.adhk !== null && r.adhk < 0)).length;
  if (negativeCount > 0) {
    warnings.push(`Terdapat ${negativeCount} nilai negatif pada ADHB/ADHK (periksa apakah wajar untuk subsektor tersebut).`);
  }

  // 5. Swapped ADHB/ADHK check (>50% rows after base year have ADHK > ADHB)
  const postBase = params.clean.filter((r) => r.tahun > r.tahun_dasar && r.adhk !== null);
  const adhkGtAdhb = postBase.filter((r) => (r.adhk ?? 0) > r.adhb).length;
  const swappedAdhbAdhkWarning = postBase.length >= 4 && adhkGtAdhb / postBase.length > 0.5;
  if (swappedAdhbAdhkWarning) {
    score -= 20;
    warnings.push('Lebih dari 50% baris setelah tahun dasar memiliki ADHK > ADHB — periksa kemungkinan kolom ADHB & ADHK tertukar.');
  }

  // 6. Empty / dropped ratio
  const emptyCellPct =
    params.rawRowsCount > 0 ? (params.dropped.length / params.rawRowsCount) * 100 : 0;
  if (emptyCellPct > 5) {
    score -= 10;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const kategori: QualityAuditReport['kategori'] =
    score >= 85 ? 'Baik' : score >= 60 ? 'Perlu Tinjauan' : 'Bermasalah';

  return {
    score,
    kategori,
    blocked: false,
    blockReason: null,
    droppedCount: params.dropped.length,
    unclassifiedCount: params.unclassifiedCount,
    duplicateKeys,
    negativeCount,
    swappedAdhbAdhkWarning,
    reconciliationDiffs,
    emptyCellPct,
    warnings,
  };
}

export function tebakWilayahDariNamaFile(namaFile: string): string {
  const stem = namaFile
    .replace(/\.(csv|xlsx|xls)$/i, '')
    .replace(/^(sample|contoh|data|raw|clean|tabel|pdrb)[_\s-]+/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!stem) return 'Dataset Impor';
  return stem.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function tebakTahunDasarDariTeks(teks: string): number {
  const m = teks.match(/(?:konstan|adhk|td|dasar|base)[^\d]{0,12}((?:199|200|201|202)\d)/i);
  return m ? Number.parseInt(m[1]!, 10) : 2010;
}

export async function analyzeUploadedFile(
  buffer: ArrayBuffer,
  fileName: string,
  opts: {
    bufferSecond?: ArrayBuffer | null;
    fileNameSecond?: string | null;
    asumsiInflasiPct?: number;
  } = {}
) {
  const { sheets, encodingWarning } = await parseFileToSheets(buffer, fileName);
  const sheetNames = Object.keys(sheets);
  let mainSheet = sheetNames[0] ?? 'Sheet1';
  let adhkPairSheet: string | null = null;

  for (const sn of sheetNames) {
    const low = sn.toLowerCase();
    if (low.includes('adhb') || low.includes('berlaku')) mainSheet = sn;
    else if (low.includes('adhk') || low.includes('konstan')) adhkPairSheet = sn;
  }

  const dfAwal = sheets[mainSheet] ?? [];
  const colsAwal = dfAwal[0] ? Object.keys(dfAwal[0]) : [];
  const wideCols = detectWideYearColumns(colsAwal);
  let formatTabel = 'Format panjang (Long/Tidy)';
  let rawPrepared = dfAwal;

  if (wideCols.length >= 2) {
    formatTabel = `Format lebar ala BPS (${wideCols.length} kolom tahun)`;
    let dfAdhkWide: RawRow[] | null = null;
    if (opts.bufferSecond && opts.fileNameSecond) {
      const sh2 = await parseFileToSheets(opts.bufferSecond, opts.fileNameSecond);
      const first2 = Object.keys(sh2.sheets)[0];
      if (first2) dfAdhkWide = sh2.sheets[first2] ?? null;
    } else if (adhkPairSheet && adhkPairSheet !== mainSheet) {
      dfAdhkWide = sheets[adhkPairSheet] ?? null;
    }
    rawPrepared = mergeWideAdhbAdhk(dfAwal, dfAdhkWide);
  }

  const colsPrepared = rawPrepared[0] ? Object.keys(rawPrepared[0]) : [];
  const { mapping, details } = fuzzyMapColumns(colsPrepared);
  const metode = deteksiRekomendasiMetode(mapping);
  const hintText = [fileName, mainSheet, ...colsPrepared].join(' ');
  const tahunDasar = tebakTahunDasarDariTeks(hintText);
  const satuan = metode === 'produksi_harga' ? 'RUPIAH' : tebakSatuanDariTeks(hintText);

  let indeksMap: Record<number, number> = {};
  if (
    ['deflasi_dari_adhb', 'reflasi_dari_adhk', 'ntb_output_biaya', 'pendekatan_biaya'].includes(
      metode
    ) &&
    !mapping.indeks_harga &&
    mapping.tahun
  ) {
    const colT = mapping.tahun;
    const yrs = Array.from(
      new Set(
        rawPrepared
          .map((r) => Number(String(r[colT] ?? '').replace(/\*+/g, '')))
          .filter((n) => Number.isFinite(n) && n >= 1900 && n <= 2100)
          .map((n) => Math.trunc(n))
      )
    );
    const infPct = opts.asumsiInflasiPct ?? 3.0;
    const infMap: Record<number, number> = {};
    for (let y = Math.min(...yrs, tahunDasar); y <= Math.max(...yrs, tahunDasar); y++) {
      infMap[y] = infPct;
    }
    indeksMap = bangunIndeksDariInflasi(yrs, infMap, tahunDasar).indeks;
  }

  const processed = processRawRows(rawPrepared, mapping, {
    metodeHitung: metode,
    indeksHargaMap: indeksMap,
    tahunDasar,
    satuan,
  });

  const audit = auditDataQuality({
    clean: processed.clean,
    dropped: processed.dropped,
    unclassifiedCount: processed.unclassified.length,
    fileTotalsByYear: processed.fileTotalsByYear,
    rawRowsCount: rawPrepared.length,
  });

  return {
    encodingWarning,
    sheetNames,
    mainSheet,
    formatTabel,
    wilayahAuto: tebakWilayahDariNamaFile(fileName),
    tahunDasar,
    satuan,
    metode,
    mapping,
    mappingDetails: details,
    rawPrepared,
    ...processed,
    audit,
  };
}

export function buatTemplateCsv(
  jenis: 'long_lengkap' | 'wide_bps' | 'raw_produksi_harga'
): RawRow[] {
  if (jenis === 'wide_bps') {
    return [
      { Kategori: 'A', 'Lapangan Usaha': 'Tanaman Pangan', '2021': '2.250.000,00', '2022*': '2.360.000,00', '2023**': '2.480.000,00' },
      { Kategori: 'A', 'Lapangan Usaha': 'Perikanan', '2021': '540.000,00', '2022*': '565.000,00', '2023**': '595.000,00' },
      { Kategori: 'C', 'Lapangan Usaha': 'Industri Makanan dan Minuman', '2021': '10.400.000,00', '2022*': '11.280.000,00', '2023**': '12.240.000,00' },
    ];
  }
  if (jenis === 'raw_produksi_harga') {
    return [
      { tahun: 2022, subsektor: 'Tanaman Pangan', volume: 420000, harga_berlaku: 6200, harga_dasar: 4100, rasio_ntb: 0.72 },
      { tahun: 2023, subsektor: 'Tanaman Pangan', volume: 437640, harga_berlaku: 6398, harga_dasar: 4100, rasio_ntb: 0.72 },
      { tahun: 2022, subsektor: 'Industri Makanan dan Minuman', volume: 650000, harga_berlaku: 18500, harga_dasar: 12800, rasio_ntb: 0.34 },
      { tahun: 2023, subsektor: 'Industri Makanan dan Minuman', volume: 677300, harga_berlaku: 19092, harga_dasar: 12800, rasio_ntb: 0.34 },
    ];
  }
  return [
    { tahun: 2023, kode_kategori: 'A', subsektor: 'Tanaman Pangan', adhb: 2480000, adhk: 1410000, penduduk: 1037068, status_angka: 'Tetap' },
    { tahun: 2023, kode_kategori: 'A', subsektor: 'Perikanan', adhb: 595000, adhk: 350000, penduduk: 1037068, status_angka: 'Tetap' },
    { tahun: 2023, kode_kategori: 'C', subsektor: 'Industri Makanan dan Minuman', adhb: 12240000, adhk: 7820000, penduduk: 1037068, status_angka: 'Tetap' },
    { tahun: 2024, kode_kategori: 'A', subsektor: 'Tanaman Pangan', adhb: 2590000, adhk: 1442000, penduduk: 1051200, status_angka: 'Sementara' },
    { tahun: 2024, kode_kategori: 'A', subsektor: 'Perikanan', adhb: 625000, adhk: 361000, penduduk: 1051200, status_angka: 'Sementara' },
    { tahun: 2024, kode_kategori: 'C', subsektor: 'Industri Makanan dan Minuman', adhb: 13150000, adhk: 8260000, penduduk: 1051200, status_angka: 'Sementara' },
  ];
}

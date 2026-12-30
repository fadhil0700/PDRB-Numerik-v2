import catalogRaw from './catalogData.json';
import type { MetodologiInfo } from '../types/domain';

export interface SektorMeta {
  kode: string;
  nama: string;
  nama_singkat: string;
  kelompok: string;
  icon: string;
  keywords: string[];
  ruang_lingkup: string;
  pendekatan: string;
  metode_adhk: string;
  sumber_data: string;
}

export interface SubsektorMeta {
  kode_sub: string;
  kode_sektor: string;
  nama: string;
  kbli_codes: string;
  keywords: string[];
  ruang_lingkup: string;
  pendekatan: string;
  metode_adhk: string;
  indikator: string;
  sumber_data: string;
  tips_anomali: string;
}

export const KELOMPOK_URUTAN: string[] = catalogRaw.kelompokUrutan;
export const SEKTOR_MASTER: SektorMeta[] = catalogRaw.sektorMaster as SektorMeta[];
export const SUBSEKTOR_MASTER: SubsektorMeta[] = catalogRaw.subsektorMaster as SubsektorMeta[];
export const KBLI_ORDER: string[] = SEKTOR_MASTER.map((s) => s.kode);

export const SEKTOR_BY_KODE: Record<string, SektorMeta> = Object.fromEntries(
  SEKTOR_MASTER.map((s) => [s.kode, s])
);

export const SUBSEKTOR_BY_KODE: Record<string, SubsektorMeta> = Object.fromEntries(
  SUBSEKTOR_MASTER.map((s) => [s.kode_sub, s])
);

export const SUBSEKTORS_BY_SEKTOR: Record<string, SubsektorMeta[]> = {};
for (const sub of SUBSEKTOR_MASTER) {
  const arr = SUBSEKTORS_BY_SEKTOR[sub.kode_sektor] ?? [];
  arr.push(sub);
  SUBSEKTORS_BY_SEKTOR[sub.kode_sektor] = arr;
}

const SUB_KEYWORD_INDEX: Array<{ kw: string; sub: SubsektorMeta }> = [];
for (const sub of SUBSEKTOR_MASTER) {
  for (const kw of sub.keywords) {
    SUB_KEYWORD_INDEX.push({ kw: kw.toLowerCase(), sub });
  }
}
SUB_KEYWORD_INDEX.sort((a, b) => b.kw.length - a.kw.length);

const SEK_KEYWORD_INDEX: Array<{ kw: string; sek: SektorMeta }> = [];
for (const sek of SEKTOR_MASTER) {
  for (const kw of sek.keywords) {
    SEK_KEYWORD_INDEX.push({ kw: kw.toLowerCase(), sek });
  }
}
SEK_KEYWORD_INDEX.sort((a, b) => b.kw.length - a.kw.length);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordMatch(text: string, kw: string): boolean {
  const re = new RegExp(`(?<!\\w)${escapeRegex(kw)}(?!\\w)`, 'i');
  return re.test(text);
}

export function normalisasiKodeSektor(kodeRaw: unknown): string {
  if (kodeRaw === null || kodeRaw === undefined) return '';
  let s = String(kodeRaw).trim().toUpperCase();
  if (!s || s === 'NAN' || s === 'NONE') return '';
  // Hapus titik akhir seperti "C."
  s = s.replace(/\.+$/, '');
  s = s.replace(/\s+/g, '').replace(/[–—-]/g, ',').replace(/\//g, ',');
  if (s === 'M' || s === 'N' || s === 'M,N' || s === 'MN') return 'M,N';
  if (
    ['R', 'S', 'T', 'U', 'R,S,T,U', 'RSTU', 'R,U', 'R,S'].includes(s) ||
    s.startsWith('R,S')
  ) {
    return 'R,S,T,U';
  }
  const single = s.replace(/[^A-Z,]/g, '');
  if (SEKTOR_BY_KODE[single]) return single;
  return s;
}

export function isValidCatalogCode(kodeRaw: unknown): boolean {
  if (kodeRaw === null || kodeRaw === undefined) return false;
  const raw = String(kodeRaw).trim().toUpperCase();
  if (SUBSEKTOR_BY_KODE[raw]) return true;
  const norm = normalisasiKodeSektor(raw);
  return Boolean(SEKTOR_BY_KODE[norm]);
}

export interface MatchInfo {
  kode_sektor: string;
  nama_sektor: string;
  kelompok_makro: string;
  kode_sub: string;
  nama_sub_std: string;
  match_level: string;
  matched_keyword: string;
}

export function classifyTwoLevel(kodeRaw: unknown, namaRaw: unknown): MatchInfo {
  const nama = String(namaRaw ?? '').trim();
  const namaLow = nama.toLowerCase();
  const rawKodeStr = String(kodeRaw ?? '').trim().toUpperCase();
  const kodeSekHint = normalisasiKodeSektor(kodeRaw);

  // 1. Exact subsector code
  const exactSub = SUBSEKTOR_BY_KODE[rawKodeStr];
  if (exactSub) {
    const sek = SEKTOR_BY_KODE[exactSub.kode_sektor]!;
    return {
      kode_sektor: sek.kode,
      nama_sektor: sek.nama,
      kelompok_makro: sek.kelompok,
      kode_sub: exactSub.kode_sub,
      nama_sub_std: exactSub.nama,
      match_level: 'subsektor_kode',
      matched_keyword: rawKodeStr,
    };
  }

  // 2. If valid sector hint, check if name matches sector aggregate first
  if (kodeSekHint && SEKTOR_BY_KODE[kodeSekHint]) {
    const sek = SEKTOR_BY_KODE[kodeSekHint];
    const sekNamaLow = sek.nama.toLowerCase();
    const sekSingkatLow = sek.nama_singkat.toLowerCase();
    const isExactSektorName =
      namaLow === sekNamaLow ||
      namaLow === sekSingkatLow ||
      namaLow.startsWith(sekNamaLow) ||
      (namaLow.includes('/') && namaLow.split('/')[0]?.trim() === sekNamaLow);

    if (isExactSektorName) {
      return {
        kode_sektor: sek.kode,
        nama_sektor: sek.nama,
        kelompok_makro: sek.kelompok,
        kode_sub: `${sek.kode}.00`,
        nama_sub_std: sek.nama,
        match_level: 'sektor_agregat',
        matched_keyword: sek.kode,
      };
    }

    // Match subsector keyword within this hinted sector
    const subList = SUBSEKTORS_BY_SEKTOR[sek.kode] ?? [];
    for (const sub of subList) {
      for (const kw of sub.keywords) {
        if (hasWordMatch(namaLow, kw)) {
          return {
            kode_sektor: sek.kode,
            nama_sektor: sek.nama,
            kelompok_makro: sek.kelompok,
            kode_sub: sub.kode_sub,
            nama_sub_std: sub.nama,
            match_level: 'subsektor_keyword',
            matched_keyword: kw,
          };
        }
      }
    }

    return {
      kode_sektor: sek.kode,
      nama_sektor: sek.nama,
      kelompok_makro: sek.kelompok,
      kode_sub: `${sek.kode}.00`,
      nama_sub_std: nama || sek.nama,
      match_level: 'sektor_kode',
      matched_keyword: sek.kode,
    };
  }

  // 3. No sector hint: exact sector name match
  for (const sek of SEKTOR_MASTER) {
    const sn = sek.nama.toLowerCase();
    if (namaLow === sn || namaLow.startsWith(sn)) {
      return {
        kode_sektor: sek.kode,
        nama_sektor: sek.nama,
        kelompok_makro: sek.kelompok,
        kode_sub: `${sek.kode}.00`,
        nama_sub_std: sek.nama,
        match_level: 'sektor_agregat',
        matched_keyword: sek.nama,
      };
    }
  }

  // 4. Global subsector keyword match (longest first)
  for (const { kw, sub } of SUB_KEYWORD_INDEX) {
    if (hasWordMatch(namaLow, kw)) {
      const sek = SEKTOR_BY_KODE[sub.kode_sektor]!;
      return {
        kode_sektor: sek.kode,
        nama_sektor: sek.nama,
        kelompok_makro: sek.kelompok,
        kode_sub: sub.kode_sub,
        nama_sub_std: sub.nama,
        match_level: 'subsektor_keyword',
        matched_keyword: kw,
      };
    }
  }

  // 5. Global sector keyword match
  for (const { kw, sek } of SEK_KEYWORD_INDEX) {
    if (hasWordMatch(namaLow, kw)) {
      return {
        kode_sektor: sek.kode,
        nama_sektor: sek.nama,
        kelompok_makro: sek.kelompok,
        kode_sub: `${sek.kode}.00`,
        nama_sub_std: nama || sek.nama,
        match_level: 'sektor_keyword',
        matched_keyword: kw,
      };
    }
  }

  return {
    kode_sektor: '—',
    nama_sektor: 'Belum Terpetakan',
    kelompok_makro: 'Belum Terpetakan',
    kode_sub: '—',
    nama_sub_std: nama || 'Tidak Diketahui',
    match_level: 'unmapped',
    matched_keyword: '',
  };
}

export function ambilInfoMetodologi(kodeSektor: string, kodeSub = ''): MetodologiInfo {
  const sub = kodeSub ? SUBSEKTOR_BY_KODE[kodeSub] : undefined;
  if (sub) {
    return {
      ruang_lingkup: sub.ruang_lingkup,
      kbli_codes: sub.kbli_codes,
      pendekatan: sub.pendekatan,
      metode_adhk: sub.metode_adhk,
      indikator: sub.indikator,
      sumber_data: sub.sumber_data,
      tips_anomali: sub.tips_anomali,
      keywords: sub.keywords.join(', '),
    };
  }
  const sek = SEKTOR_BY_KODE[kodeSektor];
  if (sek) {
    return {
      ruang_lingkup: sek.ruang_lingkup,
      kbli_codes: `Kategori ${sek.kode} KBLI 2009`,
      pendekatan: sek.pendekatan,
      metode_adhk: sek.metode_adhk,
      indikator: 'Agregasi indikator produksi/pendapatan seluruh subsektor di bawah kategori ini',
      sumber_data: sek.sumber_data,
      tips_anomali: 'Periksa pergerakan subsektor penyusun utama serta perbedaan tren ADHB vs ADHK (IHI).',
      keywords: sek.keywords.join(', '),
    };
  }
  return {
    ruang_lingkup: 'Belum terpetakan ke klasifikasi KBLI 2009.',
    kbli_codes: '—',
    pendekatan: '—',
    metode_adhk: '—',
    indikator: '—',
    sumber_data: '—',
    tips_anomali: 'Petakan baris ini ke salah satu dari 17 kategori lapangan usaha KBLI 2009.',
    keywords: '',
  };
}

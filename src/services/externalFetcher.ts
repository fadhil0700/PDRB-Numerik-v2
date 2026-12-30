import {
  analyzeUploadedFile,
  fuzzyMapColumns,
  processRawRows,
} from '../core/ingestion';
import { tebakSatuanDariTeks } from '../core/constants/units';
import type { CleanPdrbRow, RawRow, SatuanCode } from '../core/types/domain';

export function samarkanApiKey(teks: string, apiKey = ''): string {
  let out = String(teks || '');
  const clean = apiKey.trim();
  if (clean) out = out.split(clean).join('***');
  return out.replace(/\/key\/[^/\s]+/g, '/key/***').replace(/key=[^&\s]+/g, 'key=***');
}

const WB_SEKTOR_INDICATORS = [
  { kode: 'A', nama: 'Pertanian, Kehutanan, dan Perikanan', adhb: 'NV.AGR.TOTL.CD', adhk: 'NV.AGR.TOTL.KD' },
  { kode: 'C', nama: 'Industri Pengolahan (Manufaktur)', adhb: 'NV.IND.MANF.CD', adhk: 'NV.IND.MANF.KD' },
  { kode: 'B', nama: 'Industri Lainnya (Tambang, Listrik, Air, Konstruksi)*', adhb: 'NV.IND.TOTL.CD', adhk: 'NV.IND.TOTL.KD' },
  { kode: 'G', nama: 'Sektor Jasa (Agregat Tersier)*', adhb: 'NV.SRV.TOTL.CD', adhk: 'NV.SRV.TOTL.KD' },
] as const;

async function fetchWbSeries(
  country: string,
  indicator: string,
  tahunMulai: number,
  tahunAkhir: number
): Promise<Record<number, number>> {
  const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?format=json&date=${tahunMulai}:${tahunAkhir}&per_page=100`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`World Bank API menolak permintaan (HTTP ${resp.status}) untuk kode negara '${country}'.`);
  }
  const payload = (await resp.json()) as unknown;
  if (Array.isArray(payload) && payload.length === 1 && typeof payload[0] === 'object' && payload[0] !== null && 'message' in payload[0]) {
    throw new Error(`Kode negara '${country}' tidak dikenali World Bank API. Gunakan kode ISO-3 (mis. IDN, MYS, SGP).`);
  }
  if (!Array.isArray(payload) || payload.length < 2 || !Array.isArray(payload[1])) return {};
  const out: Record<number, number> = {};
  for (const item of payload[1] as Array<{ date?: string; value?: number | null }>) {
    if (item.date && item.value !== null && item.value !== undefined) {
      out[Number(item.date)] = Number(item.value);
    }
  }
  return out;
}

export async function ambilDataWorldBank(
  countryCode = 'IDN',
  tahunMulai = 2019,
  tahunAkhir = 2024
): Promise<{
  clean: CleanPdrbRow[];
  wilayah: string;
  kodeBps: string;
  satuan: SatuanCode;
  sumber: string;
  catatan: string;
}> {
  const code = countryCode.trim().toUpperCase();
  if (!code) throw new Error('Kode negara ISO-3 wajib diisi (contoh: IDN).');
  if (tahunMulai > tahunAkhir) throw new Error('Tahun mulai tidak boleh lebih besar dari tahun akhir.');

  const popPromise = fetchWbSeries(code, 'SP.POP.TOTL', tahunMulai, tahunAkhir).catch(() => ({} as Record<number, number>));
  const seriesPromises = WB_SEKTOR_INDICATORS.map(async (item) => {
    const [adhb, adhk] = await Promise.all([
      fetchWbSeries(code, item.adhb, tahunMulai, tahunAkhir),
      fetchWbSeries(code, item.adhk, tahunMulai, tahunAkhir),
    ]);
    return { kode: item.kode, nama: item.nama, adhb, adhk };
  });

  const [popMap, results] = await Promise.all([popPromise, Promise.all(seriesPromises)]);
  const byKode = new Map(results.map((r) => [r.kode, r]));

  const allYears = Array.from(
    new Set(
      results.flatMap((r) => [
        ...Object.keys(r.adhb).map(Number),
        ...Object.keys(r.adhk).map(Number),
      ])
    )
  ).sort((a, b) => a - b);

  if (allYears.length === 0) {
    throw new Error(`World Bank tidak mengembalikan data untuk '${code}' (${tahunMulai}–${tahunAkhir}).`);
  }

  const rawRows: RawRow[] = [];
  const manf = byKode.get('C');
  for (const y of allYears) {
    const manfB = manf?.adhb[y];
    const manfK = manf?.adhk[y];
    for (const item of WB_SEKTOR_INDICATORS) {
      const rec = byKode.get(item.kode);
      let valB = rec?.adhb[y];
      let valK = rec?.adhk[y];
      if (item.kode === 'B' && valB !== undefined && manfB !== undefined) valB = Math.max(valB - manfB, 0);
      if (item.kode === 'B' && valK !== undefined && manfK !== undefined) valK = Math.max(valK - manfK, 0);
      if (valB === undefined || valK === undefined) continue;
      rawRows.push({
        tahun: y,
        kode_kategori: item.kode,
        subsektor: item.nama,
        adhb: Math.round((valB / 1e6) * 100) / 100,
        adhk: Math.round((valK / 1e6) * 100) / 100,
        penduduk: popMap[y] ?? '',
        status_angka: 'Tetap',
      });
    }
  }

  const { mapping } = fuzzyMapColumns(Object.keys(rawRows[0] ?? {}));
  const { clean } = processRawRows(rawRows, mapping, {
    metodeHitung: 'direct',
    tahunDasar: 2015,
    satuan: 'JUTA_RP',
  });

  return {
    clean,
    wilayah: `World Bank — ${code} (Juta USD)`,
    kodeBps: `WB-${code}`,
    satuan: 'JUTA_RP',
    sumber: `World Bank Open Data API (${code}, ${tahunMulai}–${tahunAkhir})`,
    catatan: 'Angka World Bank bersatuan Juta USD (harga konstan 2015). Skala 10⁶ dipetakan ke Juta agar konsisten.',
  };
}

export interface BpsVarItem {
  var_id: string;
  title: string;
  subj: string;
  unit: string;
  last_update: string;
}

export async function cariVariabelBps(
  apiKey: string,
  domain = '0000',
  keyword = 'PDRB'
): Promise<BpsVarItem[]> {
  const key = apiKey.trim();
  const dom = domain.trim();
  const kw = keyword.trim();
  if (!key) throw new Error('API Key BPS WebAPI belum diisi.');
  if (!dom) throw new Error('Kode domain BPS wajib diisi (mis. 0000, 3200, 3214).');

  const params = new URLSearchParams({ model: 'var', lang: 'ind', domain: dom, key });
  if (kw) params.set('keyword', kw);

  try {
    const resp = await fetch(`https://webapi.bps.go.id/v1/api/list?${params.toString()}`);
    if (!resp.ok) {
      throw new Error(samarkanApiKey(`BPS WebAPI menolak permintaan (HTTP ${resp.status}).`, key));
    }
    const payload = (await resp.json()) as {
      status?: string;
      message?: string;
      'data-availability'?: string;
      data?: unknown[];
    };
    if (payload.status !== 'OK') {
      throw new Error(samarkanApiKey(payload.message ?? 'BPS WebAPI mengembalikan status bukan OK.', key));
    }
    if (payload['data-availability'] !== 'available' || !Array.isArray(payload.data) || !Array.isArray(payload.data[1])) {
      return [];
    }
    const items = (payload.data[1] as Array<Record<string, unknown>>).map((it) => ({
      var_id: String(it.var_id ?? ''),
      title: String(it.title ?? ''),
      subj: String(it.subj ?? ''),
      unit: String(it.unit ?? ''),
      last_update: String(it.upd ?? ''),
    }));
    const kwLow = kw.toLowerCase();
    const filtered = kwLow
      ? items.filter((i) => i.title.toLowerCase().includes(kwLow) || i.subj.toLowerCase().includes(kwLow))
      : items;
    return (filtered.length > 0 ? filtered : items).sort((a, b) => {
      const score = (t: string) =>
        t.toLowerCase().includes('lapangan usaha') ? 0 : t.toLowerCase().includes('pdrb') ? 1 : 2;
      return score(a.title) - score(b.title);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      samarkanApiKey(
        msg.includes('Failed to fetch')
          ? 'Browser diblokir CORS atau jaringan saat menghubungi webapi.bps.go.id. Pastikan koneksi normal atau unduh tabel dari portal BPS lalu unggah lewat tab Unggah File.'
          : msg,
        key
      )
    );
  }
}

const IHI_REF_ID: Record<number, number> = {
  2010: 100.0, 2011: 107.5, 2012: 111.5, 2013: 117.1, 2014: 123.4,
  2015: 128.3, 2016: 131.5, 2017: 137.1, 2018: 142.3, 2019: 144.6,
  2020: 144.0, 2021: 152.6, 2022: 167.2, 2023: 169.8, 2024: 173.5,
  2025: 177.8, 2026: 182.2,
};

function buildAutoIhiMap(years: number[], baseYear = 2010): Record<number, number> {
  const base = IHI_REF_ID[baseYear] ?? 100;
  const out: Record<number, number> = {};
  for (const y of years) {
    const ref =
      IHI_REF_ID[y] ??
      (y > 2026 ? IHI_REF_ID[2026]! * Math.pow(1.025, y - 2026) : IHI_REF_ID[2010]! / Math.pow(1.03, 2010 - y));
    out[y] = (ref / base) * 100;
  }
  return out;
}

export async function ambilDataBpsVar(
  apiKey: string,
  domain: string,
  varId: string
): Promise<{
  clean: CleanPdrbRow[];
  wilayah: string;
  kodeBps: string;
  satuan: SatuanCode;
  sumber: string;
  catatan: string;
}> {
  const key = apiKey.trim();
  const dom = domain.trim();
  const vid = varId.trim();
  if (!key || !dom || !vid) throw new Error('API Key, kode domain, dan var_id BPS wajib diisi.');

  const url = `https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/${encodeURIComponent(dom)}/var/${encodeURIComponent(vid)}/key/${encodeURIComponent(key)}`;
  let payload: Record<string, unknown>;
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(samarkanApiKey(`BPS WebAPI error HTTP ${resp.status}`, key));
    payload = (await resp.json()) as Record<string, unknown>;
  } catch (err) {
    throw new Error(samarkanApiKey(err instanceof Error ? err.message : String(err), key));
  }

  if (payload.status !== 'OK' || payload['data-availability'] !== 'available' || !payload.datacontent) {
    throw new Error(
      samarkanApiKey(String(payload.message ?? `Data domain ${dom}, var ${vid} tidak tersedia di BPS WebAPI.`), key)
    );
  }

  const vervars = (payload.vervar as Array<{ val: string | number; label: string }> | undefined) ?? [];
  const tahuns = (payload.tahun as Array<{ val: string | number; label: string }> | undefined) ?? [];
  const turvars = (payload.turvar as Array<{ val: string | number; label: string }> | undefined) ?? [{ val: '0', label: '' }];
  const turtahunsAll = (payload.turtahun as Array<{ val: string | number; label: string }> | undefined) ?? [{ val: '0', label: '' }];
  const tahunanOnly = turtahunsAll.filter((tt) => tt.label.toLowerCase().includes('tahun'));
  const turtahuns = tahunanOnly.length > 0 ? tahunanOnly : turtahunsAll;

  const datacontent = payload.datacontent as Record<string, number>;
  const varInfo = ((payload.var as Array<{ label?: string; unit?: string }> | undefined) ?? [{}])[0];
  const judulVar = varInfo?.label ?? `BPS var ${vid}`;
  const unitVar = varInfo?.unit ?? '';

  const rawRows: Array<{ tahun: string; subsektor: string; turunan: string; nilai: number }> = [];
  for (const v of vervars) {
    for (const tv of turvars) {
      for (const th of tahuns) {
        for (const tt of turtahuns) {
          const k = `${v.val}${vid}${tv.val}${th.val}${tt.val}`;
          const val = datacontent[k];
          if (val !== undefined && val !== null) {
            rawRows.push({ tahun: String(th.label), subsektor: String(v.label), turunan: String(tv.label), nilai: Number(val) });
          }
        }
      }
    }
  }

  if (rawRows.length === 0) {
    throw new Error('Tidak ada datacontent BPS yang dapat dipetakan otomatis.');
  }

  const hasBerlaku = rawRows.some((r) => /berlaku|adhb/i.test(r.turunan));
  const hasKonstan = rawRows.some((r) => /konstan|adhk/i.test(r.turunan));
  const satuan = tebakSatuanDariTeks(`${unitVar} ${judulVar}`);
  const years = Array.from(
    new Set(rawRows.map((r) => Number(r.tahun.replace(/\*+/g, ''))).filter(Number.isFinite))
  );

  let prepared: RawRow[] = [];
  let metode: 'direct' | 'deflasi_dari_adhb' | 'reflasi_dari_adhk' = 'direct';
  let catatan = '';

  if (hasBerlaku && hasKonstan) {
    const byKey = new Map<string, { tahun: string; subsektor: string; adhb: number; adhk: number }>();
    for (const r of rawRows) {
      const k = `${r.tahun}|${r.subsektor}`;
      const ex = byKey.get(k) ?? { tahun: r.tahun, subsektor: r.subsektor, adhb: 0, adhk: 0 };
      if (/berlaku|adhb/i.test(r.turunan)) ex.adhb += r.nilai;
      else if (/konstan|adhk/i.test(r.turunan)) ex.adhk += r.nilai;
      byKey.set(k, ex);
    }
    prepared = Array.from(byKey.values());
    catatan = 'ADHB & ADHK ditarik langsung dari BPS WebAPI.';
  } else {
    const isAdhkOnly = /konstan|adhk/i.test(judulVar) || hasKonstan;
    const byKey = new Map<string, { tahun: string; subsektor: string; val: number }>();
    for (const r of rawRows) {
      const k = `${r.tahun}|${r.subsektor}`;
      const ex = byKey.get(k) ?? { tahun: r.tahun, subsektor: r.subsektor, val: 0 };
      ex.val += r.nilai;
      byKey.set(k, ex);
    }
    prepared = Array.from(byKey.values()).map((x) =>
      isAdhkOnly ? { tahun: x.tahun, subsektor: x.subsektor, adhk: x.val } : { tahun: x.tahun, subsektor: x.subsektor, adhb: x.val }
    );
    metode = isAdhkOnly ? 'reflasi_dari_adhk' : 'deflasi_dari_adhb';
    catatan = isAdhkOnly
      ? 'Tabel BPS hanya memuat ADHK; ADHB diturunkan otomatis via kurva IHI Indonesia (TD 2010=100).'
      : 'Tabel BPS hanya memuat ADHB; ADHK diturunkan otomatis via kurva IHI Indonesia (TD 2010=100).';
  }

  const { mapping } = fuzzyMapColumns(Object.keys(prepared[0] ?? {}));
  const { clean } = processRawRows(prepared, mapping, {
    metodeHitung: metode,
    indeksHargaMap: metode === 'direct' ? {} : buildAutoIhiMap(years, 2010),
    tahunDasar: 2010,
    satuan,
  });

  return {
    clean,
    wilayah: `BPS Domain ${dom} — ${judulVar.slice(0, 42)}`,
    kodeBps: dom,
    satuan,
    sumber: `BPS WebAPI domain=${dom} var=${vid}`,
    catatan,
  };
}

export async function ambilDariUrlPublik(url: string) {
  const cleanUrl = url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('URL harus diawali dengan https:// atau http://.');
  }
  let resp: Response;
  try {
    resp = await fetch(cleanUrl);
  } catch {
    throw new Error(
      'Gagal mengunduh URL langsung dari browser (kemungkinan server tujuan membatasi CORS). Unduh file tersebut di tab browser lalu unggah melalui tab Unggah File.'
    );
  }
  if (!resp.ok) {
    throw new Error(`Server URL menolak permintaan (HTTP ${resp.status}). Pastikan tautan publik dan benar.`);
  }
  const buf = await resp.arrayBuffer();
  const ctype = (resp.headers.get('content-type') ?? '').toLowerCase();
  const pathName = new URL(cleanUrl).pathname.split('/').pop() ?? '';
  const fname =
    pathName.toLowerCase().endsWith('.xlsx') || pathName.toLowerCase().endsWith('.csv')
      ? pathName
      : cleanUrl.toLowerCase().endsWith('.xlsx') || ctype.includes('spreadsheetml')
        ? 'remote.xlsx'
        : 'remote.csv';

  const analysis = await analyzeUploadedFile(buf, fname);
  return { analysis, fileName: fname };
}

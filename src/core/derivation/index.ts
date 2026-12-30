import type { MetodeDerivasi } from '../types/domain';

export type CoreDerivationMethod = Exclude<MetodeDerivasi, 'imputasi_spline' | 'linking'>;

export const METODE_DERIVASI_META: Record<
  CoreDerivationMethod,
  { label: string; desc: string; formula: string }
> = {
  direct: {
    label: 'Langsung (ADHB & ADHK sudah ada)',
    desc: 'Data mentah sudah mencantumkan nilai ADHB dan ADHK.',
    formula: 'ADHB = ADHB sumber | ADHK = ADHK sumber',
  },
  deflasi_dari_adhb: {
    label: 'Deflasi dari ADHB (hanya ada ADHB)',
    desc: 'Menurunkan ADHK dengan membagi ADHB terhadap indeks harga (tahun dasar = 100).',
    formula: 'ADHK_t = (ADHB_t / I_t) × 100',
  },
  reflasi_dari_adhk: {
    label: 'Reflasi dari ADHK (hanya ada ADHK)',
    desc: 'Menurunkan ADHB dengan mengalikan ADHK terhadap indeks harga / IHI (tahun dasar = 100).',
    formula: 'ADHB_t = ADHK_t × (I_t / 100)',
  },
  produksi_harga: {
    label: 'Pendekatan Produksi (Volume × Harga)',
    desc: 'Output = Q_t × P_t lalu dikurangi KA atau dikali Rasio NTB; ADHK via Revaluasi, Ekstrapolasi, atau Deflasi.',
    formula: 'ADHB = (Q_t × P_t) − KA | ADHK = Q_t × P_0 (Revaluasi)',
  },
  ntb_output_biaya: {
    label: 'Output − Konsumsi Antara (NTB)',
    desc: 'Nilai Tambah Bruto = Output dikurangi biaya/konsumsi antara.',
    formula: 'ADHB = Output − KA | ADHK = Output_K − KA_K (atau deflasi)',
  },
  pendekatan_biaya: {
    label: 'Pendekatan Biaya / Pendapatan',
    desc: 'Upah + Surplus Usaha + Penyusutan + Pajak Neto (atau TK × Output/TK).',
    formula: 'ADHB = BP + SU + Penyusutan + Pajak | ADHK = ADHB / I × 100',
  },
};

/**
 * Membangun indeks harga (basis tahunDasar = 100) secara maju & mundur dari inflasi tahunan (%).
 * Mempertahankan float64 penuh tanpa pembulatan internal (PRD 7.4).
 */
export function bangunIndeksDariInflasi(
  tahunList: number[],
  inflasiTahunanPct: Record<number, number>,
  tahunDasar: number
): { indeks: Record<number, number>; asumsiTahunKosong: number[] } {
  const uniqueYears = Array.from(new Set(tahunList.map((t) => Math.trunc(t)))).sort((a, b) => a - b);
  if (uniqueYears.length === 0) return { indeks: {}, asumsiTahunKosong: [] };

  const minY = Math.min(uniqueYears[0]!, tahunDasar);
  const maxY = Math.max(uniqueYears[uniqueYears.length - 1]!, tahunDasar);
  const full: Record<number, number> = { [tahunDasar]: 100.0 };
  const asumsiTahunKosong: number[] = [];

  for (let t = tahunDasar + 1; t <= maxY; t++) {
    const rawInf = inflasiTahunanPct[t];
    if (rawInf === undefined) asumsiTahunKosong.push(t);
    const inf = (rawInf ?? 0) / 100.0;
    full[t] = full[t - 1]! * (1.0 + inf);
  }

  for (let t = tahunDasar - 1; t >= minY; t--) {
    const rawInfNext = inflasiTahunanPct[t + 1];
    if (rawInfNext === undefined) asumsiTahunKosong.push(t + 1);
    const infNext = (rawInfNext ?? 0) / 100.0;
    const pembagi = 1.0 + infNext;
    full[t] = pembagi !== 0 ? full[t + 1]! / pembagi : full[t + 1]!;
  }

  const indeks: Record<number, number> = {};
  for (const t of uniqueYears) {
    const v = full[t];
    if (v !== undefined) indeks[t] = v;
  }
  return { indeks, asumsiTahunKosong: Array.from(new Set(asumsiTahunKosong)).sort((a, b) => a - b) };
}

export function deteksiRekomendasiMetode(
  mapping: Record<string, string | null>
): CoreDerivationMethod {
  const hasAdhb = Boolean(mapping.adhb);
  const hasAdhk = Boolean(mapping.adhk);
  if (hasAdhb && hasAdhk) return 'direct';
  if (hasAdhb && !hasAdhk) return 'deflasi_dari_adhb';
  if (hasAdhk && !hasAdhb) return 'reflasi_dari_adhk';
  if (mapping.volume && mapping.harga_berlaku) return 'produksi_harga';
  if (mapping.output && mapping.konsumsi_antara) return 'ntb_output_biaya';
  if (mapping.belanja_pegawai || mapping.jumlah_tenaga_kerja) return 'pendekatan_biaya';
  return 'direct';
}

export interface DeriveRowInput {
  metode: CoreDerivationMethod;
  adhb_raw?: number | null;
  adhk_raw?: number | null;
  volume?: number | null;
  harga_berlaku?: number | null;
  harga_dasar?: number | null;
  output_val?: number | null;
  output_adhk?: number | null;
  konsumsi_antara?: number | null;
  konsumsi_antara_adhk?: number | null;
  rasio_ntb?: number | null;
  indeks_harga?: number | null;
  indeks_produksi?: number | null;
  adhk_basis_awal?: number | null;
  metode_adhk_produksi?: 'revaluasi' | 'ekstrapolasi' | 'deflasi';
  belanja_pegawai?: number | null;
  surplus_usaha?: number | null;
  penyusutan?: number | null;
  pajak_neto?: number | null;
  jumlah_tenaga_kerja?: number | null;
  output_per_tk?: number | null;
}

export interface DeriveRowResult {
  adhb: number | null;
  adhk: number | null;
  label: string;
  alasanGagal: string | null;
}

function isFin(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function deriveRow(p: DeriveRowInput): DeriveRowResult {
  const rNtb = isFin(p.rasio_ntb) && p.rasio_ntb > 0 ? p.rasio_ntb : 1.0;

  if (p.metode === 'direct') {
    if (!isFin(p.adhb_raw)) {
      return { adhb: null, adhk: null, label: 'Langsung', alasanGagal: 'Nilai ADHB kosong/tidak valid' };
    }
    return {
      adhb: p.adhb_raw,
      adhk: isFin(p.adhk_raw) ? p.adhk_raw : null,
      label: 'Langsung dari data sumber',
      alasanGagal: isFin(p.adhk_raw) ? null : 'Nilai ADHK kosong',
    };
  }

  if (p.metode === 'deflasi_dari_adhb') {
    if (!isFin(p.adhb_raw)) {
      return { adhb: null, adhk: null, label: 'Deflasi', alasanGagal: 'Nilai ADHB kosong' };
    }
    if (!isFin(p.indeks_harga) || p.indeks_harga <= 0) {
      return { adhb: p.adhb_raw, adhk: null, label: 'Deflasi', alasanGagal: 'Indeks harga kosong atau <= 0' };
    }
    return {
      adhb: p.adhb_raw,
      adhk: (p.adhb_raw / p.indeks_harga) * 100.0,
      label: 'Hitung: Deflasi (ADHB / Indeks × 100)',
      alasanGagal: null,
    };
  }

  if (p.metode === 'reflasi_dari_adhk') {
    if (!isFin(p.adhk_raw)) {
      return { adhb: null, adhk: null, label: 'Reflasi', alasanGagal: 'Nilai ADHK kosong' };
    }
    if (!isFin(p.indeks_harga) || p.indeks_harga <= 0) {
      return { adhb: null, adhk: p.adhk_raw, label: 'Reflasi', alasanGagal: 'Indeks harga kosong atau <= 0' };
    }
    return {
      adhb: p.adhk_raw * (p.indeks_harga / 100.0),
      adhk: p.adhk_raw,
      label: 'Hitung: Reflasi (ADHK × Indeks / 100)',
      alasanGagal: null,
    };
  }

  if (p.metode === 'produksi_harga') {
    let outAdhb: number | null = null;
    if (isFin(p.volume) && isFin(p.harga_berlaku)) {
      outAdhb = p.volume * p.harga_berlaku;
    } else if (isFin(p.output_val)) {
      outAdhb = p.output_val;
    }
    if (outAdhb === null) {
      return { adhb: null, adhk: null, label: 'Produksi', alasanGagal: 'Volume × Harga Berlaku (atau Output) kosong' };
    }
    const adhb = isFin(p.konsumsi_antara) ? outAdhb - p.konsumsi_antara : outAdhb * rNtb;
    const mode = p.metode_adhk_produksi ?? 'revaluasi';

    if (mode === 'revaluasi') {
      if (isFin(p.volume) && isFin(p.harga_dasar)) {
        const outAdhk = p.volume * p.harga_dasar;
        const adhk = isFin(p.konsumsi_antara_adhk) ? outAdhk - p.konsumsi_antara_adhk : outAdhk * rNtb;
        return { adhb, adhk, label: 'Hitung: Produksi + Revaluasi (Q × P0)', alasanGagal: null };
      }
      return { adhb, adhk: null, label: 'Produksi + Revaluasi', alasanGagal: 'Volume atau Harga Dasar (P0) kosong' };
    }
    if (mode === 'ekstrapolasi') {
      if (isFin(p.adhk_basis_awal) && isFin(p.indeks_produksi)) {
        return {
          adhb,
          adhk: p.adhk_basis_awal * (p.indeks_produksi / 100.0),
          label: 'Hitung: Produksi + Ekstrapolasi',
          alasanGagal: null,
        };
      }
      return { adhb, adhk: null, label: 'Produksi + Ekstrapolasi', alasanGagal: 'ADHK basis atau Indeks Produksi kosong' };
    }
    if (isFin(p.indeks_harga) && p.indeks_harga > 0) {
      return {
        adhb,
        adhk: (adhb / p.indeks_harga) * 100.0,
        label: 'Hitung: Produksi + Deflasi',
        alasanGagal: null,
      };
    }
    return { adhb, adhk: null, label: 'Produksi + Deflasi', alasanGagal: 'Indeks harga kosong' };
  }

  if (p.metode === 'ntb_output_biaya') {
    if (!isFin(p.output_val) || !isFin(p.konsumsi_antara)) {
      return { adhb: null, adhk: null, label: 'NTB', alasanGagal: 'Output atau Konsumsi Antara ADHB kosong' };
    }
    const adhb = p.output_val - p.konsumsi_antara;
    if (isFin(p.output_adhk) && isFin(p.konsumsi_antara_adhk)) {
      return {
        adhb,
        adhk: p.output_adhk - p.konsumsi_antara_adhk,
        label: 'Hitung: NTB (Output − KA) Ganda',
        alasanGagal: null,
      };
    }
    if (isFin(p.indeks_harga) && p.indeks_harga > 0) {
      return {
        adhb,
        adhk: (adhb / p.indeks_harga) * 100.0,
        label: 'Hitung: NTB (Output − KA) + Deflasi',
        alasanGagal: null,
      };
    }
    return { adhb, adhk: null, label: 'NTB', alasanGagal: 'Output/KA ADHK dan Indeks Harga kosong' };
  }

  // pendekatan_biaya
  const hasKomp =
    isFin(p.belanja_pegawai) ||
    isFin(p.surplus_usaha) ||
    isFin(p.penyusutan) ||
    isFin(p.pajak_neto);
  let adhb: number | null = null;
  if (hasKomp) {
    adhb =
      (p.belanja_pegawai ?? 0) +
      (p.surplus_usaha ?? 0) +
      (p.penyusutan ?? 0) +
      (p.pajak_neto ?? 0);
  } else if (isFin(p.jumlah_tenaga_kerja) && isFin(p.output_per_tk)) {
    adhb = p.jumlah_tenaga_kerja * p.output_per_tk * rNtb;
  }
  if (adhb === null) {
    return {
      adhb: null,
      adhk: null,
      label: 'Pendekatan Biaya',
      alasanGagal: 'Komponen biaya/pendapatan atau tenaga kerja kosong',
    };
  }
  if (isFin(p.indeks_harga) && p.indeks_harga > 0) {
    return {
      adhb,
      adhk: (adhb / p.indeks_harga) * 100.0,
      label: 'Hitung: Pendapatan/Biaya + Deflasi',
      alasanGagal: null,
    };
  }
  if (isFin(p.adhk_basis_awal) && isFin(p.indeks_produksi)) {
    return {
      adhb,
      adhk: p.adhk_basis_awal * (p.indeks_produksi / 100.0),
      label: 'Hitung: Pendapatan/Biaya + Ekstrapolasi',
      alasanGagal: null,
    };
  }
  return { adhb, adhk: null, label: 'Pendekatan Biaya', alasanGagal: 'Indeks harga atau ekstrapolator kosong' };
}

export type KalkMetode =
  | 'revaluasi'
  | 'deflasi'
  | 'reflasi'
  | 'ekstrapolasi'
  | 'ntb'
  | 'biaya';

export function hitungKalkulatorMandiri(
  metode: KalkMetode,
  params: Record<string, number>
): { adhb: number | null; adhk: number | null; ihi: number | null; langkah: string[]; catatan: string } {
  const fmt = (v: number) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

  let adhb: number | null = null;
  let adhk: number | null = null;
  let langkah: string[] = [];
  let catatan = '';

  if (metode === 'revaluasi') {
    const q = params.volume ?? 0;
    const pt = params.harga_berlaku ?? 0;
    const p0 = params.harga_dasar ?? 0;
    const r = params.rasio_ntb ?? 1;
    adhb = q * pt * r;
    adhk = q * p0 * r;
    langkah = [
      `Output ADHB = ${fmt(q)} × ${fmt(pt)} = ${fmt(q * pt)}`,
      `NTB ADHB = ${fmt(q * pt)} × Rasio NTB (${r.toFixed(2)}) = ${fmt(adhb)}`,
      `Output ADHK = ${fmt(q)} × ${fmt(p0)} = ${fmt(q * p0)}`,
      `NTB ADHK = ${fmt(q * p0)} × Rasio NTB (${r.toFixed(2)}) = ${fmt(adhk)}`,
    ];
    catatan = 'Umum dipakai BPS pada Sektor A (Pertanian), B (Tambang), D (Listrik/Gas), dan I (Akomodasi).';
  } else if (metode === 'deflasi') {
    const b = params.adhb ?? 0;
    const ih = params.indeks_harga ?? 100;
    adhb = b;
    adhk = ih > 0 ? (b / ih) * 100 : null;
    langkah = [
      `ADHB = ${fmt(b)}`,
      adhk !== null ? `ADHK = (${fmt(b)} / ${fmt(ih)}) × 100 = ${fmt(adhk)}` : 'Indeks harga harus > 0',
    ];
    catatan = 'Umum dipakai BPS pada Konstruksi (IHPB), Infokom, Keuangan, dan Jasa.';
  } else if (metode === 'reflasi') {
    const k = params.adhk ?? 0;
    const ih = params.indeks_harga ?? 100;
    adhk = k;
    adhb = ih > 0 ? k * (ih / 100) : null;
    langkah = [
      `ADHK = ${fmt(k)}`,
      adhb !== null ? `ADHB = ${fmt(k)} × (${fmt(ih)} / 100) = ${fmt(adhb)}` : 'Indeks harga harus > 0',
    ];
    catatan = 'Kebalikan deflasi: menghitung ADHB saat hanya volume/ADHK dan indeks harga yang tersedia.';
  } else if (metode === 'ekstrapolasi') {
    const k0 = params.adhk_basis ?? 0;
    const iq = params.indeks_produksi ?? 100;
    const ih = params.indeks_harga ?? 100;
    adhk = k0 * (iq / 100);
    adhb = adhk * (ih / 100);
    langkah = [
      `ADHK_t = ${fmt(k0)} × (${fmt(iq)} / 100) = ${fmt(adhk)}`,
      `ADHB_t = ${fmt(adhk)} × (${fmt(ih)} / 100) = ${fmt(adhb)}`,
    ];
    catatan = 'Umum dipakai BPS pada Industri Non-Migas, Angkutan, Real Estat, dan Pemerintahan.';
  } else if (metode === 'ntb') {
    const out = params.output_adhb ?? 0;
    const ka = params.konsumsi_antara_adhb ?? 0;
    const ih = params.indeks_harga ?? 100;
    adhb = out - ka;
    adhk = ih > 0 ? (adhb / ih) * 100 : null;
    langkah = [
      `NTB ADHB = Output (${fmt(out)}) − KA (${fmt(ka)}) = ${fmt(adhb)}`,
      adhk !== null ? `NTB ADHK = (${fmt(adhb)} / ${fmt(ih)}) × 100 = ${fmt(adhk)}` : 'Indeks harga harus > 0',
    ];
    catatan = 'Definisi baku Nilai Tambah Bruto: Output dikurangi seluruh biaya/konsumsi antara.';
  } else {
    const bp = params.belanja_pegawai ?? 0;
    const su = params.surplus_usaha ?? 0;
    const dep = params.penyusutan ?? 0;
    const pj = params.pajak_neto ?? 0;
    const ih = params.indeks_harga ?? 100;
    adhb = bp + su + dep + pj;
    adhk = ih > 0 ? (adhb / ih) * 100 : null;
    langkah = [
      `ADHB = ${fmt(bp)} + ${fmt(su)} + ${fmt(dep)} + ${fmt(pj)} = ${fmt(adhb)}`,
      adhk !== null ? `ADHK = (${fmt(adhb)} / ${fmt(ih)}) × 100 = ${fmt(adhk)}` : 'Indeks harga harus > 0',
    ];
    catatan = 'Digunakan BPS untuk Administrasi Pemerintahan (O) dan jasa non-pasar.';
  }

  const ihi = adhb !== null && adhk !== null && adhk !== 0 ? (adhb / adhk) * 100 : null;
  return { adhb, adhk, ihi, langkah, catatan };
}

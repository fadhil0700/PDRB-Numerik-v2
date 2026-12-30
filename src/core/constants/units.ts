import type { SatuanCode, SatuanPilihan, StatusData } from '../types/domain';

export const SCALE_TO_RUPIAH: Record<SatuanCode, number> = {
  RUPIAH: 1,
  RIBU_RP: 1e3,
  JUTA_RP: 1e6,
  MILIAR_RP: 1e9,
  TRILIUN_RP: 1e12,
};

export const SATUAN_LABEL: Record<SatuanCode, string> = {
  RUPIAH: 'Rupiah',
  RIBU_RP: 'Ribu Rp',
  JUTA_RP: 'Juta Rp',
  MILIAR_RP: 'Miliar Rp',
  TRILIUN_RP: 'Triliun Rp',
};

export const SATUAN_SINGKAT: Record<SatuanCode, string> = {
  RUPIAH: 'Rp',
  RIBU_RP: 'Ribu',
  JUTA_RP: 'Juta',
  MILIAR_RP: 'Miliar',
  TRILIUN_RP: 'Triliun',
};

export const SATUAN_OPSI: SatuanPilihan[] = [
  'OTOMATIS',
  'RIBU_RP',
  'JUTA_RP',
  'MILIAR_RP',
  'TRILIUN_RP',
  'RUPIAH',
];

export const STATUS_LABELS: Record<StatusData, string> = {
  TETAP: 'Tetap',
  SEMENTARA: 'Sementara (*)',
  SANGAT_SEMENTARA: 'Sangat Sementara (**)',
  IMPUTASI_NUMERIK: 'Imputasi Numerik',
  ESTIMASI: 'Estimasi',
};

export function faktorKonversi(satuanIn: SatuanCode, satuanOut: SatuanCode): number {
  return SCALE_TO_RUPIAH[satuanIn] / SCALE_TO_RUPIAH[satuanOut];
}

export function tentukanSatuanOtomatis(
  nilaiMaksInput: number | null | undefined,
  satuanInput: SatuanCode
): SatuanCode {
  if (
    nilaiMaksInput === null ||
    nilaiMaksInput === undefined ||
    !Number.isFinite(nilaiMaksInput) ||
    nilaiMaksInput === 0
  ) {
    return satuanInput;
  }
  const rp = Math.abs(nilaiMaksInput) * SCALE_TO_RUPIAH[satuanInput];
  if (rp >= 1e12) return 'TRILIUN_RP';
  if (rp >= 1e9) return 'MILIAR_RP';
  if (rp >= 1e6) return 'JUTA_RP';
  if (rp >= 1e3) return 'RIBU_RP';
  return 'RUPIAH';
}

export function resolusiSatuan(
  pilihan: SatuanPilihan,
  satuanInput: SatuanCode,
  nilaiMaksInput: number
): SatuanCode {
  return pilihan === 'OTOMATIS'
    ? tentukanSatuanOtomatis(nilaiMaksInput, satuanInput)
    : pilihan;
}

export function formatAngkaId(
  val: number | null | undefined,
  desimal = 2,
  tandaPlus = false
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const nf = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  });
  const absFmt = nf.format(Math.abs(val));
  if (val < 0) return `−${absFmt}`;
  if (tandaPlus && val > 0) return `+${absFmt}`;
  return absFmt;
}

export function formatPersenId(val: number | null | undefined, desimal = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${formatAngkaId(val, desimal, true)}%`;
}

export function formatNilaiSkala(
  valInput: number | null | undefined,
  satuanInput: SatuanCode,
  satuanTampilan: SatuanCode,
  desimal = 2,
  tampilkanSatuan = true
): string {
  if (valInput === null || valInput === undefined || !Number.isFinite(valInput)) return '—';
  const konv = valInput * faktorKonversi(satuanInput, satuanTampilan);
  const angka = formatAngkaId(konv, desimal);
  return tampilkanSatuan ? `${angka} ${SATUAN_SINGKAT[satuanTampilan]}` : angka;
}

export function formatRingkasRp(
  valInput: number | null | undefined,
  satuanInput: SatuanCode,
  desimal = 2
): string {
  if (valInput === null || valInput === undefined || !Number.isFinite(valInput)) return '—';
  const rp = valInput * SCALE_TO_RUPIAH[satuanInput];
  const abs = Math.abs(rp);
  if (abs >= 1e12) return `Rp ${formatAngkaId(rp / 1e12, desimal)} T`;
  if (abs >= 1e9) return `Rp ${formatAngkaId(rp / 1e9, desimal)} M`;
  if (abs >= 1e6) return `Rp ${formatAngkaId(rp / 1e6, desimal)} Jt`;
  if (abs >= 1e3) return `Rp ${formatAngkaId(rp / 1e3, desimal)} Rb`;
  return `Rp ${formatAngkaId(rp, 0)}`;
}

export function tebakSatuanDariTeks(teks: string): SatuanCode {
  const low = teks.toLowerCase();
  if (low.includes('triliun') || low.includes('trillion')) return 'TRILIUN_RP';
  if (low.includes('miliar') || low.includes('milyar') || low.includes('billion')) return 'MILIAR_RP';
  if (low.includes('juta') || low.includes('million')) return 'JUTA_RP';
  if (low.includes('ribu') || low.includes('thousand')) return 'RIBU_RP';
  return 'JUTA_RP';
}

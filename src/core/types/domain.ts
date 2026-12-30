export type SatuanCode =
  | 'RUPIAH'
  | 'RIBU_RP'
  | 'JUTA_RP'
  | 'MILIAR_RP'
  | 'TRILIUN_RP';

export type SatuanPilihan = 'OTOMATIS' | SatuanCode;

export type StatusData =
  | 'TETAP'
  | 'SEMENTARA'
  | 'SANGAT_SEMENTARA'
  | 'IMPUTASI_NUMERIK'
  | 'ESTIMASI';

export type MetodeDerivasi =
  | 'direct'
  | 'deflasi_dari_adhb'
  | 'reflasi_dari_adhk'
  | 'produksi_harga'
  | 'ntb_output_biaya'
  | 'pendekatan_biaya'
  | 'imputasi_spline'
  | 'linking';

export type TingkatWilayah = 'NASIONAL' | 'PROVINSI' | 'KABUPATEN' | 'KOTA' | 'LAINNYA';

export type AuditAksi =
  | 'UPLOAD'
  | 'REVISI'
  | 'IMPUTASI'
  | 'LINKING'
  | 'DERIVASI'
  | 'MANUAL_EDIT'
  | 'SNAPSHOT'
  | 'HAPUS_SEMUA';

export type RawRow = Record<string, unknown>;

export interface CleanPdrbRow {
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  tahun_dasar: number;
  kode_sektor: string;
  nama_sektor: string;
  kelompok_makro: string;
  kode_sub: string;
  subsektor: string;
  match_level: string;
  matched_keyword: string;
  adhb: number;
  adhk: number | null;
  satuan: SatuanCode;
  penduduk: number | null;
  status_data: StatusData;
  metode_derivasi: MetodeDerivasi;
  metode_label: string;
}

export interface DroppedAuditRow {
  baris_asal: number;
  tahun_raw: string;
  kode_raw: string;
  subsektor_raw: string;
  alasan_saring: string;
}

export interface SubsektorMetric extends CleanPdrbRow {
  pangsa_sektor_pct: number | null;
  pangsa_adhb_pct: number | null;
  pangsa_adhk_pct: number | null;
  ihi: number | null;
  yoy_adhb_pct: number | null;
  yoy_adhk_pct: number | null;
  qtq_adhk_pct: number | null;
  ctc_adhk_pct: number | null;
  laju_ihi_pct: number | null;
  delta_pangsa_pp: number | null;
  delta_pangsa_sektor_pp: number | null;
  sog_sektor_pp: number | null;
  sumber_pertumbuhan_pp: number | null;
}

export interface SektorMetric {
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  tahun_dasar: number;
  kode_sektor: string;
  nama_sektor: string;
  kelompok_makro: string;
  adhb: number;
  adhk: number | null;
  satuan: SatuanCode;
  penduduk: number | null;
  jml_subsektor: number;
  status_data: StatusData;
  metode_label: string;
  pangsa_adhb_pct: number | null;
  pangsa_adhk_pct: number | null;
  ihi: number | null;
  yoy_adhb_pct: number | null;
  yoy_adhk_pct: number | null;
  qtq_adhk_pct: number | null;
  ctc_adhk_pct: number | null;
  laju_ihi_pct: number | null;
  delta_pangsa_pp: number | null;
  sumber_pertumbuhan_pp: number | null;
}

export interface MakroMetric {
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  kelompok_makro: string;
  adhb: number;
  adhk: number | null;
  pangsa_adhb_pct: number;
  pangsa_adhk_pct: number | null;
  sumber_pertumbuhan_pp: number | null;
  jml_sektor: number;
  jml_subsektor: number;
  ihi: number | null;
  yoy_adhb_pct: number | null;
  yoy_adhk_pct: number | null;
  laju_ihi_pct: number | null;
}

export interface TotalMetric {
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  tahun_dasar: number;
  satuan: SatuanCode;
  total_adhb: number;
  total_adhk: number | null;
  penduduk: number | null;
  jml_sektor: number;
  jml_subsektor: number;
  status_data: StatusData;
  ihi: number | null;
  yoy_adhb_pct: number | null;
  yoy_adhk_pct: number | null;
  qtq_adhk_pct: number | null;
  ctc_adhk_pct: number | null;
  laju_ihi_pct: number | null;
  pdrb_per_kapita_adhb_rp: number | null;
  pdrb_per_kapita_adhk_rp: number | null;
  hhi: number | null;
  hhi_status: 'Terdiversifikasi' | 'Moderat' | 'Sangat Terkonsentrasi' | null;
}

export interface PeriodReconciliation {
  sum_pangsa: number | null;
  pangsa_ok: boolean;
  sum_sog: number | null;
  yoy_makro: number | null;
  selisih_sog: number | null;
  sog_ok: boolean;
  sog_verifiable: boolean;
  sog_note: string;
  selisih_rollup: number;
  rollup_ok: boolean;
}

export interface HierarchicalCalcResult {
  sub: SubsektorMetric[];
  sektor: SektorMetric[];
  makro: MakroMetric[];
  total: TotalMetric[];
  audit_math: {
    has_penduduk: boolean;
    jml_duplikat: number;
    has_multi_subsektor: boolean;
    per_periode: Record<string, PeriodReconciliation>;
  };
}

export interface FormulaTrace {
  title: string;
  latexFormula: string;
  latexSubstitution: string;
  resultFormatted: string;
  interpretation: string;
}

export interface AnomaliItem {
  tingkat: 'tinggi' | 'sedang' | 'info';
  tahun: string;
  judul: string;
  penjelasan: string;
}

export interface MetodologiInfo {
  ruang_lingkup: string;
  kbli_codes: string;
  pendekatan: string;
  metode_adhk: string;
  indikator: string;
  sumber_data: string;
  tips_anomali: string;
  keywords: string;
}

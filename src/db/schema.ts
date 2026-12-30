import Dexie, { type Table } from 'dexie';
import type {
  AuditAksi,
  MetodeDerivasi,
  SatuanCode,
  StatusData,
  TingkatWilayah,
} from '../core/types/domain';

export interface WilayahRow {
  id?: number;
  kode_bps: string;
  nama_wilayah: string;
  tingkat: TingkatWilayah;
  is_sintetis: boolean;
}

export interface KategoriRow {
  id?: number;
  kode_kategori: string;
  nama: string;
  kelompok: string;
  urutan: number;
}

export interface SubsektorRow {
  id?: number;
  kategori_id: number;
  kode_kategori: string;
  kode_subsektor: string;
  nama: string;
  aktif: boolean;
}

export interface PendudukRow {
  id?: number;
  wilayah_id: number;
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  jumlah: number;
}

export interface PdrbNilaiRow {
  id?: number;
  wilayah_id: number;
  subsektor_id: number;
  tahun: number;
  triwulan: 0 | 1 | 2 | 3 | 4;
  tahun_dasar: number;
  adhb: number;
  adhk: number | null;
  satuan: SatuanCode;
  status_data: StatusData;
  metode_derivasi: MetodeDerivasi;
  sumber: string;
  versi: number;
  is_aktif: 0 | 1;
  snapshot_id: number | null;
  created_at: string;
}

export interface PdrbAuditLogRow {
  id?: number;
  pdrb_nilai_id: number | null;
  aksi: AuditAksi;
  ringkasan: string;
  payload_json: string;
  created_at: string;
}

export interface ColumnPresetRow {
  id?: number;
  nama_preset: string;
  mapping_json: string;
  updated_at: string;
}

export interface SnapshotRow {
  id?: number;
  hash_dataset: string;
  wilayah_id: number;
  judul: string;
  catatan: string;
  tahun_dasar: number;
  satuan: SatuanCode;
  is_sintetis: boolean;
  created_at: string;
}

export class PdrbDatabase extends Dexie {
  wilayah!: Table<WilayahRow, number>;
  kategori_lapangan_usaha!: Table<KategoriRow, number>;
  subsektor!: Table<SubsektorRow, number>;
  penduduk_periode!: Table<PendudukRow, number>;
  pdrb_nilai!: Table<PdrbNilaiRow, number>;
  pdrb_audit_log!: Table<PdrbAuditLogRow, number>;
  column_presets!: Table<ColumnPresetRow, number>;
  snapshot!: Table<SnapshotRow, number>;

  constructor(name = 'pdrb_numerik_v2') {
    super(name);
    this.version(1).stores({
      wilayah: '++id, &kode_bps, nama_wilayah, tingkat',
      kategori_lapangan_usaha: '++id, &kode_kategori, urutan',
      subsektor: '++id, kategori_id, &kode_subsektor, aktif',
      penduduk_periode: '++id, &[wilayah_id+tahun+triwulan], wilayah_id',
      pdrb_nilai:
        '++id, [wilayah_id+tahun_dasar+is_aktif], [wilayah_id+subsektor_id+tahun+triwulan+tahun_dasar+is_aktif], subsektor_id, status_data, snapshot_id',
      pdrb_audit_log: '++id, pdrb_nilai_id, aksi, created_at',
      column_presets: '++id, &nama_preset, updated_at',
      snapshot: '++id, &hash_dataset, judul, created_at',
    });
  }
}

export const db = new PdrbDatabase();

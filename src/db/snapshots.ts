import { db, type SnapshotRow } from './schema';
import type { SatuanCode } from '../core/types/domain';

export async function hitungHashDataset(payload: unknown): Promise<string> {
  const canonical = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(canonical);
  const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function simpanSnapshot(params: {
  wilayah_id: number;
  judul: string;
  catatan?: string;
  tahun_dasar: number;
  satuan: SatuanCode;
  is_sintetis: boolean;
  canonicalRows: unknown;
}): Promise<{ snapshot: SnapshotRow; duplicate: boolean }> {
  const hash = await hitungHashDataset({
    wilayah_id: params.wilayah_id,
    tahun_dasar: params.tahun_dasar,
    satuan: params.satuan,
    rows: params.canonicalRows,
  });

  const existing = await db.snapshot.where('hash_dataset').equals(hash).first();
  if (existing) {
    return { snapshot: existing, duplicate: true };
  }

  const now = new Date().toISOString();
  const id = await db.snapshot.add({
    hash_dataset: hash,
    wilayah_id: params.wilayah_id,
    judul: params.judul,
    catatan: params.catatan ?? '',
    tahun_dasar: params.tahun_dasar,
    satuan: params.satuan,
    is_sintetis: params.is_sintetis,
    created_at: now,
  });

  await db.pdrb_audit_log.add({
    pdrb_nilai_id: null,
    aksi: 'SNAPSHOT',
    ringkasan: `Snapshot dibuat: ${params.judul}`,
    payload_json: JSON.stringify({ before: null, after: { id, hash, judul: params.judul } }),
    created_at: now,
  });

  const created = (await db.snapshot.get(id))!;
  return { snapshot: created, duplicate: false };
}

export async function daftarSnapshot(): Promise<SnapshotRow[]> {
  return db.snapshot.orderBy('created_at').reverse().toArray();
}

export async function ubahMetaSnapshot(
  id: number,
  judul: string,
  catatan: string
): Promise<void> {
  await db.snapshot.update(id, { judul, catatan });
}

export async function hapusSnapshot(id: number): Promise<void> {
  await db.snapshot.delete(id);
}

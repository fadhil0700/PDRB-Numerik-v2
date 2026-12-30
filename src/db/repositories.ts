import { db, type PdrbNilaiRow, type WilayahRow } from './schema';
import { simpanSnapshot } from './snapshots';
import { SEKTOR_MASTER, SUBSEKTOR_MASTER } from '../core/catalog';
import type {
  AuditAksi,
  CleanPdrbRow,
  SatuanCode,
  TingkatWilayah,
} from '../core/types/domain';

export async function ensureCatalogSeeded(): Promise<void> {
  const katCount = await db.kategori_lapangan_usaha.count();
  if (katCount > 0) return;

  await db.transaction('rw', [db.kategori_lapangan_usaha, db.subsektor], async () => {
    const katIdByKode = new Map<string, number>();
    for (let i = 0; i < SEKTOR_MASTER.length; i++) {
      const sek = SEKTOR_MASTER[i]!;
      const id = await db.kategori_lapangan_usaha.add({
        kode_kategori: sek.kode,
        nama: sek.nama,
        kelompok: sek.kelompok,
        urutan: i + 1,
      });
      katIdByKode.set(sek.kode, id);
      // Subsektor agregat sintetis <kode>.00
      await db.subsektor.add({
        kategori_id: id,
        kode_kategori: sek.kode,
        kode_subsektor: `${sek.kode}.00`,
        nama: `${sek.nama} (Agregat)`,
        aktif: true,
      });
    }

    for (const sub of SUBSEKTOR_MASTER) {
      const katId = katIdByKode.get(sub.kode_sektor);
      if (katId === undefined) continue;
      const exists = await db.subsektor.where('kode_subsektor').equals(sub.kode_sub).first();
      if (!exists) {
        await db.subsektor.add({
          kategori_id: katId,
          kode_kategori: sub.kode_sektor,
          kode_subsektor: sub.kode_sub,
          nama: sub.nama,
          aktif: true,
        });
      }
    }
  });
}

export async function upsertWilayah(params: {
  kode_bps: string;
  nama_wilayah: string;
  tingkat: TingkatWilayah;
  is_sintetis?: boolean;
}): Promise<WilayahRow> {
  const existing = await db.wilayah.where('kode_bps').equals(params.kode_bps).first();
  if (existing) return existing;
  const id = await db.wilayah.add({
    kode_bps: params.kode_bps,
    nama_wilayah: params.nama_wilayah,
    tingkat: params.tingkat,
    is_sintetis: params.is_sintetis ?? false,
  });
  return (await db.wilayah.get(id))!;
}

function approxEqual(a: number | null, b: number | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  const denom = Math.max(Math.abs(a), Math.abs(b), 1);
  return Math.abs(a - b) / denom < 1e-12;
}

export interface CommitBatchParams {
  wilayah: { kode_bps: string; nama_wilayah: string; tingkat: TingkatWilayah; is_sintetis?: boolean };
  rows: CleanPdrbRow[];
  sumber: string;
  judulSnapshot?: string;
  catatanSnapshot?: string;
  aksi?: AuditAksi;
}

export async function commitPdrbBatch(params: CommitBatchParams): Promise<{
  wilayahId: number;
  snapshotId: number;
  inserted: number;
  revised: number;
  unchanged: number;
  duplicateSnapshot: boolean;
}> {
  await ensureCatalogSeeded();
  const wil = await upsertWilayah(params.wilayah);
  const wilayahId = wil.id!;
  const now = new Date().toISOString();

  const first = params.rows[0];
  const tahunDasar = first?.tahun_dasar ?? 2010;
  const satuan: SatuanCode = first?.satuan ?? 'JUTA_RP';
  const years = Array.from(new Set(params.rows.map((r) => r.tahun))).sort((a, b) => a - b);
  const rentang =
    years.length >= 2 ? `${years[0]}–${years[years.length - 1]}` : years[0] ? String(years[0]) : '—';

  const canonicalRows = [...params.rows]
    .sort((a, b) =>
      a.tahun !== b.tahun
        ? a.tahun - b.tahun
        : a.triwulan !== b.triwulan
          ? a.triwulan - b.triwulan
          : a.kode_sub.localeCompare(b.kode_sub)
    )
    .map((r) => ({
      t: r.tahun,
      q: r.triwulan,
      s: r.kode_sub,
      b: r.adhb,
      k: r.adhk,
      st: r.status_data,
    }));

  const { snapshot, duplicate } = await simpanSnapshot({
    wilayah_id: wilayahId,
    judul: params.judulSnapshot ?? `${wil.nama_wilayah} ${rentang} (${params.sumber})`,
    catatan: params.catatanSnapshot ?? '',
    tahun_dasar: tahunDasar,
    satuan,
    is_sintetis: wil.is_sintetis,
    canonicalRows,
  });

  let inserted = 0;
  let revised = 0;
  let unchanged = 0;

  await db.transaction(
    'rw',
    [db.subsektor, db.kategori_lapangan_usaha, db.pdrb_nilai, db.penduduk_periode, db.pdrb_audit_log],
    async () => {
      const subByKode = new Map<string, number>();
      const allSubs = await db.subsektor.toArray();
      for (const s of allSubs) subByKode.set(s.kode_subsektor, s.id!);

      const katByKode = new Map<string, number>();
      const allKats = await db.kategori_lapangan_usaha.toArray();
      for (const k of allKats) katByKode.set(k.kode_kategori, k.id!);

      const seenPop = new Set<string>();

      for (const row of params.rows) {
        let subId = subByKode.get(row.kode_sub);
        if (subId === undefined) {
          const katId = katByKode.get(row.kode_sektor);
          if (katId !== undefined) {
            const fallbackKode = `${row.kode_sektor}.00`;
            subId = subByKode.get(fallbackKode);
          }
        }
        if (subId === undefined) continue;

        if (row.penduduk !== null && row.penduduk > 0) {
          const popKey = `${wilayahId}|${row.tahun}|${row.triwulan}`;
          if (!seenPop.has(popKey)) {
            seenPop.add(popKey);
            const exPop = await db.penduduk_periode
              .where('[wilayah_id+tahun+triwulan]')
              .equals([wilayahId, row.tahun, row.triwulan])
              .first();
            if (exPop) {
              await db.penduduk_periode.update(exPop.id!, { jumlah: row.penduduk });
            } else {
              await db.penduduk_periode.add({
                wilayah_id: wilayahId,
                tahun: row.tahun,
                triwulan: row.triwulan,
                jumlah: row.penduduk,
              });
            }
          }
        }

        const existing = await db.pdrb_nilai
          .where('[wilayah_id+subsektor_id+tahun+triwulan+tahun_dasar+is_aktif]')
          .equals([wilayahId, subId, row.tahun, row.triwulan, row.tahun_dasar, 1])
          .first();

        if (existing) {
          const same =
            approxEqual(existing.adhb, row.adhb) &&
            approxEqual(existing.adhk, row.adhk) &&
            existing.status_data === row.status_data;
          if (same) {
            unchanged++;
            continue;
          }
          await db.pdrb_nilai.update(existing.id!, { is_aktif: 0 });
          const newId = await db.pdrb_nilai.add({
            wilayah_id: wilayahId,
            subsektor_id: subId,
            tahun: row.tahun,
            triwulan: row.triwulan,
            tahun_dasar: row.tahun_dasar,
            adhb: row.adhb,
            adhk: row.adhk,
            satuan: row.satuan,
            status_data: row.status_data,
            metode_derivasi: row.metode_derivasi,
            sumber: params.sumber,
            versi: existing.versi + 1,
            is_aktif: 1,
            snapshot_id: snapshot.id!,
            created_at: now,
          });
          await db.pdrb_audit_log.add({
            pdrb_nilai_id: newId,
            aksi: params.aksi ?? 'REVISI',
            ringkasan: `Revisi ${row.kode_sub} (${row.tahun}) v${existing.versi} → v${existing.versi + 1}`,
            payload_json: JSON.stringify({
              before: { adhb: existing.adhb, adhk: existing.adhk, status: existing.status_data, versi: existing.versi },
              after: { adhb: row.adhb, adhk: row.adhk, status: row.status_data, versi: existing.versi + 1 },
            }),
            created_at: now,
          });
          revised++;
        } else {
          const newId = await db.pdrb_nilai.add({
            wilayah_id: wilayahId,
            subsektor_id: subId,
            tahun: row.tahun,
            triwulan: row.triwulan,
            tahun_dasar: row.tahun_dasar,
            adhb: row.adhb,
            adhk: row.adhk,
            satuan: row.satuan,
            status_data: row.status_data,
            metode_derivasi: row.metode_derivasi,
            sumber: params.sumber,
            versi: 1,
            is_aktif: 1,
            snapshot_id: snapshot.id!,
            created_at: now,
          });
          inserted++;
          if (inserted === 1) {
            await db.pdrb_audit_log.add({
              pdrb_nilai_id: newId,
              aksi: params.aksi ?? 'UPLOAD',
              ringkasan: `Commit ${params.rows.length} baris untuk ${wil.nama_wilayah} (${params.sumber})`,
              payload_json: JSON.stringify({ before: null, after: { sumber: params.sumber, count: params.rows.length } }),
              created_at: now,
            });
          }
        }
      }
    }
  );

  return {
    wilayahId,
    snapshotId: snapshot.id!,
    inserted,
    revised,
    unchanged,
    duplicateSnapshot: duplicate,
  };
}

export async function loadActiveCleanRows(
  wilayahId: number,
  tahunDasar?: number
): Promise<CleanPdrbRow[]> {
  const [nilaiRows, subs, kats, pops] = await Promise.all([
    tahunDasar !== undefined
      ? db.pdrb_nilai
          .where('[wilayah_id+tahun_dasar+is_aktif]')
          .equals([wilayahId, tahunDasar, 1])
          .toArray()
      : db.pdrb_nilai
          .filter((r) => r.wilayah_id === wilayahId && r.is_aktif === 1)
          .toArray(),
    db.subsektor.toArray(),
    db.kategori_lapangan_usaha.toArray(),
    db.penduduk_periode.where('wilayah_id').equals(wilayahId).toArray(),
  ]);

  const subMap = new Map(subs.map((s) => [s.id!, s]));
  const katMap = new Map(kats.map((k) => [k.id!, k]));
  const popMap = new Map(pops.map((p) => [`${p.tahun}|${p.triwulan}`, p.jumlah]));

  return nilaiRows.map((r) => {
    const sub = subMap.get(r.subsektor_id);
    const kat = sub ? katMap.get(sub.kategori_id) : undefined;
    return {
      tahun: r.tahun,
      triwulan: r.triwulan,
      tahun_dasar: r.tahun_dasar,
      kode_sektor: kat?.kode_kategori ?? sub?.kode_kategori ?? '—',
      nama_sektor: kat?.nama ?? 'Belum Terpetakan',
      kelompok_makro: kat?.kelompok ?? 'Belum Terpetakan',
      kode_sub: sub?.kode_subsektor ?? '—',
      subsektor: sub?.nama ?? 'Tidak Diketahui',
      match_level: 'db',
      matched_keyword: '',
      adhb: r.adhb,
      adhk: r.adhk,
      satuan: r.satuan,
      penduduk: popMap.get(`${r.tahun}|${r.triwulan}`) ?? null,
      status_data: r.status_data,
      metode_derivasi: r.metode_derivasi,
      metode_label: r.metode_derivasi,
    };
  });
}

export async function loadAllVersionsForWilayah(
  wilayahId: number,
  tahunDasar?: number
): Promise<PdrbNilaiRow[]> {
  return db.pdrb_nilai
    .filter(
      (r) =>
        r.wilayah_id === wilayahId &&
        (tahunDasar === undefined || r.tahun_dasar === tahunDasar)
    )
    .toArray();
}

export async function getTableCounts(): Promise<Record<string, number>> {
  const [wilayah, kategori, subsektor, penduduk, nilai, audit, presets, snapshots] =
    await Promise.all([
      db.wilayah.count(),
      db.kategori_lapangan_usaha.count(),
      db.subsektor.count(),
      db.penduduk_periode.count(),
      db.pdrb_nilai.count(),
      db.pdrb_audit_log.count(),
      db.column_presets.count(),
      db.snapshot.count(),
    ]);
  return {
    wilayah,
    kategori_lapangan_usaha: kategori,
    subsektor,
    penduduk_periode: penduduk,
    pdrb_nilai: nilai,
    pdrb_audit_log: audit,
    column_presets: presets,
    snapshot: snapshots,
  };
}

export async function hapusSeluruhDataLokal(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.wilayah,
      db.kategori_lapangan_usaha,
      db.subsektor,
      db.penduduk_periode,
      db.pdrb_nilai,
      db.pdrb_audit_log,
      db.column_presets,
      db.snapshot,
    ],
    async () => {
      await Promise.all([
        db.wilayah.clear(),
        db.kategori_lapangan_usaha.clear(),
        db.subsektor.clear(),
        db.penduduk_periode.clear(),
        db.pdrb_nilai.clear(),
        db.pdrb_audit_log.clear(),
        db.column_presets.clear(),
        db.snapshot.clear(),
      ]);
    }
  );
}

export async function saveColumnPreset(
  namaPreset: string,
  mapping: Record<string, string | null>
): Promise<void> {
  const now = new Date().toISOString();
  const ex = await db.column_presets.where('nama_preset').equals(namaPreset).first();
  if (ex) {
    await db.column_presets.update(ex.id!, {
      mapping_json: JSON.stringify(mapping),
      updated_at: now,
    });
  } else {
    await db.column_presets.add({
      nama_preset: namaPreset,
      mapping_json: JSON.stringify(mapping),
      updated_at: now,
    });
  }
}

export async function listColumnPresets(): Promise<
  Array<{ id: number; nama_preset: string; mapping: Record<string, string | null>; updated_at: string }>
> {
  const rows = await db.column_presets.orderBy('updated_at').reverse().toArray();
  return rows.map((r) => ({
    id: r.id!,
    nama_preset: r.nama_preset,
    mapping: JSON.parse(r.mapping_json) as Record<string, string | null>,
    updated_at: r.updated_at,
  }));
}

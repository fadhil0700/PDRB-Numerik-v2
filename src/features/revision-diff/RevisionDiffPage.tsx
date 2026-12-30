import { useEffect, useMemo, useState } from 'react';
import { GitCompare, History, Trash2, Download } from 'lucide-react';
import { db, type PdrbAuditLogRow, type SnapshotRow } from '../../db/schema';
import { hapusSnapshot, ubahMetaSnapshot } from '../../db/snapshots';
import { computeRevisionDiff } from '../../core/diff';
import { rowsToSafeCsv } from '../../core/export';
import { formatAngkaId, formatPersenId } from '../../core/constants/units';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import type { CleanPdrbRow } from '../../core/types/domain';

export function RevisionDiffPage({ wilayahId }: { wilayahId: number }) {
  const store = useWorkspaceStore();
  const [tab, setTab] = useState<'diff' | 'audit' | 'snapshots'>('diff');
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [auditLogs, setAuditLogs] = useState<PdrbAuditLogRow[]>([]);
  const [aksiFilter, setAksiFilter] = useState('ALL');
  const [snapshots, setSnapshots] = useState<SnapshotRow[]>([]);
  const [v1Rows, setV1Rows] = useState<CleanPdrbRow[]>([]);
  const [vLatestRows, setVLatestRows] = useState<CleanPdrbRow[]>([]);
  const [editId, setEditId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');

  useEffect(() => {
    (async () => {
      const [logs, snaps, allVals, subs, kats] = await Promise.all([
        db.pdrb_audit_log.orderBy('created_at').reverse().limit(200).toArray(),
        db.snapshot.orderBy('created_at').reverse().toArray(),
        db.pdrb_nilai.filter((r) => r.wilayah_id === wilayahId).toArray(),
        db.subsektor.toArray(),
        db.kategori_lapangan_usaha.toArray(),
      ]);
      setAuditLogs(logs);
      setSnapshots(snaps);

      const subMap = new Map(subs.map((s) => [s.id!, s]));
      const katMap = new Map(kats.map((k) => [k.id!, k]));
      const toClean = (r: (typeof allVals)[number]): CleanPdrbRow => {
        const sub = subMap.get(r.subsektor_id);
        const kat = sub ? katMap.get(sub.kategori_id) : undefined;
        return {
          tahun: r.tahun,
          triwulan: r.triwulan,
          tahun_dasar: r.tahun_dasar,
          kode_sektor: kat?.kode_kategori ?? '—',
          nama_sektor: kat?.nama ?? '—',
          kelompok_makro: kat?.kelompok ?? '—',
          kode_sub: sub?.kode_subsektor ?? '—',
          subsektor: sub?.nama ?? '—',
          match_level: 'db',
          matched_keyword: '',
          adhb: r.adhb,
          adhk: r.adhk,
          satuan: r.satuan,
          penduduk: null,
          status_data: r.status_data,
          metode_derivasi: r.metode_derivasi,
          metode_label: r.metode_derivasi,
        };
      };

      setV1Rows(allVals.filter((r) => r.versi === 1).map(toClean));
      setVLatestRows(allVals.filter((r) => r.is_aktif === 1).map(toClean));
    })();
  }, [wilayahId, store.dataVersion]);

  const diff = useMemo(() => computeRevisionDiff(v1Rows, vLatestRows), [v1Rows, vLatestRows]);
  const visibleRows = onlyChanged ? diff.rows.filter((r) => r.changed) : diff.rows;
  const filteredLogs = aksiFilter === 'ALL' ? auditLogs : auditLogs.filter((l) => l.aksi === aksiFilter);

  const exportAuditCsv = () => {
    const csv = rowsToSafeCsv(
      filteredLogs.map((l) => ({
        waktu: l.created_at,
        aksi: l.aksi,
        ringkasan: l.ringkasan,
      }))
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'audit_log_pdrb.csv';
    a.click();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('diff')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${tab === 'diff' ? 'btn-primary' : 'btn-secondary'}`}>
          <GitCompare className="w-3.5 h-3.5" /> Revision Diff (v1 vs Aktif)
        </button>
        <button type="button" onClick={() => setTab('audit')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${tab === 'audit' ? 'btn-primary' : 'btn-secondary'}`}>
          <History className="w-3.5 h-3.5" /> Audit Trail ({auditLogs.length})
        </button>
        <button type="button" onClick={() => setTab('snapshots')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'snapshots' ? 'btn-primary' : 'btn-secondary'}`}>
          Snapshot ({snapshots.length})
        </button>
      </div>

      {tab === 'diff' && (
        <div className="space-y-4">
          {/* Macro Shift Banner */}
          <div className="card p-4 space-y-2 border-l-4 border-l-[#D97706]">
            <div className="text-xs font-bold text-[var(--ink)]">
              Ringkasan Dampak Revisi ({diff.changedCells} sel berubah dari {diff.totalCells} sel)
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-num">
              {diff.macroShifts
                .filter((m) => m.deltaYoyPp !== null && Math.abs(m.deltaYoyPp) > 1e-6)
                .map((m) => (
                  <span key={m.tahun} className="px-2.5 py-1 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)]">
                    Tahun {m.tahun}: YoY bergeser {formatAngkaId(m.deltaYoyPp, 2, true)} pp ({formatPersenId(m.yoyBeforePct, 2)} → {formatPersenId(m.yoyAfterPct, 2)})
                  </span>
                ))}
              {diff.changedCells === 0 && (
                <span className="text-[var(--ink-3)] font-sans">Belum ada revisi antar versi pada wilayah ini.</span>
              )}
            </div>
          </div>

          <div className="card p-4 space-y-3 overflow-x-auto">
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
              Tampilkan hanya baris yang berubah ({diff.changedCells})
            </label>

            <table className="w-full text-xs text-left font-num">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-3)]">
                  <th className="py-2 pr-3">Tahun</th>
                  <th className="py-2 pr-3">Sektor / Subsektor</th>
                  <th className="py-2 pr-3 text-right">ADHB v1</th>
                  <th className="py-2 pr-3 text-right">ADHB Aktif</th>
                  <th className="py-2 pr-3 text-right">Δ ADHB</th>
                  <th className="py-2 text-right">Δ YoY (pp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleRows.slice(0, 100).map((r) => (
                  <tr key={r.key} className={r.changed ? 'bg-[var(--warn-soft)]/40' : ''}>
                    <td className="py-2 pr-3 font-bold">{r.tahun}</td>
                    <td className="py-2 pr-3 font-sans">
                      <strong>{r.kode_sektor}</strong> · {r.subsektor}
                    </td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.adhbBefore, 2)}</td>
                    <td className="py-2 pr-3 text-right">{formatAngkaId(r.adhbAfter, 2)}</td>
                    <td className="py-2 pr-3 text-right font-semibold">{formatAngkaId(r.deltaAdhb, 2, true)}</td>
                    <td className="py-2 text-right">{formatAngkaId(r.deltaYoyPp, 2, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select value={aksiFilter} onChange={(e) => setAksiFilter(e.target.value)} className="input-field text-xs">
              <option value="ALL">Semua Aksi</option>
              {['UPLOAD', 'REVISI', 'IMPUTASI', 'LINKING', 'DERIVASI', 'SNAPSHOT'].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <button type="button" onClick={exportAuditCsv} className="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Ekspor CSV
            </button>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
            {filteredLogs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-[var(--surface-2)] flex flex-wrap justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-[var(--adhb-soft)] text-[var(--adhb)] font-bold text-[10px] mr-2">
                    {l.aksi}
                  </span>
                  <span className="text-[var(--ink)] font-medium">{l.ringkasan}</span>
                </div>
                <span className="font-num text-[11px] text-[var(--ink-3)]">{l.created_at.slice(0, 19).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'snapshots' && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--ink)]">Manajemen Snapshot Dataset (SHA-256)</h2>
          <div className="space-y-2.5">
            {snapshots.map((s) => (
              <div key={s.id} className="p-3.5 rounded-xl bg-[var(--surface-2)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0 flex-1">
                  {editId === s.id ? (
                    <div className="flex gap-2">
                      <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="input-field text-xs flex-1" />
                      <button
                        type="button"
                        onClick={async () => {
                          await ubahMetaSnapshot(s.id!, editTitle, s.catatan);
                          setEditId(null);
                          store.bumpDataVersion();
                        }}
                        className="btn-primary px-3 py-1 text-xs"
                      >
                        Simpan
                      </button>
                    </div>
                  ) : (
                    <div className="font-bold text-[var(--ink)]">{s.judul}</div>
                  )}
                  <div className="font-num text-[10px] text-[var(--ink-3)] truncate">
                    SHA-256: {s.hash_dataset.slice(0, 24)}… · TD {s.tahun_dasar}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(s.id!);
                      setEditTitle(s.judul);
                    }}
                    className="btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    Ubah Judul
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await hapusSnapshot(s.id!);
                      store.bumpDataVersion();
                    }}
                    className="p-1.5 rounded-lg bg-[var(--neg-soft)] text-[var(--neg)]"
                    aria-label="Hapus snapshot"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

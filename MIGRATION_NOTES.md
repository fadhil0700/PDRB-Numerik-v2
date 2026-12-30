# MIGRATION_NOTES.md — PDRB-App (Streamlit) → PDRB-Numerik v2

## 1. Peta Migrasi Modul

| Modul Python (`legacy/streamlit/`) | Tujuan TypeScript (`src/`) | Status |
| :--- | :--- | :--- |
| `utils/kbli_catalog.py` | `src/core/catalog/*` | Direncanakan (data diekspor lossless ke `catalogData.json`) |
| `utils/pdrb_engine.py` | `src/core/constants/*`, `src/core/ingestion/*`, `src/core/pdrb/*` | Direncanakan |
| `utils/adhb_adhk_engine.py` | `src/core/derivation/*` | Direncanakan |
| `utils/narrative_engine.py` | `src/core/anomaly/*`, `src/core/narrative/*` | Direncanakan |
| `utils/export_excel.py` | `src/core/export/*` | Direncanakan |
| `utils/history_store.py` | `src/db/snapshots.ts` (SHA-256 via `crypto.subtle`) | Direncanakan |
| `utils/external_fetcher.py` | Tidak dimigrasi di v2.0 (dijadwalkan v2.1 opt-in demi CSP `connect-src 'self'`) | Dikebelakangkan |
| `utils/charts.py` | `src/components/charts/*` (ECharts modular) | Direncanakan |
| `views/*.py` | `src/features/*` (`React.lazy`) | Direncanakan |

## 2. Keputusan & Perbedaan Disengaja

1. **Indeks harga dari inflasi (`core/derivation/priceIndexFromInflation.ts`):** Python lama membulatkan indeks ke 4 desimal (`round(..., 4)`). Di v2.0, core mempertahankan float64 penuh tanpa pembulatan internal (sesuai PRD Bagian 7.4). Parity test untuk modul ini memakai toleransi relatif `1e-4`.
2. **Jumlah subsektor katalog:** `legacy/streamlit/utils/kbli_catalog.py` memuat 17 sektor (A–L, `M,N`, O, P, Q, `R,S,T,U`) dan 66 entri subsektor (beberapa sektor memiliki 1 subsektor agregat + beberapa subsektor rinci). Seluruh entri diekspor lossless ke `src/core/catalog/catalogData.json` agar 100% kompatibel dengan parity test dan klasifikasi keyword lama.
3. **Normalisasi angka per kolom:** Sesuai PRD Bagian 7.3, titik tunggal diikuti tepat 3 digit (`"1.234"`) diperlakukan sebagai pemisah ribuan hanya jika kolom tersebut mayoritas bergaya Indonesia; di level sel tunggal tanpa konteks kolom tetap mendukung mode eksplisit `'Otomatis' | 'Indonesia' | 'Internasional'`.
4. **Data Eksternal (`external_fetcher.py`):** Tidak disertakan pada v2.0 agar header CSP `connect-src 'self'` ketat dan 0 byte keluar dari browser.
5. **Penyimpanan permanen lokal:** Menggantikan session-only `history_store.py` dengan IndexedDB via Dexie 4 (8 tabel) + tombol hapus total 2 langkah.
6. **Seed Demo Purwakarta & Jabar:** Menggunakan data sintetis deterministik yang ditandai eksplisit "Data Sintetis — Bukan Angka Resmi BPS" pada UI, cetak, dan Excel.

# PDRB-Numerik v2

Platform analitik, audit kualitas data, dan pemodelan numerik **Produk Domestik Regional Bruto (PDRB) Lapangan Usaha** berbasis **100% Client-Side Local-First Web App** (React 19 + TypeScript Strict + Dexie IndexedDB + ECharts + KaTeX + ExcelJS + PWA).

## Arsitektur Privasi (0-Server)
- **0 byte data pengguna keluar dari browser:** seluruh unggahan `.xlsx`/`.csv`, perhitungan berjenjang, model numerik, dan penyusunan laporan Excel dijalankan lokal di perangkat pengguna.
- **Penyimpanan permanen lokal:** memakai IndexedDB (Dexie 4, 8 tabel) dengan versi revisi non-destruktif, snapshot SHA-256, audit trail, serta tombol **Hapus Seluruh Data Lokal** 2 langkah (`HAPUS`).
- **CSP ketat (`vercel.json`):** `connect-src 'self'`, font self-hosted (`@fontsource/plus-jakarta-sans` & `@fontsource/jetbrains-mono`), mendukung mode offline (PWA).

## Fitur Utama
1. **Onboarding & Seed Demo Sintetis:** Kabupaten Purwakarta (3214, dengan revisi 2023 v1 → v2 dan rincian subsektor) & Provinsi Jawa Barat (3200) — ditandai eksplisit *Data Sintetis — Bukan Angka Resmi BPS*.
2. **Ingestion Wizard & Audit Kualitas (Skor 0–100):** Magic Bytes Guard (`.xlsx` / CSV UTF-8), deteksi wide vs long + unpivot, fuzzy column mapper + preset, klasifikasi 2 level (17 sektor `A–L, M,N, O, P, Q, R,S,T,U` & 66 subsektor KBLI 2009), dan **Kalkulator Derivasi 6 Metode BPS**.
3. **Overview Makro & Sektor/Subsektor:** KPI lengkap (ADHB, ADHK, YoY/QtQ/CtC, Per Kapita, IHI, HHI), **Formula Inspector (KaTeX)**, cross-filter ECharts dengan alternatif tabel aksesibel, serta kaki verifikasi identitas (`∑ Pangsa = 100%`, `∑ SoG = YoY Total`).
4. **Numerical Lab:** Natural Cubic Spline (Thomas algorithm) + Leave-One-Out validation, Peramalan (OLS, Polinomial derajat 2, Holt 0-based + grid search) dengan MAE/RMSE/MAPE in-sample & holdout, Simulator What-If, dan Chain Linking Tahun Dasar.
5. **Analisis Regional:** Location Quotient (LQ), Tipologi Klassen 4 kuadran, dan Shift-Share ($N_i + M_i + C_i = \Delta E_i$).
6. **Revision Diff & Audit Trail:** perbandingan antar versi/snapshot, banner dampak pertumbuhan makro, dan ekspor CSV audit log.
7. **Report Studio:** ekspor **Excel 6 sheet berumus aktif** (`Ringkasan_Makro`, `Data_Bersih`, `Pangsa_ADHB`, `Pertumbuhan_SoG`, `Deflator_Implisit`, `Lampiran_Tabel_BPS`) + cetak Ringkasan BRS A4.

## Perintah Pengembangan
```bash
npm install
npm run dev        # Jalankan dev server lokal
npm run lint       # ESLint + boundaries check (isolasi src/core/)
npm run typecheck  # TypeScript strict check
npm run test       # 13 suite Vitest termasuk golden parity Python -> TS
npm run build      # Production build (dist/)
```

## Regenerasi Golden Fixture (Opsional)
Kode Python lama disimpan sebagai referensi read-only di `legacy/streamlit/`. Untuk memperbarui fixture parity:
```bash
python scripts/generate_golden.py
```

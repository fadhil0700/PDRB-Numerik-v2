# IMPLEMENTATION_PLAN.md — PDRB-Numerik v2

Checklist eksekusi bertahap sesuai `PRD.md` v2.1.0-PRD.

## Tahap 0 — Inspeksi & Rencana
- [x] Pindahkan kode Python lama ke `legacy/streamlit/` (read-only referensi)
- [x] Buat `scripts/generate_golden.py` & hasilkan 4 golden fixture + `dirty_sample.csv` + `catalogData.json`
- [x] Buat `IMPLEMENTATION_PLAN.md` dan `MIGRATION_NOTES.md`

## Tahap 1 — Fondasi
- [x] Setup Vite 6 + React 19 + TypeScript 5 (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) + Tailwind CSS v4
- [x] Pasang `@fontsource/plus-jakarta-sans`, `@fontsource/jetbrains-mono`, `vite-plugin-pwa`, `vercel.json` (CSP `connect-src 'self'`)
- [x] Setup ESLint (`eslint-plugin-boundaries` melarang import DOM/React/Dexie di `src/core/`), Vitest
- [x] Bangun `src/db/schema.ts` (Dexie 8 tabel), `repositories.ts`, `snapshots.ts`, `seedDemo.ts` (Purwakarta 3214 & Jabar 3200 deterministik sintetis)

## Tahap 2 — Core Engine (`src/core/` — wajib 100% lulus sebelum UI)
- [x] `core/types/` & error classes (`PdrbError` subclasses)
- [x] `core/catalog/` (17 sektor `A..L, M,N, O, P, Q, R,S,T,U` + subsektor + `classifyTwoLevel` + `methodology`)
- [x] `core/constants/` (satuan, formatter id-ID, `columnAliases`, `totalRowRegex`)
- [x] `core/ingestion/` (magic bytes guard, number normalizer, status extractor, total row filter, format detector, wide unpivot, fuzzy mapper Fuse.js, quality auditor + skor 0–100, file auto analyzer)
- [x] `core/derivation/` (6 metode BPS, indeks dari inflasi maju/mundur, `deriveRow`, `standaloneCalculator`)
- [x] `core/pdrb/` (agregasi berjenjang Subsektor → Sektor → Total, pangsa, YoY/QtQ/CtC, SoG, IHI, per kapita, HHI, rekonsiliasi, unitResolver, formulaTrace)
- [x] `core/anomaly/` & `core/narrative/` (Modified Z-Score / IQR, CAGR, dekomposisi harga vs volume, narasi sektor/makro/BRS)
- [x] `core/numerical/` (Thomas tridiagonal, Natural Cubic Spline, baseYearLinker, Gauss-Jordan OLS & Poly2, Holt 0-based + grid search, MAE/RMSE/MAPE, What-If)
- [x] `core/regional/` (LQ, Klassen, Shift-Share)
- [x] `core/diff/` (revisionDiff)
- [x] `core/export/` (`sanitizeSpreadsheetString`, `workbookBuilder` 6 sheet berumus hidup + `Lampiran_Tabel_BPS`)
- [x] `workers/compute.worker.ts` (Comlink)
- [x] 13 suite Vitest lulus 100% (termasuk `architecture.boundaries` & `parity.legacy`)

## Tahap 3 — Shell, Onboarding, Wizard, Overview, Sektor
- [x] AppShell, TopNav, Privacy Badge (0-server + hapus data lokal 2 langkah), URL sync, Pengaturan Satuan/Desimal, Mode Presentasi
- [x] Onboarding (Muat Sampel, Unggah, Unduh 3 Template CSV, Coba File Kotor)
- [x] Ingestion Wizard (upload aman, wide/long, fuzzy mapper + preset, audit skor 0–100, commit transaksional) + Kalkulator Derivasi Mandiri
- [x] Overview Makro (KPI + Formula Inspector KaTeX + Cross-filter ECharts + Tabel 17 sektor + kaki verifikasi)
- [x] Grid 17 Sektor + Detail Sektor + Detail Subsektor

## Tahap 4 — Analisis
- [x] Numerical Lab (Spline & imputasi, Linking tahun dasar, Forecasting 3 model + holdout, What-If slider)
- [x] Regional Analysis (LQ, Klassen, Shift-Share)
- [x] Revision Diff & Audit Trail + Manajemen Snapshot
- [x] Panduan & Kamus Metodologi (KaTeX + katalog searchable)

## Tahap 5 — Report Studio
- [x] Export Excel 6 sheet berumus hidup + `Lampiran_Tabel_BPS`
- [x] Cetak BRS A4 (`@media print`) + Ekspor PNG & CSV

## Tahap 6 — Quality Gate & Deploy Vercel Baru
- [x] `.github/workflows/ci.yml` & `README.md` (Bahasa Indonesia)
- [x] Verifikasi `lint`, `typecheck`, `test`, `build`, bundle size
- [x] Deploy ke project Vercel BARU terpisah (`pdrb-numerik-v2`) tanpa menyentuh `main` maupun `pdrb-studio`

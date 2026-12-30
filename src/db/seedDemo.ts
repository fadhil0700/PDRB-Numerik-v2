import { commitPdrbBatch } from './repositories';
import { SEKTOR_BY_KODE, SUBSEKTOR_BY_KODE } from '../core/catalog';
import type { CleanPdrbRow, StatusData } from '../core/types/domain';

interface SubSeedSpec {
  kodeSek: string;
  kodeSub: string;
  adhb2020: number;
  ihi2020: number;
  // Pertumbuhan riil 2021..2024
  gRiil: [number, number, number, number];
  // Inflasi IHI 2021..2024
  gIhi: [number, number, number, number];
}

const PURWAKARTA_SPECS: SubSeedSpec[] = [
  // A — Pertanian (~7.5%)
  { kodeSek: 'A', kodeSub: 'A.1', adhb2020: 2_380_000, ihi2020: 158.0, gRiil: [0.022, 0.018, -0.014, 0.032], gIhi: [0.035, 0.041, 0.048, 0.026] },
  { kodeSek: 'A', kodeSub: 'A.2', adhb2020: 760_000, ihi2020: 162.0, gRiil: [0.031, 0.039, 0.025, 0.036], gIhi: [0.028, 0.044, 0.031, 0.022] },
  { kodeSek: 'A', kodeSub: 'A.4', adhb2020: 1_040_000, ihi2020: 156.0, gRiil: [0.028, 0.033, 0.029, 0.035], gIhi: [0.024, 0.029, 0.027, 0.021] },
  { kodeSek: 'A', kodeSub: 'A.7', adhb2020: 560_000, ihi2020: 160.0, gRiil: [0.025, 0.030, 0.026, 0.031], gIhi: [0.021, 0.026, 0.024, 0.019] },
  // B — Pertambangan
  { kodeSek: 'B', kodeSub: 'B.00', adhb2020: 52_000, ihi2020: 141.0, gRiil: [-0.018, 0.024, 0.019, 0.015], gIhi: [0.032, 0.028, 0.024, 0.020] },
  // C — Industri Pengolahan (~56%)
  { kodeSek: 'C', kodeSub: 'C.2', adhb2020: 9_850_000, ihi2020: 145.0, gRiil: [0.056, 0.061, 0.064, 0.060], gIhi: [0.025, 0.022, 0.021, 0.019] },
  { kodeSek: 'C', kodeSub: 'C.4', adhb2020: 5_900_000, ihi2020: 139.0, gRiil: [0.019, -0.028, 0.021, 0.030], gIhi: [0.020, 0.018, 0.017, 0.015] },
  { kodeSek: 'C', kodeSub: 'C.13', adhb2020: 14_200_000, ihi2020: 144.0, gRiil: [0.072, 0.067, 0.060, 0.066], gIhi: [0.022, 0.020, 0.019, 0.018] },
  { kodeSek: 'C', kodeSub: 'C.9', adhb2020: 4_850_000, ihi2020: 142.0, gRiil: [0.048, 0.043, 0.051, 0.055], gIhi: [0.023, 0.021, 0.020, 0.018] },
  // D, E, F (~8%)
  { kodeSek: 'D', kodeSub: 'D.00', adhb2020: 485_000, ihi2020: 159.0, gRiil: [0.031, 0.035, 0.040, 0.044], gIhi: [0.012, 0.011, 0.010, 0.010] },
  { kodeSek: 'E', kodeSub: 'E.00', adhb2020: 26_500, ihi2020: 162.0, gRiil: [0.029, 0.031, 0.036, 0.039], gIhi: [0.013, 0.012, 0.012, 0.011] },
  { kodeSek: 'F', kodeSub: 'F.00', adhb2020: 5_050_000, ihi2020: 160.0, gRiil: [0.018, 0.036, 0.047, 0.051], gIhi: [0.038, 0.034, 0.028, 0.024] },
  // G — Perdagangan (~11.5%)
  { kodeSek: 'G', kodeSub: 'G.1', adhb2020: 1_840_000, ihi2020: 143.0, gRiil: [0.044, 0.038, 0.042, 0.046], gIhi: [0.018, 0.021, 0.020, 0.018] },
  { kodeSek: 'G', kodeSub: 'G.2', adhb2020: 5_880_000, ihi2020: 143.0, gRiil: [0.037, 0.034, 0.041, 0.045], gIhi: [0.016, 0.022, 0.020, 0.019] },
  // H — Transportasi (kontraksi 2020, rebound kuat 2021-2023)
  { kodeSek: 'H', kodeSub: 'H.2', adhb2020: 920_000, ihi2020: 158.0, gRiil: [-0.062, 0.118, 0.084, 0.068], gIhi: [0.045, 0.064, 0.033, 0.024] },
  { kodeSek: 'H', kodeSub: 'H.6', adhb2020: 540_000, ihi2020: 156.0, gRiil: [-0.038, 0.095, 0.081, 0.074], gIhi: [0.039, 0.052, 0.028, 0.022] },
  // I — Akomodasi & Mamin (kontraksi 2021, rebound)
  { kodeSek: 'I', kodeSub: 'I.00', adhb2020: 710_000, ihi2020: 135.0, gRiil: [-0.058, 0.086, 0.068, 0.062], gIhi: [0.031, 0.036, 0.025, 0.021] },
  // J — Infokom
  { kodeSek: 'J', kodeSub: 'J.00', adhb2020: 1_240_000, ihi2020: 96.5, gRiil: [0.068, 0.088, 0.092, 0.095], gIhi: [-0.018, -0.005, -0.003, -0.002] },
  // K — Jasa Keuangan
  { kodeSek: 'K', kodeSub: 'K.1', adhb2020: 1_220_000, ihi2020: 157.0, gRiil: [-0.008, 0.029, 0.041, 0.046], gIhi: [0.076, 0.021, 0.019, 0.018] },
  { kodeSek: 'K', kodeSub: 'K.2', adhb2020: 510_000, ihi2020: 156.0, gRiil: [0.014, 0.027, 0.036, 0.039], gIhi: [0.054, 0.022, 0.020, 0.019] },
  // L..R,S,T,U
  { kodeSek: 'L', kodeSub: 'L.00', adhb2020: 920_000, ihi2020: 136.0, gRiil: [0.051, 0.056, 0.050, 0.048], gIhi: [0.011, 0.009, 0.012, 0.013] },
  { kodeSek: 'M,N', kodeSub: 'M,N.00', adhb2020: 325_000, ihi2020: 154.0, gRiil: [0.088, 0.062, 0.058, 0.061], gIhi: [0.013, 0.035, 0.023, 0.020] },
  { kodeSek: 'O', kodeSub: 'O.00', adhb2020: 840_000, ihi2020: 172.0, gRiil: [-0.014, 0.017, 0.028, 0.025], gIhi: [-0.002, 0.011, 0.015, 0.016] },
  { kodeSek: 'P', kodeSub: 'P.00', adhb2020: 1_660_000, ihi2020: 156.0, gRiil: [0.021, 0.041, 0.038, 0.040], gIhi: [0.017, 0.020, 0.019, 0.018] },
  { kodeSek: 'Q', kodeSub: 'Q.00', adhb2020: 345_000, ihi2020: 148.0, gRiil: [0.046, 0.053, 0.050, 0.052], gIhi: [0.015, 0.028, 0.021, 0.019] },
  { kodeSek: 'R,S,T,U', kodeSub: 'R,S,T,U.00', adhb2020: 1_440_000, ihi2020: 144.0, gRiil: [0.092, 0.071, 0.063, 0.060], gIhi: [0.021, 0.031, 0.022, 0.019] },
];

const JABAR_WEIGHTS: Record<string, { adhb2020: number; ihi2020: number; gRiil: [number, number, number, number]; gIhi: [number, number, number, number] }> = {
  A: { adhb2020: 185_000_000, ihi2020: 159.0, gRiil: [0.024, 0.021, 0.012, 0.029], gIhi: [0.034, 0.038, 0.041, 0.025] },
  B: { adhb2020: 34_000_000, ihi2020: 142.0, gRiil: [0.011, 0.025, 0.018, 0.016], gIhi: [0.031, 0.027, 0.022, 0.019] },
  C: { adhb2020: 880_000_000, ihi2020: 144.0, gRiil: [0.046, 0.052, 0.050, 0.053], gIhi: [0.023, 0.021, 0.020, 0.018] },
  D: { adhb2020: 11_500_000, ihi2020: 158.0, gRiil: [0.033, 0.037, 0.041, 0.043], gIhi: [0.012, 0.011, 0.010, 0.010] },
  E: { adhb2020: 1_900_000, ihi2020: 161.0, gRiil: [0.031, 0.034, 0.037, 0.040], gIhi: [0.013, 0.012, 0.012, 0.011] },
  F: { adhb2020: 175_000_000, ihi2020: 160.0, gRiil: [0.026, 0.041, 0.048, 0.050], gIhi: [0.036, 0.032, 0.027, 0.023] },
  G: { adhb2020: 315_000_000, ihi2020: 143.0, gRiil: [0.042, 0.046, 0.048, 0.051], gIhi: [0.018, 0.022, 0.020, 0.018] },
  H: { adhb2020: 95_000_000, ihi2020: 157.0, gRiil: [-0.035, 0.098, 0.082, 0.070], gIhi: [0.042, 0.058, 0.031, 0.023] },
  I: { adhb2020: 56_000_000, ihi2020: 136.0, gRiil: [-0.029, 0.078, 0.066, 0.061], gIhi: [0.030, 0.034, 0.024, 0.020] },
  J: { adhb2020: 98_000_000, ihi2020: 97.0, gRiil: [0.076, 0.084, 0.089, 0.092], gIhi: [-0.012, -0.004, -0.002, -0.001] },
  K: { adhb2020: 62_000_000, ihi2020: 156.0, gRiil: [0.015, 0.032, 0.041, 0.045], gIhi: [0.052, 0.022, 0.019, 0.018] },
  L: { adhb2020: 32_000_000, ihi2020: 136.0, gRiil: [0.048, 0.052, 0.049, 0.047], gIhi: [0.012, 0.010, 0.012, 0.013] },
  'M,N': { adhb2020: 12_500_000, ihi2020: 154.0, gRiil: [0.071, 0.064, 0.059, 0.062], gIhi: [0.015, 0.032, 0.022, 0.019] },
  O: { adhb2020: 46_000_000, ihi2020: 171.0, gRiil: [0.005, 0.021, 0.029, 0.027], gIhi: [0.004, 0.012, 0.015, 0.016] },
  P: { adhb2020: 64_000_000, ihi2020: 156.0, gRiil: [0.026, 0.042, 0.039, 0.041], gIhi: [0.018, 0.020, 0.019, 0.018] },
  Q: { adhb2020: 18_000_000, ihi2020: 148.0, gRiil: [0.051, 0.056, 0.052, 0.054], gIhi: [0.016, 0.027, 0.021, 0.019] },
  'R,S,T,U': { adhb2020: 49_000_000, ihi2020: 144.0, gRiil: [0.074, 0.068, 0.061, 0.058], gIhi: [0.021, 0.029, 0.022, 0.019] },
};

const YEARS = [2020, 2021, 2022, 2023, 2024] as const;

function statusForYear(y: number): StatusData {
  if (y <= 2022) return 'TETAP';
  if (y === 2023) return 'SEMENTARA';
  return 'SANGAT_SEMENTARA';
}

function buildRowsFromSpecs(
  specs: SubSeedSpec[],
  popByYear: Record<number, number>,
  bump2023 = 1.0
): CleanPdrbRow[] {
  const rows: CleanPdrbRow[] = [];
  for (const sp of specs) {
    const sek = SEKTOR_BY_KODE[sp.kodeSek]!;
    const subMeta = SUBSEKTOR_BY_KODE[sp.kodeSub];
    const subName = subMeta ? subMeta.nama : `${sek.nama} (Agregat)`;

    let adhkCur = sp.adhb2020 / (sp.ihi2020 / 100);
    let ihiCur = sp.ihi2020;

    for (let i = 0; i < YEARS.length; i++) {
      const y = YEARS[i]!;
      if (i > 0) {
        adhkCur *= 1 + sp.gRiil[i - 1]!;
        ihiCur *= 1 + sp.gIhi[i - 1]!;
      }
      const factor = y === 2023 ? bump2023 : 1.0;
      const adhkVal = Math.round(adhkCur * factor * 100) / 100;
      const adhbVal = Math.round(adhkVal * (ihiCur / 100) * 100) / 100;

      rows.push({
        tahun: y,
        triwulan: 0,
        tahun_dasar: 2010,
        kode_sektor: sek.kode,
        nama_sektor: sek.nama,
        kelompok_makro: sek.kelompok,
        kode_sub: sp.kodeSub,
        subsektor: subName,
        match_level: 'seed_sintetis',
        matched_keyword: '',
        adhb: adhbVal,
        adhk: adhkVal,
        satuan: 'JUTA_RP',
        penduduk: popByYear[y] ?? null,
        status_data: statusForYear(y),
        metode_derivasi: 'direct',
        metode_label: 'Data Sintetis Demo',
      });
    }
  }
  return rows;
}

export async function seedDemoData(): Promise<{ purwakartaId: number; jabarId: number }> {
  const popPwk: Record<number, number> = {
    2020: 997_869,
    2021: 1_008_900,
    2022: 1_023_100,
    2023: 1_037_068,
    2024: 1_051_200,
  };
  const popJabar: Record<number, number> = {
    2020: 48_274_162,
    2021: 48_782_400,
    2022: 49_405_800,
    2023: 49_860_300,
    2024: 50_345_200,
  };

  // Commit v1 (2023 sedikit lebih rendah 0.35% agar ada histori revisi v1 -> v2)
  const pwkV1 = buildRowsFromSpecs(PURWAKARTA_SPECS, popPwk, 0.9965);
  await commitPdrbBatch({
    wilayah: {
      kode_bps: '3214',
      nama_wilayah: 'Kabupaten Purwakarta',
      tingkat: 'KABUPATEN',
      is_sintetis: true,
    },
    rows: pwkV1,
    sumber: 'DEMO_SINTETIS_V1',
    judulSnapshot: 'Kabupaten Purwakarta 2020–2024 (Draf v1 · Data Sintetis)',
    catatanSnapshot: 'Data sintetis awal sebelum revisi angka sementara 2023.',
    aksi: 'UPLOAD',
  });

  // Commit v2 (revisi 2023 non-destruktif)
  const pwkV2 = buildRowsFromSpecs(PURWAKARTA_SPECS, popPwk, 1.0);
  const resPwk = await commitPdrbBatch({
    wilayah: {
      kode_bps: '3214',
      nama_wilayah: 'Kabupaten Purwakarta',
      tingkat: 'KABUPATEN',
      is_sintetis: true,
    },
    rows: pwkV2,
    sumber: 'DEMO_SINTETIS_V2',
    judulSnapshot: 'Kabupaten Purwakarta 2020–2024 (Revisi v2 · Data Sintetis)',
    catatanSnapshot: 'Data sintetis untuk demo (bukan angka resmi BPS).',
    aksi: 'REVISI',
  });

  // Commit Provinsi Jawa Barat
  const jabarSpecs: SubSeedSpec[] = Object.entries(JABAR_WEIGHTS).map(([kodeSek, cfg]) => ({
    kodeSek,
    kodeSub: `${kodeSek}.00`,
    adhb2020: cfg.adhb2020,
    ihi2020: cfg.ihi2020,
    gRiil: cfg.gRiil,
    gIhi: cfg.gIhi,
  }));
  const jabarRows = buildRowsFromSpecs(jabarSpecs, popJabar, 1.0);
  const resJabar = await commitPdrbBatch({
    wilayah: {
      kode_bps: '3200',
      nama_wilayah: 'Provinsi Jawa Barat',
      tingkat: 'PROVINSI',
      is_sintetis: true,
    },
    rows: jabarRows,
    sumber: 'DEMO_SINTETIS_JABAR',
    judulSnapshot: 'Provinsi Jawa Barat 2020–2024 (Acuan Regional · Data Sintetis)',
    catatanSnapshot: 'Data sintetis acuan regional untuk modul LQ, Klassen, dan Shift-Share.',
    aksi: 'UPLOAD',
  });

  return { purwakartaId: resPwk.wilayahId, jabarId: resJabar.wilayahId };
}

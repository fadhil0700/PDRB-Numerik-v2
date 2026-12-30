import { ambilInfoMetodologi } from '../catalog';
import { computeCagr, decomposePriceVolume, detectSeriesAnomalies } from '../anomaly';
import { formatAngkaId, formatNilaiSkala } from '../constants/units';
import type {
  AnomaliItem,
  MakroMetric,
  MetodologiInfo,
  SatuanCode,
  SektorMetric,
  SubsektorMetric,
  TotalMetric,
} from '../types/domain';

export interface SectorNarrative {
  perhitungan: string[];
  fenomena: string[];
  anomali: AnomaliItem[];
  metodologi: MetodologiInfo;
  cagrAdhkPct: number | null;
}

export function buatNarasiSektor(
  seri: Array<SektorMetric | SubsektorMetric>,
  total: TotalMetric[],
  opts: {
    kodeSektor: string;
    kodeSub?: string;
    namaEntitas: string;
    tahunFokus: number;
    satuanIn: SatuanCode;
    satuanOut: SatuanCode;
    desimal: number;
  }
): SectorNarrative {
  const s = [...seri].sort((a, b) => a.tahun - b.tahun);
  const metodologi = ambilInfoMetodologi(opts.kodeSektor, opts.kodeSub ?? '');
  const anomali = detectSeriesAnomalies(s, total, opts.namaEntitas);
  const cagrAdhkPct = computeCagr(s.map((r) => ({ tahun: r.tahun, value: r.adhk })));

  const rNow = s.find((r) => r.tahun === opts.tahunFokus);
  if (!rNow) return { perhitungan: [], fenomena: [], anomali, metodologi, cagrAdhkPct };

  const rPrev = s.find((r) => r.tahun === opts.tahunFokus - 1);
  const tNow = total.find((t) => t.tahun === opts.tahunFokus);
  const tPrev = total.find((t) => t.tahun === opts.tahunFokus - 1);

  const f = (v: number | null | undefined) =>
    formatNilaiSkala(v, opts.satuanIn, opts.satuanOut, opts.desimal);

  const perhitungan: string[] = [];
  if (tNow) {
    perhitungan.push(
      `Pangsa ADHB (${opts.tahunFokus}): (${f(rNow.adhb)} / ${f(tNow.total_adhb)}) × 100 = ${formatAngkaId(rNow.pangsa_adhb_pct, 2)}%`
    );
  }
  perhitungan.push(
    `Indeks Harga Implisit (IHI): (${f(rNow.adhb)} / ${f(rNow.adhk)}) × 100 = ${formatAngkaId(rNow.ihi, 2)}`
  );
  if (rPrev) {
    perhitungan.push(
      `Pertumbuhan Riil YoY ADHK: ((${f(rNow.adhk)} − ${f(rPrev.adhk)}) / ${f(rPrev.adhk)}) × 100 = ${formatAngkaId(rNow.yoy_adhk_pct, 2, true)}%`
    );
    if (tPrev) {
      perhitungan.push(
        `Sumber Pertumbuhan (SoG): ((${f(rNow.adhk)} − ${f(rPrev.adhk)}) / ${f(tPrev.total_adhk)}) × 100 = ${formatAngkaId(rNow.sumber_pertumbuhan_pp, 2, true)} pp`
      );
    }
  }

  const fenomena: string[] = [];
  fenomena.push(
    `Pada ${opts.tahunFokus}, ${opts.namaEntitas} mencatat ADHB sebesar ${f(rNow.adhb)} dengan pangsa ${formatAngkaId(rNow.pangsa_adhb_pct, 2)}% terhadap total PDRB.`
  );
  if (rNow.yoy_adhk_pct !== null) {
    const arah = rNow.yoy_adhk_pct > 0 ? 'tumbuh' : rNow.yoy_adhk_pct < 0 ? 'terkontraksi' : 'stagnan';
    fenomena.push(
      `Secara riil (ADHK), ${opts.namaEntitas} ${arah} sebesar ${formatAngkaId(rNow.yoy_adhk_pct, 2, true)}% dengan inflasi implisit ${formatAngkaId(rNow.laju_ihi_pct, 2, true)}%.`
    );
    const pv = decomposePriceVolume(rNow.yoy_adhb_pct, rNow.yoy_adhk_pct, rNow.laju_ihi_pct);
    if (pv.driver === 'harga') {
      fenomena.push('Kenaikan nilai nominal lebih banyak didorong oleh kenaikan harga implisit dibanding volume riil.');
    } else if (pv.driver === 'volume') {
      fenomena.push('Ekspansi nominal didorong terutama oleh pertambahan volume produksi riil (ADHK).');
    }
  }
  if (cagrAdhkPct !== null) {
    fenomena.push(
      `Laju pertumbuhan majemuk tahunan (CAGR ADHK) periode ${s[0]!.tahun}–${s[s.length - 1]!.tahun} tercatat sebesar ${formatAngkaId(cagrAdhkPct, 2, true)}% per tahun.`
    );
  }

  return { perhitungan, fenomena, anomali, metodologi, cagrAdhkPct };
}

export interface MacroNarrative {
  ringkasan: string;
  faktor: string[];
  dampak: string[];
  solusi: string[];
  solusiDisclaimer: string;
}

export function buatNarasiMakro(
  total: TotalMetric[],
  sektor: SektorMetric[],
  makro: MakroMetric[],
  opts: {
    tahunFokus: number;
    wilayah: string;
    satuanIn: SatuanCode;
    satuanOut: SatuanCode;
    desimal: number;
  }
): MacroNarrative {
  const tNow = total.find((t) => t.tahun === opts.tahunFokus);
  const disclaimer = 'Saran umum berbasis aturan, bukan rekomendasi kebijakan resmi.';
  if (!tNow) {
    return { ringkasan: '', faktor: [], dampak: [], solusi: [], solusiDisclaimer: disclaimer };
  }

  const sekNow = sektor.filter((s) => s.tahun === opts.tahunFokus);
  const makNow = makro.filter((m) => m.tahun === opts.tahunFokus);
  const f = (v: number | null | undefined) =>
    formatNilaiSkala(v, opts.satuanIn, opts.satuanOut, opts.desimal);

  const ringkasan =
    tNow.yoy_adhk_pct !== null
      ? `Pada ${opts.tahunFokus}, PDRB ${opts.wilayah} mencapai ${f(tNow.total_adhb)} (ADHB) dan ${f(tNow.total_adhk)} (ADHK), dengan pertumbuhan riil ${formatAngkaId(tNow.yoy_adhk_pct, 2, true)}% dan inflasi implisit ${formatAngkaId(tNow.laju_ihi_pct, 2, true)}%.`
      : `Pada ${opts.tahunFokus}, PDRB ${opts.wilayah} tercatat sebesar ${f(tNow.total_adhb)} (ADHB) dan ${f(tNow.total_adhk)} (ADHK).`;

  const faktor: string[] = [];
  const dampak: string[] = [];
  const solusi: string[] = [];

  const byPangsa = [...sekNow].sort((a, b) => (b.pangsa_adhb_pct ?? 0) - (a.pangsa_adhb_pct ?? 0));
  const top1 = byPangsa[0];
  if (top1) {
    const top3 = byPangsa.slice(0, 3);
    const sumTop3 = top3.reduce((acc, s) => acc + (s.pangsa_adhb_pct ?? 0), 0);
    faktor.push(
      `Tiga sektor dengan pangsa terbesar adalah ${top3.map((s) => `${s.kode_sektor} (${formatAngkaId(s.pangsa_adhb_pct, 2)}%)`).join(', ')} dengan total ${formatAngkaId(sumTop3, 2)}%.`
    );
  }

  const topMak = [...makNow].sort((a, b) => b.pangsa_adhb_pct - a.pangsa_adhb_pct)[0];
  if (topMak) {
    faktor.push(
      `Kelompok ekonomi dominan adalah ${topMak.kelompok_makro} dengan pangsa ${formatAngkaId(topMak.pangsa_adhb_pct, 2)}%.`
    );
  }

  const topSog = [...sekNow]
    .filter((s) => s.sumber_pertumbuhan_pp !== null)
    .sort((a, b) => (b.sumber_pertumbuhan_pp ?? -Infinity) - (a.sumber_pertumbuhan_pp ?? -Infinity))[0];
  if (topSog) {
    faktor.push(
      `Sumber pertumbuhan terbesar berasal dari Sektor ${topSog.kode_sektor} (${topSog.nama_sektor}) sebesar ${formatAngkaId(topSog.sumber_pertumbuhan_pp, 2, true)} pp.`
    );
  }

  const kontraksi = sekNow.filter((s) => s.yoy_adhk_pct !== null && s.yoy_adhk_pct < 0);
  if (kontraksi.length > 0) {
    faktor.push(
      `Terdapat ${kontraksi.length} sektor yang terkontraksi: ${kontraksi.slice(0, 3).map((s) => `${s.kode_sektor} (${formatAngkaId(s.yoy_adhk_pct, 2, true)}%)`).join(', ')}.`
    );
  }

  if (tNow.hhi !== null) {
    dampak.push(
      `Indeks konsentrasi HHI sebesar ${formatAngkaId(tNow.hhi, 4)} (${tNow.hhi_status ?? ''}) menunjukkan tingkat ketergantungan struktur sektoral wilayah.`
    );
  }
  if (tNow.yoy_adhk_pct !== null) {
    dampak.push(
      tNow.yoy_adhk_pct >= 0
        ? `Pertumbuhan riil positif (${formatAngkaId(tNow.yoy_adhk_pct, 2, true)}%) mendukung perluasan kapasitas produksi dan kesempatan kerja.`
        : `Kontraksi riil (${formatAngkaId(tNow.yoy_adhk_pct, 2, true)}%) berisiko menekan pendapatan pelaku usaha dan daya beli.`
    );
  }

  if (tNow.hhi !== null && tNow.hhi > 0.25 && top1) {
    solusi.push(
      `Dorong diversifikasi ke sektor pendukung di luar Sektor ${top1.kode_sektor} untuk mengurangi risiko konsentrasi.`
    );
  }
  if (kontraksi.length > 0) {
    solusi.push(
      `Evaluasi kendala produksi dan permintaan pada sektor terkontraksi (${kontraksi.map((s) => s.kode_sektor).join(', ')}).`
    );
  }
  solusi.push('Jaga efisiensi rantai pasok dan produktivitas riil agar pertumbuhan tidak hanya digerakkan oleh kenaikan harga.');

  return { ringkasan, faktor, dampak, solusi, solusiDisclaimer: disclaimer };
}

export function buatNarasiBrs(
  total: TotalMetric[],
  sektor: SektorMetric[],
  opts: {
    tahunFokus: number;
    wilayah: string;
    satuanIn: SatuanCode;
    satuanOut: SatuanCode;
    desimal: number;
    isSintetis?: boolean;
  }
): string[] {
  const tNow = total.find((t) => t.tahun === opts.tahunFokus);
  if (!tNow) return [];
  const sekNow = sektor.filter((s) => s.tahun === opts.tahunFokus);
  const f = (v: number | null | undefined) =>
    formatNilaiSkala(v, opts.satuanIn, opts.satuanOut, opts.desimal);

  const byPangsa = [...sekNow].sort((a, b) => (b.pangsa_adhb_pct ?? 0) - (a.pangsa_adhb_pct ?? 0));
  const byYoy = [...sekNow]
    .filter((s) => s.yoy_adhk_pct !== null)
    .sort((a, b) => (b.yoy_adhk_pct ?? -Infinity) - (a.yoy_adhk_pct ?? -Infinity));
  const bySog = [...sekNow]
    .filter((s) => s.sumber_pertumbuhan_pp !== null)
    .sort((a, b) => (b.sumber_pertumbuhan_pp ?? -Infinity) - (a.sumber_pertumbuhan_pp ?? -Infinity));

  const paras: string[] = [];
  paras.push(
    `Perekonomian ${opts.wilayah} pada tahun ${opts.tahunFokus} berdasarkan besaran Produk Domestik Regional Bruto (PDRB) atas dasar harga berlaku mencapai ${f(tNow.total_adhb)} dan atas dasar harga konstan ${tNow.tahun_dasar} mencapai ${f(tNow.total_adhk)}.`
  );
  if (tNow.yoy_adhk_pct !== null) {
    const topYoy = byYoy[0];
    const topSog = bySog[0];
    paras.push(
      `Ekonomi ${opts.wilayah} tahun ${opts.tahunFokus} ${tNow.yoy_adhk_pct >= 0 ? 'tumbuh' : 'terkontraksi'} sebesar ${formatAngkaId(tNow.yoy_adhk_pct, 2, true)} persen secara tahunan (YoY).` +
        (topYoy
          ? ` Dari sisi lapangan usaha, pertumbuhan tertinggi dicapai oleh kategori ${topYoy.kode_sektor} (${topYoy.nama_sektor}) sebesar ${formatAngkaId(topYoy.yoy_adhk_pct, 2, true)} persen.`
          : '') +
        (topSog
          ? ` Sementara itu, sumber pertumbuhan (SoG) terbesar berasal dari kategori ${topSog.kode_sektor} dengan andil ${formatAngkaId(topSog.sumber_pertumbuhan_pp, 2, true)} poin persentase.`
          : '')
    );
  }
  if (byPangsa.length > 0) {
    const top3 = byPangsa.slice(0, 3);
    paras.push(
      `Struktur perekonomian ${opts.wilayah} pada ${opts.tahunFokus} masih didominasi oleh ${top3.map((s) => `${s.nama_sektor} (${formatAngkaId(s.pangsa_adhb_pct, 2)} persen)`).join(', ')}. Tingkat konsentrasi struktur sektoral (HHI) tercatat sebesar ${formatAngkaId(tNow.hhi, 4)} (${tNow.hhi_status ?? '—'}).`
    );
  }
  if (opts.isSintetis) {
    paras.push('Catatan: Seluruh angka di atas berasal dari Data Sintetis untuk Demo dan bukan merupakan publikasi resmi BPS.');
  }
  return paras;
}

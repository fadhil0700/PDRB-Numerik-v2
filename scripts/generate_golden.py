"""
Generate golden parity fixtures and lossless catalog JSON directly from the
legacy Python engine in legacy/streamlit/.

Usage:
    .venv/Scripts/python.exe scripts/generate_golden.py
"""
from __future__ import annotations

import dataclasses
import json
import math
import pathlib
import sys
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEGACY = ROOT / "legacy" / "streamlit"
sys.path.insert(0, str(LEGACY))

import pandas as pd  # noqa: E402
from utils import adhb_adhk_engine, kbli_catalog, pdrb_engine  # noqa: E402


def _clean_json(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {str(k): _clean_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean_json(v) for v in obj]
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    if hasattr(obj, "item"):
        val = obj.item()
        if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
            return None
        return val
    return obj


def _df_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    if df is None or df.empty:
        return []
    return _clean_json(df.to_dict(orient="records"))


def _serialize_calc(res: dict[str, Any]) -> dict[str, Any]:
    return _clean_json(
        {
            "total": _df_records(res["total_df"]),
            "sektor": _df_records(res["sektor_df"]),
            "sub": _df_records(res["sub_df"]),
            "makro": _df_records(res["makro_df"]),
            "audit_math": res["audit_math"],
        }
    )


def main() -> None:
    golden_dir = ROOT / "src" / "tests" / "fixtures" / "golden"
    golden_dir.mkdir(parents=True, exist_ok=True)
    catalog_dir = ROOT / "src" / "core" / "catalog"
    catalog_dir.mkdir(parents=True, exist_ok=True)

    # 1. Export lossless KBLI catalog
    catalog_payload = {
        "kelompokUrutan": list(kbli_catalog.KELOMPOK_URUTAN),
        "sektorMaster": [dataclasses.asdict(s) for s in kbli_catalog.SEKTOR_MASTER],
        "subsektorMaster": [dataclasses.asdict(s) for s in kbli_catalog.SUBSEKTOR_MASTER],
    }
    (catalog_dir / "catalogData.json").write_text(
        json.dumps(catalog_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # 2. Golden fixture 1: clean simulation
    raw_clean = pdrb_engine.buat_data_simulasi_subsektor(sertakan_kotoran=False)
    map_clean = pdrb_engine.deteksi_mapping_kolom(list(raw_clean.columns))
    c_df, a_df = pdrb_engine.proses_data_mentah(raw_clean, map_clean, metode_hitung="direct")
    calc_clean = pdrb_engine.hitung_metrik_berjenjang(c_df)
    (golden_dir / "clean_sim.json").write_text(
        json.dumps(
            {
                "input_rows": _df_records(raw_clean),
                "clean_count": len(c_df),
                "audit_count": len(a_df),
                "calc": _serialize_calc(calc_clean),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # 3. Golden fixture 2: dirty simulation + dirty_sample.csv
    raw_dirty = pdrb_engine.buat_data_simulasi_subsektor(sertakan_kotoran=True)
    raw_dirty.to_csv(ROOT / "src" / "tests" / "fixtures" / "dirty_sample.csv", index=False)
    map_dirty = pdrb_engine.deteksi_mapping_kolom(list(raw_dirty.columns))
    cd_df, ad_df = pdrb_engine.proses_data_mentah(raw_dirty, map_dirty, metode_hitung="direct")
    calc_dirty = pdrb_engine.hitung_metrik_berjenjang(cd_df)
    (golden_dir / "dirty_sim.json").write_text(
        json.dumps(
            {
                "input_rows": _df_records(raw_dirty),
                "clean_count": len(cd_df),
                "audit_count": len(ad_df),
                "audit_rows": _df_records(ad_df),
                "calc": _serialize_calc(calc_dirty),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # 4. Golden fixture 3: raw without ADHB/ADHK (produksi_harga + revaluasi)
    raw_prod = pdrb_engine.buat_data_simulasi_tanpa_adhb_adhk()
    map_prod = pdrb_engine.deteksi_mapping_kolom(list(raw_prod.columns))
    cp_df, ap_df = pdrb_engine.proses_data_mentah(
        raw_prod,
        map_prod,
        metode_hitung="produksi_harga",
        metode_adhk_produksi="revaluasi",
    )
    calc_prod = pdrb_engine.hitung_metrik_berjenjang(cp_df)
    (golden_dir / "raw_derivation.json").write_text(
        json.dumps(
            {
                "input_rows": _df_records(raw_prod),
                "clean_count": len(cp_df),
                "audit_count": len(ap_df),
                "calc": _serialize_calc(calc_prod),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # 5. Golden fixture 4: wide BPS table + price index from inflation
    wide_df = pdrb_engine.buat_template_csv("wide_bps")
    unpivoted = pdrb_engine.unpivot_tabel_lebar(wide_df, nilai_kolom="adhb")
    map_w = pdrb_engine.deteksi_mapping_kolom(list(unpivoted.columns))
    idx_map = adhb_adhk_engine.bangun_indeks_dari_inflasi(
        [2021, 2022, 2023],
        {y: 3.0 for y in range(2010, 2024)},
        2010,
    )
    cw_df, aw_df = pdrb_engine.proses_data_mentah(
        unpivoted,
        map_w,
        metode_hitung="deflasi_dari_adhb",
        indeks_harga_map=idx_map,
        tahun_dasar=2010,
    )
    calc_wide = pdrb_engine.hitung_metrik_berjenjang(cw_df)
    (golden_dir / "wide_bps.json").write_text(
        json.dumps(
            {
                "wide_rows": _df_records(wide_df),
                "indeks_map": _clean_json(idx_map),
                "clean_count": len(cw_df),
                "audit_count": len(aw_df),
                "calc": _serialize_calc(calc_wide),
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print(
        f"Generated catalog ({len(catalog_payload['sektorMaster'])} sektor, "
        f"{len(catalog_payload['subsektorMaster'])} subsektor) and 4 golden fixtures."
    )


if __name__ == "__main__":
    main()

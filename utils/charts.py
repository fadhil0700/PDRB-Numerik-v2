"""
Komponen Visualisasi Bergaya Swiss Editorial Print & Tufte berbasis Apache ECharts 6.1 (st.echarts_chart).
- Palet tinta cetak editorial (Signal Vermilion, Carbon Ink / Parchment Cream, Archival Cobalt, Ochre, Forest).
- Rasio data-tinta tinggi: tanpa garis grid vertikal, sudut batang tegas 2px, sorotan selektif, tooltip kertas matte.
- Data dikirim melalui dataset.source (DataFrame -> Arrow) sesuai praktik terbaik Streamlit 1.68.
- Seluruh grafik dilengkapi parameter alt= yang informatif untuk aksesibilitas.
"""

from __future__ import annotations

from typing import Any

import pandas as pd
import streamlit as st

from utils.pdrb_engine import SATUAN_SINGKAT, faktor_konversi

_CLEAN_AXIS_CHROME: dict[str, Any] = {
    "axisLine": {"show": False},
    "axisTick": {"show": False},
}


def _chart_colors() -> dict[str, Any]:
    """Kembalikan palet tinta editorial (Light Archival Paper / Dark Carbon Obsidian) sesuai tema aktif."""
    is_light = False
    try:
        theme = getattr(st.context, "theme", None)
        is_light = getattr(theme, "type", None) == "light"
    except Exception:
        is_light = False

    if is_light:
        return {
            "axis_label": "#2D2A26",
            "axis_name": "#5A554C",
            "legend": "#141311",
            "data_label": "#141311",
            "split_line": "rgba(20, 19, 17, 0.13)",
            "tooltip_bg": "#FAF8F3",
            "tooltip_border": "#141311",
            "tooltip_text": "#141311",
            "tooltip_shadow": "rgba(20, 19, 17, 0.22)",
            "pointer_shadow": "rgba(20, 19, 17, 0.05)",
            "primary_bar": "#C83E1D",
            "secondary_line": "#141311",
            "secondary_area_top": "rgba(20, 19, 17, 0.10)",
            "secondary_area_bot": "rgba(20, 19, 17, 0.00)",
            "marker_ring": "#FAF8F3",
            "ihi_line": "#B45309",
            "muted_bar": "#6E685E",
            "cmp_a_bar": "#C83E1D",
            "cmp_b_bar": "#1E3A5F",
            "avg_line": "rgba(200, 62, 29, 0.65)",
            "q_unggulan": "#1F6B48",
            "q_potensial": "#1D4ED8",
            "q_mapan": "#B45309",
            "q_perhatian": "#C83E1D",
            "donut_palette": ["#C83E1D", "#1E3A5F", "#B47B1B", "#1F6B48", "#6B4C7A", "#5A554C", "#9C9589"],
        }

    return {
        "axis_label": "#D9D4C9",
        "axis_name": "#A6A095",
        "legend": "#F2EFE7",
        "data_label": "#F2EFE7",
        "split_line": "rgba(242, 239, 231, 0.13)",
        "tooltip_bg": "#1D1C19",
        "tooltip_border": "rgba(242, 239, 231, 0.45)",
        "tooltip_text": "#F2EFE7",
        "tooltip_shadow": "rgba(0, 0, 0, 0.50)",
        "pointer_shadow": "rgba(242, 239, 231, 0.06)",
        "primary_bar": "#E85A34",
        "secondary_line": "#F2EFE7",
        "secondary_area_top": "rgba(242, 239, 231, 0.12)",
        "secondary_area_bot": "rgba(242, 239, 231, 0.00)",
        "marker_ring": "#1D1C19",
        "ihi_line": "#E5B24C",
        "muted_bar": "#7D776D",
        "cmp_a_bar": "#E85A34",
        "cmp_b_bar": "#6E9EF5",
        "avg_line": "rgba(232, 90, 52, 0.72)",
        "q_unggulan": "#52B788",
        "q_potensial": "#6E9EF5",
        "q_mapan": "#E5B24C",
        "q_perhatian": "#E85A34",
        "donut_palette": ["#E85A34", "#6E9EF5", "#E5B24C", "#52B788", "#C084FC", "#A6A095", "#6E6960"],
    }


def _axis_label(c: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
    """Konfigurasi label sumbu dengan kontras tinggi & tipografi editorial."""
    return {
        "color": c["axis_label"],
        "fontFamily": "Inter Tight, sans-serif",
        "fontSize": 12,
        "fontWeight": 500,
        **kwargs,
    }


def _axis_name_style(c: dict[str, Any]) -> dict[str, Any]:
    """Konfigurasi gaya nama sumbu bergaya indeks monograf."""
    return {
        "color": c["axis_name"],
        "fontFamily": "IBM Plex Mono, monospace",
        "fontSize": 11,
        "fontWeight": 500,
    }


def _subtle_split_line(c: dict[str, Any]) -> dict[str, Any]:
    """Konfigurasi garis grid horizontal tipis bergaya tabel cetak."""
    return {
        "show": True,
        "lineStyle": {"type": "solid", "width": 1, "color": c["split_line"]},
    }


def _legend_top(c: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
    """Konfigurasi legenda kiri atas dengan penanda persegi tegas."""
    return {
        "left": 0,
        "top": 0,
        "itemGap": 18,
        "itemWidth": 11,
        "itemHeight": 11,
        "icon": "rect",
        "textStyle": {
            "color": c["legend"],
            "fontFamily": "Inter Tight, sans-serif",
            "fontSize": 12,
            "fontWeight": 500,
        },
        **kwargs,
    }


def _shadow_pointer(c: dict[str, Any]) -> dict[str, Any]:
    """Sorotan hover matte halus untuk grafik sumbu."""
    return {
        "type": "shadow",
        "shadowStyle": {"color": c["pointer_shadow"]},
    }


def _editorial_tooltip(c: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
    """Bangun konfigurasi tooltip kertas cetak matte dengan bayangan offset tegas."""
    return {
        "backgroundColor": c["tooltip_bg"],
        "borderColor": c["tooltip_border"],
        "borderWidth": 1,
        "textStyle": {
            "color": c["tooltip_text"],
            "fontFamily": "Inter Tight, sans-serif",
            "fontSize": 12,
        },
        "extraCssText": (
            f"border-radius: 2px; padding: 8px 11px; "
            f"box-shadow: 4px 4px 0 {c['tooltip_shadow']};"
        ),
        **kwargs,
    }


def render_tren_adhb_adhk(
    df: pd.DataFrame,
    *,
    satuan_input: str,
    satuan_tampilan: str,
    desimal: int,
    judul_entitas: str,
    key: str,
    adhb_col: str = "adhb",
    adhk_col: str = "adhk",
    height: int = 320,
) -> None:
    """Diagram tren ADHB (batang vermilion tegas) vs ADHK (garis tinta kontras) bergaya Tufte editorial."""
    if df.empty:
        st.caption("Belum ada data untuk ditampilkan pada grafik tren.")
        return

    s = df.sort_values("tahun").copy()
    faktor = faktor_konversi(satuan_input, satuan_tampilan)
    sat_short = SATUAN_SINGKAT.get(satuan_tampilan, satuan_tampilan)

    col_b = f"ADHB ({sat_short})"
    col_k = f"ADHK ({sat_short})"
    plot_df = pd.DataFrame(
        {
            "Tahun": s["tahun"].astype(str),
            col_b: (s[adhb_col].astype(float) * faktor).round(desimal),
            col_k: (s[adhk_col].astype(float) * faktor).round(desimal),
        }
    )

    c = _chart_colors()
    fmt_num = f"%,.{desimal}f"
    adhk_area = {
        "type": "linear",
        "x": 0,
        "y": 0,
        "x2": 0,
        "y2": 1,
        "colorStops": [
            {"offset": 0, "color": c["secondary_area_top"]},
            {"offset": 1, "color": c["secondary_area_bot"]},
        ],
    }

    spec = {
        "backgroundColor": "transparent",
        "animationDuration": 420,
        "animationEasing": "cubicOut",
        "tooltip": _editorial_tooltip(
            c,
            trigger="axis",
            axisPointer={"type": "line", "lineStyle": {"color": c["axis_name"], "type": "dashed", "width": 1}},
            valueFormatter=fmt_num,
        ),
        "legend": _legend_top(c),
        "grid": {"left": "3%", "right": "14%", "top": 52, "bottom": 24, "containLabel": True},
        "dataset": {"source": plot_df},
        "xAxis": {
            "type": "category",
            "axisLine": {"show": True, "lineStyle": {"color": c["axis_name"], "width": 1}},
            "axisTick": {"show": False},
            "axisLabel": _axis_label(c),
        },
        "yAxis": {
            "type": "value",
            "name": sat_short,
            "nameGap": 12,
            "nameTextStyle": _axis_name_style(c),
            **_CLEAN_AXIS_CHROME,
            "splitLine": _subtle_split_line(c),
            "axisLabel": _axis_label(c, formatter="compact"),
        },
        "series": [
            {
                "type": "bar",
                "name": col_b,
                "barMaxWidth": 34,
                "itemStyle": {"borderRadius": [2, 2, 0, 0], "color": c["primary_bar"]},
                "encode": {"x": "Tahun", "y": col_b},
                "label": {
                    "show": True,
                    "position": "top",
                    "distance": 6,
                    "color": c["data_label"],
                    "fontFamily": "IBM Plex Mono, monospace",
                    "fontSize": 10.5,
                    "fontWeight": 500,
                },
            },
            {
                "type": "line",
                "name": col_k,
                "smooth": 0.18,
                "symbol": "circle",
                "symbolSize": 7,
                "lineStyle": {"width": 2.4, "color": c["secondary_line"]},
                "itemStyle": {
                    "color": c["secondary_line"],
                    "borderColor": c["marker_ring"],
                    "borderWidth": 2,
                },
                "areaStyle": {"color": adhk_area},
                "encode": {"x": "Tahun", "y": col_k},
            },
        ],
    }

    st.echarts_chart(
        spec,
        height=height,
        key=key,
        alt=f"Perbandingan tren ADHB dan ADHK {judul_entitas} dalam satuan {satuan_tampilan}",
    )
    st.caption(
        "**Cara baca grafik:** **Batang ADHB** menunjukkan nilai ekonomi pada *harga tahun berjalan* (masih dipengaruhi inflasi/kenaikan harga), "
        "sedangkan **garis ADHK** menunjukkan nilai riil pada *harga tetap tahun dasar* (murni pertumbuhan volume produksi). "
        "Semakin lebar jarak antara batang ADHB dan garis ADHK, semakin besar pengaruh kenaikan harga (inflasi) pada periode tersebut."
    )


def render_yoy_dan_ihi(
    df: pd.DataFrame,
    *,
    judul_entitas: str,
    key: str,
    height: int = 320,
) -> None:
    """Diagram kombinasi pertumbuhan riil YoY ADHK (batang + garis rata-rata) vs inflasi implisit IHI (garis ochre)."""
    s = df.sort_values("tahun").dropna(subset=["yoy_adhk_pct"]).copy()
    if s.empty:
        st.caption("Dibutuhkan minimal 2 tahun berurutan untuk menampilkan grafik pertumbuhan YoY.")
        return

    col_yoy = "Pertumbuhan Riil YoY (%)"
    col_ihi = "Inflasi Implisit IHI (%)"

    has_ihi = "laju_ihi_pct" in s.columns and s["laju_ihi_pct"].notna().any()
    plot_dict: dict[str, Any] = {
        "Tahun": s["tahun"].astype(str),
        col_yoy: s["yoy_adhk_pct"].astype(float).round(2),
    }
    if has_ihi:
        plot_dict[col_ihi] = s["laju_ihi_pct"].astype(float).round(2)

    plot_df = pd.DataFrame(plot_dict)

    val_cols = [col_yoy, col_ihi] if has_ihi else [col_yoy]
    all_vals = pd.concat([plot_df[col].dropna() for col in val_cols], ignore_index=True)
    v_max = float(all_vals.max()) if not all_vals.empty else 5.0
    v_min = float(all_vals.min()) if not all_vals.empty else 0.0
    span = max(abs(v_max - min(0.0, v_min)), 1.0)
    y_max = round(max(v_max, 0.0) + max(span * 0.30, 1.4), 1)
    y_min = round(v_min - max(span * 0.24, 1.0), 1) if v_min < 0 else 0

    c = _chart_colors()
    avg_yoy = round(float(plot_df[col_yoy].mean()), 2)

    series: list[dict[str, Any]] = [
        {
            "type": "bar",
            "name": col_yoy,
            "barMaxWidth": 34,
            "itemStyle": {"borderRadius": [2, 2, 0, 0], "color": c["primary_bar"]},
            "encode": {"x": "Tahun", "y": col_yoy},
            "label": {
                "show": True,
                "position": "top",
                "distance": 6,
                "color": c["data_label"],
                "fontFamily": "IBM Plex Mono, monospace",
                "fontSize": 10.5,
                "fontWeight": 500,
                "textBorderWidth": 0,
                "formatter": f"{{@{col_yoy}}}%",
            },
            "markLine": {
                "silent": True,
                "symbol": ["none", "none"],
                "lineStyle": {"type": "dashed", "color": c["avg_line"], "width": 1.3},
                "label": {
                    "formatter": f"Avg\n{avg_yoy:.2f}%",
                    "color": c["axis_name"],
                    "fontFamily": "IBM Plex Mono, monospace",
                    "fontSize": 10,
                    "lineHeight": 13,
                    "position": "end",
                    "distance": 6,
                },
                "data": [{"yAxis": avg_yoy}],
            },
        }
    ]
    if has_ihi:
        series.append(
            {
                "type": "line",
                "name": col_ihi,
                "smooth": 0.18,
                "symbol": "diamond",
                "symbolSize": 8,
                "lineStyle": {"width": 2.4, "color": c["ihi_line"]},
                "itemStyle": {
                    "color": c["ihi_line"],
                    "borderColor": c["marker_ring"],
                    "borderWidth": 1.5,
                },
                "encode": {"x": "Tahun", "y": col_ihi},
                "label": {
                    "show": True,
                    "position": "bottom",
                    "distance": 6,
                    "color": c["ihi_line"],
                    "fontFamily": "IBM Plex Mono, monospace",
                    "fontSize": 10.5,
                    "fontWeight": 600,
                    "textBorderWidth": 0,
                    "formatter": f"{{@{col_ihi}}}%",
                },
            }
        )

    spec = {
        "backgroundColor": "transparent",
        "animationDuration": 420,
        "animationEasing": "cubicOut",
        "tooltip": _editorial_tooltip(
            c,
            trigger="axis",
            axisPointer={"type": "line", "lineStyle": {"color": c["axis_name"], "type": "dashed", "width": 1}},
            valueFormatter="%.2f%%",
        ),
        "legend": _legend_top(c),
        "grid": {"left": "3%", "right": "14%", "top": 52, "bottom": 24, "containLabel": True},
        "dataset": {"source": plot_df},
        "xAxis": {
            "type": "category",
            "axisLine": {"show": True, "lineStyle": {"color": c["axis_name"], "width": 1}},
            "axisTick": {"show": False},
            "axisLabel": _axis_label(c),
        },
        "yAxis": {
            "type": "value",
            "name": "%",
            "nameGap": 12,
            "nameTextStyle": _axis_name_style(c),
            "min": y_min,
            "max": y_max,
            **_CLEAN_AXIS_CHROME,
            "splitLine": _subtle_split_line(c),
            "axisLabel": _axis_label(c, formatter="{value}%"),
        },
        "series": series,
    }

    st.echarts_chart(
        spec,
        height=height,
        key=key,
        alt=f"Perbandingan laju pertumbuhan riil YoY ADHK dan inflasi implisit IHI untuk {judul_entitas}",
    )
    st.caption(
        "**Cara baca grafik:** **Batang Pertumbuhan Riil YoY (%)** mengukur kenaikan output ekonomi nyata dibanding tahun sebelumnya "
        "(positif = ekspansi, negatif = kontraksi, garis putus-putus = rata-rata periode). "
        "**Garis Inflasi Implisit IHI (%)** mengukur perubahan rata-rata harga produsen dari tahun ke tahun — jika inflasi implisit lebih tinggi "
        "dari pertumbuhan riil, artinya kenaikan nilai nominal lebih banyak didorong oleh naiknya harga daripada volume produksi."
    )


def render_bar_horizontal(
    df: pd.DataFrame,
    *,
    label_col: str,
    value_col: str,
    value_label: str,
    alt_text: str,
    key: str,
    desimal: int = 2,
    is_pct: bool = False,
    max_label_len: int = 34,
) -> None:
    """Diagram batang horizontal editorial (sorot #1 dengan Signal Vermilion, lainnya tinta batu matte)."""
    s = df.dropna(subset=[value_col]).copy()
    if s.empty:
        st.caption("Tidak ada nilai yang tersedia untuk grafik ini.")
        return

    s = s.sort_values(value_col, ascending=True).reset_index(drop=True)
    s["_lbl"] = s[label_col].astype(str).map(
        lambda x: x if len(x) <= max_label_len else x[: max_label_len - 1] + "…"
    )
    plot_df = pd.DataFrame(
        {
            "Kategori": s["_lbl"],
            value_label: s[value_col].astype(float).round(desimal),
        }
    )

    c = _chart_colors()
    fmt_tip = f"%.{desimal}f%%" if is_pct else f"%,.{desimal}f"
    n_items = len(plot_df)
    height = max(250, min(620, 68 + 34 * n_items))

    bar_data = []
    for idx, row in plot_df.iterrows():
        is_top = idx == n_items - 1
        bar_data.append(
            {
                "value": row[value_label],
                "itemStyle": {
                    "color": c["primary_bar"] if is_top else c["muted_bar"],
                    "borderRadius": [0, 2, 2, 0],
                },
            }
        )

    spec = {
        "backgroundColor": "transparent",
        "animationDuration": 420,
        "animationEasing": "cubicOut",
        "tooltip": _editorial_tooltip(
            c,
            trigger="axis",
            axisPointer=_shadow_pointer(c),
            valueFormatter=fmt_tip,
        ),
        "grid": {"left": "2%", "right": "14%", "top": 12, "bottom": 16, "containLabel": True},
        "xAxis": {
            "type": "value",
            **_CLEAN_AXIS_CHROME,
            "splitLine": {"show": False},
            "axisLabel": {"show": False},
        },
        "yAxis": {
            "type": "category",
            "data": plot_df["Kategori"].tolist(),
            "axisLine": {"show": True, "lineStyle": {"color": c["split_line"], "width": 1}},
            "axisTick": {"show": False},
            "axisLabel": _axis_label(c),
        },
        "series": [
            {
                "type": "bar",
                "name": value_label,
                "barMaxWidth": 24,
                "showBackground": True,
                "backgroundStyle": {
                    "color": c["pointer_shadow"],
                    "borderRadius": [0, 2, 2, 0],
                },
                "data": bar_data,
                "label": {
                    "show": True,
                    "position": "right",
                    "distance": 8,
                    "color": c["data_label"],
                    "fontFamily": "IBM Plex Mono, monospace",
                    "fontSize": 11.5,
                    "fontWeight": 500,
                    "textBorderWidth": 0,
                    "formatter": "{c}%" if is_pct else "{c}",
                },
            }
        ],
    }

    st.echarts_chart(spec, height=height, key=key, alt=alt_text)


def render_donut_pangsa(
    df: pd.DataFrame,
    *,
    label_col: str,
    value_col: str,
    alt_text: str,
    key: str,
    top_n: int = 6,
    height: int = 310,
) -> None:
    """Diagram donat cincin editorial dengan angka dominan serif di pusat dan label langsung."""
    s = df.dropna(subset=[value_col]).copy()
    s = s[s[value_col] > 0].sort_values(value_col, ascending=False)
    if s.empty:
        st.caption("Tidak ada pangsa positif untuk grafik donat.")
        return

    if len(s) > top_n:
        top_part = s.head(top_n)[[label_col, value_col]].copy()
        sisa_val = float(s.iloc[top_n:][value_col].sum())
        top_part = pd.concat(
            [top_part, pd.DataFrame([{label_col: f"Lainnya ({len(s) - top_n})", value_col: sisa_val}])],
            ignore_index=True,
        )
        s = top_part

    plot_df = pd.DataFrame(
        {
            "Komponen": s[label_col].astype(str).map(lambda x: x if len(x) <= 28 else x[:27] + "…"),
            "Pangsa (%)": s[value_col].astype(float).round(2),
        }
    )

    c = _chart_colors()
    top_name = str(plot_df.iloc[0]["Komponen"])
    top_name_short = top_name if len(top_name) <= 18 else top_name[:17] + "…"
    top_pct = float(plot_df.iloc[0]["Pangsa (%)"])

    spec = {
        "backgroundColor": "transparent",
        "color": c["donut_palette"],
        "animationDuration": 480,
        "animationEasing": "cubicOut",
        "title": {
            "text": f"{top_pct:.1f}%",
            "subtext": top_name_short,
            "left": "center",
            "top": "33%",
            "textStyle": {
                "color": c["data_label"],
                "fontFamily": "Newsreader, Georgia, serif",
                "fontSize": 24,
                "fontWeight": 500,
            },
            "subtextStyle": {
                "color": c["axis_name"],
                "fontFamily": "IBM Plex Mono, monospace",
                "fontSize": 10,
                "fontWeight": 500,
            },
            "itemGap": 3,
        },
        "tooltip": _editorial_tooltip(
            c,
            trigger="item",
            formatter="{b}: {c}% ({d}%)",
        ),
        "legend": {
            "show": True,
            "bottom": 0,
            "left": "center",
            "itemGap": 12,
            "itemWidth": 10,
            "itemHeight": 10,
            "icon": "rect",
            "textStyle": {
                "color": c["legend"],
                "fontFamily": "Inter Tight, sans-serif",
                "fontSize": 11.5,
                "fontWeight": 500,
            },
        },
        "dataset": {"source": plot_df},
        "series": [
            {
                "type": "pie",
                "radius": ["42%", "60%"],
                "center": ["50%", "42%"],
                "padAngle": 2,
                "avoidLabelOverlap": True,
                "itemStyle": {
                    "borderRadius": 2,
                    "borderWidth": 2,
                    "borderColor": c["marker_ring"],
                },
                "emphasis": {
                    "scale": True,
                    "scaleSize": 5,
                },
                "encode": {"itemName": "Komponen", "value": "Pangsa (%)"},
                "label": {
                    "formatter": "{d}%",
                    "overflow": "none",
                    "color": c["data_label"],
                    "fontFamily": "IBM Plex Mono, monospace",
                    "fontSize": 11,
                    "fontWeight": 600,
                    "textBorderWidth": 0,
                },
                "labelLine": {
                    "length": 6,
                    "length2": 6,
                    "smooth": False,
                    "lineStyle": {"color": c["axis_name"], "width": 1},
                },
            }
        ],
    }

    st.echarts_chart(spec, height=height, key=key, alt=alt_text)


def render_kuadran_sektor(
    sek_df: pd.DataFrame,
    *,
    tahun_fokus: int,
    judul_entitas: str,
    key: str,
    height: int = 430,
) -> dict[str, Any] | None:
    """Peta kuadran kinerja sektor (Pangsa ADHB % vs Pertumbuhan Riil YoY %) bergaya cetak matte."""
    s = sek_df.dropna(subset=["pangsa_adhb_pct", "yoy_adhk_pct"]).copy()
    if s.empty:
        st.caption(
            "Dibutuhkan minimal 2 tahun berurutan untuk menampilkan peta kuadran pertumbuhan vs pangsa sektor."
        )
        return None

    avg_pangsa = round(float(s["pangsa_adhb_pct"].mean()), 2)
    avg_yoy = round(float(s["yoy_adhk_pct"].mean()), 2)

    def _klasifikasi(row: pd.Series) -> str:
        hi_share = float(row["pangsa_adhb_pct"]) >= avg_pangsa
        hi_growth = float(row["yoy_adhk_pct"]) >= avg_yoy
        if hi_share and hi_growth:
            return "Unggulan"
        if (not hi_share) and hi_growth:
            return "Potensial"
        if hi_share and (not hi_growth):
            return "Mapan"
        return "Perlu Perhatian"

    s["Kuadran"] = s.apply(_klasifikasi, axis=1)

    plot_df = pd.DataFrame(
        {
            "Kode": s["kode_sektor"].astype(str),
            "Sektor": s["nama_sektor"].astype(str),
            "Pangsa ADHB (%)": s["pangsa_adhb_pct"].astype(float).round(2),
            "Pertumbuhan YoY (%)": s["yoy_adhk_pct"].astype(float).round(2),
            "Kuadran": s["Kuadran"],
        }
    ).reset_index(drop=True)

    c = _chart_colors()
    kuadran_meta = [
        ("Unggulan", c["q_unggulan"]),
        ("Potensial", c["q_potensial"]),
        ("Mapan", c["q_mapan"]),
        ("Perlu Perhatian", c["q_perhatian"]),
    ]

    datasets: list[dict[str, Any]] = [{"source": plot_df}]
    series: list[dict[str, Any]] = []
    kuadran_codes: dict[str, list[str]] = {}

    mark_line_spec: dict[str, Any] = {
        "silent": True,
        "symbol": ["none", "none"],
        "lineStyle": {"type": "dashed", "width": 1.2, "color": c["axis_name"], "opacity": 0.72},
        "label": {
            "color": c["axis_name"],
            "fontFamily": "IBM Plex Mono, monospace",
            "fontSize": 10.5,
            "fontWeight": 500,
            "textBorderWidth": 0,
        },
        "data": [
            {
                "xAxis": avg_pangsa,
                "label": {
                    "formatter": f"Avg pangsa {avg_pangsa:.2f}%",
                    "position": "end",
                    "distance": 6,
                },
            },
            {
                "yAxis": avg_yoy,
                "label": {
                    "formatter": f"Avg YoY\n{avg_yoy:.2f}%",
                    "position": "end",
                    "distance": 6,
                    "lineHeight": 13,
                },
            },
        ],
    }

    mark_line_attached = False
    for idx, (q_name, color_hex) in enumerate(kuadran_meta, start=1):
        codes = (
            plot_df.loc[plot_df["Kuadran"] == q_name]
            .sort_values("Pangsa ADHB (%)", ascending=False)["Kode"]
            .tolist()
        )
        kuadran_codes[q_name] = codes
        datasets.append(
            {
                "transform": {
                    "type": "filter",
                    "config": {"dimension": "Kuadran", "=": q_name},
                }
            }
        )
        s_item: dict[str, Any] = {
            "type": "scatter",
            "name": q_name,
            "datasetIndex": idx,
            "symbolSize": 13,
            "encode": {
                "x": "Pangsa ADHB (%)",
                "y": "Pertumbuhan YoY (%)",
            },
            "itemStyle": {
                "color": color_hex,
                "borderColor": c["marker_ring"],
                "borderWidth": 2,
            },
            "emphasis": {
                "scale": 1.35,
            },
            "label": {
                "show": True,
                "position": "right",
                "distance": 5,
                "formatter": "{@Kode}",
                "color": c["data_label"],
                "fontFamily": "IBM Plex Mono, monospace",
                "fontSize": 10,
                "fontWeight": 600,
                "textBorderWidth": 0,
            },
            "labelLayout": {
                "hideOverlap": False,
                "moveOverlap": "shiftY",
            },
        }
        if not mark_line_attached and codes:
            s_item["markLine"] = mark_line_spec
            mark_line_attached = True
        series.append(s_item)

    if not mark_line_attached and series:
        series[0]["markLine"] = mark_line_spec

    x_vals = plot_df["Pangsa ADHB (%)"].astype(float)
    use_log_x = bool((x_vals > 0).all() and float(x_vals.max()) >= 20.0 and float(x_vals.min()) < 2.0)
    x_min_log = 0.03 if float(x_vals.min()) < 0.1 else 0.1
    x_max = round(max(float(x_vals.max()), avg_pangsa) * 1.15 + 1.0, 1)

    y_max_raw = float(plot_df["Pertumbuhan YoY (%)"].max())
    y_min_raw = float(plot_df["Pertumbuhan YoY (%)"].min())
    y_span = max(y_max_raw - y_min_raw, 2.0)
    y_max = round(y_max_raw + max(y_span * 0.24, 1.2), 1)
    y_min = round(y_min_raw - max(y_span * 0.20, 1.0), 1)

    x_axis_spec: dict[str, Any] = {
        "type": "log" if use_log_x else "value",
        "name": "Pangsa ADHB (% · skala log)" if use_log_x else "Pangsa ADHB (%)",
        "nameLocation": "middle",
        "nameGap": 28,
        "nameTextStyle": _axis_name_style(c),
        "min": x_min_log if use_log_x else 0,
        "max": 100 if use_log_x else x_max,
        "axisLine": {"show": True, "lineStyle": {"color": c["axis_name"], "width": 1}},
        "axisTick": {"show": False},
        "splitLine": {"show": False},
        "axisLabel": _axis_label(c, formatter="{value}%"),
    }

    spec = {
        "backgroundColor": "transparent",
        "animationDuration": 450,
        "animationEasing": "cubicOut",
        "tooltip": _editorial_tooltip(
            c,
            trigger="item",
            formatter=(
                "<b>{@Kode} · {@Sektor}</b><br/>"
                "Kuadran: {@Kuadran}<br/>"
                "Pangsa ADHB: {@Pangsa ADHB (%)}%<br/>"
                "Pertumbuhan YoY: {@Pertumbuhan YoY (%)}%"
            ),
        ),
        "legend": _legend_top(c, icon="circle"),
        "grid": {"left": "4%", "right": "13%", "top": 56, "bottom": 42, "containLabel": True},
        "dataZoom": [
            {"type": "inside", "xAxisIndex": 0},
            {"type": "inside", "yAxisIndex": 0},
        ],
        "dataset": datasets,
        "xAxis": x_axis_spec,
        "yAxis": {
            "type": "value",
            "name": "YoY ADHK (%)",
            "nameGap": 12,
            "nameTextStyle": _axis_name_style(c),
            "min": y_min,
            "max": y_max,
            **_CLEAN_AXIS_CHROME,
            "splitLine": _subtle_split_line(c),
            "axisLabel": _axis_label(c, formatter="{value}%"),
        },
        "series": series,
    }

    st.echarts_chart(
        spec,
        height=height,
        key=key,
        alt=(
            f"Peta kuadran kinerja sektor {judul_entitas} tahun {tahun_fokus} "
            f"memetakan pangsa ADHB terhadap pertumbuhan riil YoY"
        ),
    )

    return {
        "avg_pangsa": avg_pangsa,
        "avg_yoy": avg_yoy,
        "kuadran": kuadran_codes,
    }


def render_komparasi_riwayat(
    total_a: pd.DataFrame,
    total_b: pd.DataFrame,
    *,
    label_a: str,
    label_b: str,
    satuan_input_a: str,
    satuan_input_b: str,
    satuan_tampilan: str,
    desimal: int,
    key: str,
    height: int = 300,
) -> None:
    """Diagram perbandingan Total ADHB dua snapshot riwayat berdasarkan tahun."""
    fa = faktor_konversi(satuan_input_a, satuan_tampilan)
    fb = faktor_konversi(satuan_input_b, satuan_tampilan)
    sat_short = SATUAN_SINGKAT.get(satuan_tampilan, satuan_tampilan)

    a_df = total_a[["tahun", "total_adhb"]].copy()
    a_df[label_a] = (a_df["total_adhb"].astype(float) * fa).round(desimal)
    b_df = total_b[["tahun", "total_adhb"]].copy()
    b_df[label_b] = (b_df["total_adhb"].astype(float) * fb).round(desimal)

    merged = a_df[["tahun", label_a]].merge(b_df[["tahun", label_b]], on="tahun", how="outer").sort_values("tahun")
    merged["Tahun"] = merged["tahun"].astype(str)
    plot_df = merged[["Tahun", label_a, label_b]].reset_index(drop=True)

    c = _chart_colors()

    spec = {
        "backgroundColor": "transparent",
        "tooltip": _editorial_tooltip(
            c,
            trigger="axis",
            axisPointer=_shadow_pointer(c),
            valueFormatter=f"%,.{desimal}f",
        ),
        "legend": _legend_top(c),
        "grid": {"left": "3%", "right": "3%", "top": 48, "bottom": 24, "containLabel": True},
        "dataset": {"source": plot_df},
        "xAxis": {
            "type": "category",
            "axisLine": {"show": True, "lineStyle": {"color": c["axis_name"], "width": 1}},
            "axisTick": {"show": False},
            "axisLabel": _axis_label(c),
        },
        "yAxis": {
            "type": "value",
            "name": sat_short,
            "nameGap": 12,
            "nameTextStyle": _axis_name_style(c),
            **_CLEAN_AXIS_CHROME,
            "splitLine": _subtle_split_line(c),
            "axisLabel": _axis_label(c, formatter="compact"),
        },
        "series": [
            {
                "type": "bar",
                "name": label_a,
                "barMaxWidth": 34,
                "barGap": "18%",
                "itemStyle": {"borderRadius": [2, 2, 0, 0], "color": c["cmp_a_bar"]},
                "encode": {"x": "Tahun", "y": label_a},
            },
            {
                "type": "bar",
                "name": label_b,
                "barMaxWidth": 34,
                "barGap": "18%",
                "itemStyle": {"borderRadius": [2, 2, 0, 0], "color": c["cmp_b_bar"]},
                "encode": {"x": "Tahun", "y": label_b},
            },
        ],
    }

    st.echarts_chart(
        spec,
        height=height,
        key=key,
        alt=f"Perbandingan Total ADHB antara {label_a} dan {label_b} dalam {satuan_tampilan}",
    )


def render_komparasi_sektor_grouped(
    sek_a: pd.DataFrame,
    sek_b: pd.DataFrame,
    *,
    label_a: str,
    label_b: str,
    satuan_input_a: str,
    satuan_input_b: str,
    satuan_tampilan: str,
    desimal: int,
    metrik: str = "adhb",
    key: str = "cmp_sek_grouped",
) -> None:
    """Diagram batang berdampingan (Dataset A Signal Vermilion vs Dataset B Archival Cobalt) per sektor."""
    fa = faktor_konversi(satuan_input_a, satuan_tampilan)
    fb = faktor_konversi(satuan_input_b, satuan_tampilan)
    sat_short = SATUAN_SINGKAT.get(satuan_tampilan, satuan_tampilan)

    a_sub = sek_a[["kode_sektor", "nama_sektor", "adhb", "pangsa_adhb_pct", "yoy_adhk_pct"]].copy()
    b_sub = sek_b[["kode_sektor", "nama_sektor", "adhb", "pangsa_adhb_pct", "yoy_adhk_pct"]].copy()

    merged = a_sub.merge(b_sub, on="kode_sektor", how="outer", suffixes=("_a", "_b"))
    merged["nama"] = merged["nama_sektor_a"].fillna(merged["nama_sektor_b"]).fillna(merged["kode_sektor"])
    merged["Sektor"] = merged["kode_sektor"].astype(str) + " · " + merged["nama"].astype(str).str.slice(0, 22)

    is_pct = metrik in ("pangsa_adhb_pct", "yoy_adhk_pct")
    if metrik == "adhb":
        merged[label_a] = (merged["adhb_a"].astype(float) * fa).round(desimal)
        merged[label_b] = (merged["adhb_b"].astype(float) * fb).round(desimal)
        unit_lbl = sat_short
        fmt_tip = f"%,.{desimal}f"
    elif metrik == "pangsa_adhb_pct":
        merged[label_a] = merged["pangsa_adhb_pct_a"].astype(float).round(2)
        merged[label_b] = merged["pangsa_adhb_pct_b"].astype(float).round(2)
        unit_lbl = "%"
        fmt_tip = "%.2f%%"
    else:
        merged[label_a] = merged["yoy_adhk_pct_a"].astype(float).round(2)
        merged[label_b] = merged["yoy_adhk_pct_b"].astype(float).round(2)
        unit_lbl = "%"
        fmt_tip = "%.2f%%"

    merged["_sort"] = merged[[label_a, label_b]].max(axis=1).fillna(-999)
    merged = merged.sort_values("_sort", ascending=False).head(12).iloc[::-1]
    plot_df = merged[["Sektor", label_a, label_b]].reset_index(drop=True)

    if plot_df.empty:
        st.caption("Tidak ada sektor yang dapat dibandingkan.")
        return

    c = _chart_colors()

    spec = {
        "backgroundColor": "transparent",
        "animationDuration": 420,
        "animationEasing": "cubicOut",
        "tooltip": _editorial_tooltip(
            c,
            trigger="axis",
            axisPointer=_shadow_pointer(c),
            valueFormatter=fmt_tip,
        ),
        "legend": _legend_top(c),
        "grid": {"left": "2%", "right": "10%", "top": 46, "bottom": 16, "containLabel": True},
        "dataset": {"source": plot_df},
        "xAxis": {
            "type": "value",
            "name": unit_lbl,
            "nameGap": 8,
            "nameTextStyle": _axis_name_style(c),
            **_CLEAN_AXIS_CHROME,
            "splitLine": {"show": False},
            "axisLabel": _axis_label(c, formatter="{value}%" if is_pct else "compact"),
        },
        "yAxis": {
            "type": "category",
            "axisLine": {"show": True, "lineStyle": {"color": c["split_line"], "width": 1}},
            "axisTick": {"show": False},
            "axisLabel": _axis_label(c),
        },
        "series": [
            {
                "type": "bar",
                "name": label_a,
                "barMaxWidth": 13,
                "barGap": "18%",
                "itemStyle": {"borderRadius": [0, 2, 2, 0], "color": c["cmp_a_bar"]},
                "encode": {"x": label_a, "y": "Sektor"},
            },
            {
                "type": "bar",
                "name": label_b,
                "barMaxWidth": 13,
                "barGap": "18%",
                "itemStyle": {"borderRadius": [0, 2, 2, 0], "color": c["cmp_b_bar"]},
                "encode": {"x": label_b, "y": "Sektor"},
            },
        ],
    }

    st.echarts_chart(
        spec,
        height=max(380, 60 + 36 * len(plot_df)),
        key=key,
        alt=f"Perbandingan sektor antara {label_a} dan {label_b}",
    )

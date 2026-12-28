"""
Lapisan Tema Swiss Archival Editorial Monograph (adaptif real-time Light & Dark) untuk Streamlit 1.68.

Terinspirasi dari referensi MotionSites (Shelf Hero & Orvante Agency) serta disiplin Awwwards + AntiSlop:
- Permukaan matte archival paper (Light: #EFECE4 / #FAF8F3) & warm carbon obsidian (Dark: #141311 / #1D1C19).
- Tipografi kontras tinggi: Newsreader (display serif & angka KPI), Inter Tight (UI grotesk), IBM Plex Mono (label/kode).
- Satu aksen editorial terukur: Signal Vermilion (#C83E1D light / #D44822–#E85A34 dark).
- Tanpa glassmorphism/blur berlebihan, tanpa aurora orb, tanpa dot grid, tanpa animasi loop tak berujung.
- Mikro-interaksi mekanis: sliding-fill wipe pada tombol utama, hard-offset press shadow, masked heading reveal.
"""

from __future__ import annotations

import streamlit as st


def _is_light_theme() -> bool:
    """Deteksi tema aktif Streamlit secara aman untuk portal BaseWeb (Popover/Menu)."""
    try:
        theme = getattr(st.context, "theme", None)
        return getattr(theme, "type", None) == "light"
    except Exception:
        return False


def inject_editorial_theme() -> None:
    """Suntikkan sistem CSS Swiss Editorial Monograph yang adaptif Light/Dark ke halaman Streamlit."""
    is_light = _is_light_theme()

    # Token eksplisit untuk portal BaseWeb ([data-baseweb="popover"], [data-testid="stPopoverBody"])
    # karena portal dirender langsung di bawah <body> di luar scope CSS variable [data-testid="stApp"].
    pop_bg = "#FAF8F3" if is_light else "#1D1C19"
    pop_ctrl_bg = "#EFECE4" if is_light else "#141311"
    pop_ctrl_hover = "#E6E1D6" if is_light else "#272521"
    pop_ink = "#141311" if is_light else "#F2EFE7"
    pop_muted = "#5A554C" if is_light else "#A6A095"
    pop_border = "rgba(20, 19, 17, 0.42)" if is_light else "rgba(242, 239, 231, 0.28)"
    pop_border_soft = "rgba(20, 19, 17, 0.24)" if is_light else "rgba(242, 239, 231, 0.18)"
    pop_shadow = "rgba(20, 19, 17, 0.24)" if is_light else "rgba(0, 0, 0, 0.58)"
    pop_accent = "#C83E1D" if is_light else "#D44822"

    css = f"""
<style>
/* ==========================================================================
   0. DESIGN TOKENS (4px/8px architectural scale, dual Light/Dark adaptive)
   ========================================================================== */
:root,
[data-testid="stApp"],
[data-testid="stAppViewContainer"],
[data-testid="stSidebar"],
[data-testid="stHeader"] {{
    --ed-canvas: light-dark(#EFECE4, #141311);
    --ed-paper: light-dark(#FAF8F3, #1D1C19);
    --ed-paper-hover: light-dark(#FFFFFF, #24221E);
    --ed-rail: light-dark(#E6E1D6, #181714);
    --ed-header: light-dark(#EFECE4, #141311);

    --ed-ink: light-dark(#141311, #F2EFE7);
    --ed-ink-soft: light-dark(#322F2A, #D4CFC4);
    --ed-muted: light-dark(#5A554C, #A6A095);

    --ed-accent: light-dark(#C83E1D, #E85A34);
    --ed-accent-fill: light-dark(#C83E1D, #D44822);
    --ed-accent-soft: light-dark(rgba(200, 62, 29, 0.10), rgba(232, 90, 52, 0.15));

    --ed-rule-faint: light-dark(rgba(20, 19, 17, 0.12), rgba(242, 239, 231, 0.11));
    --ed-rule: light-dark(rgba(20, 19, 17, 0.22), rgba(242, 239, 231, 0.18));
    --ed-rule-strong: light-dark(rgba(20, 19, 17, 0.78), rgba(242, 239, 231, 0.44));

    --ed-shadow-hard: light-dark(#141311, #060605);

    /* Primary button rest surface: high contrast with light text in BOTH Light & Dark */
    --ed-btn-prim-bg: light-dark(#141311, #272521);
    --ed-btn-prim-ink: light-dark(#FAF8F3, #F2EFE7);
    --ed-btn-prim-border: light-dark(#141311, #E85A34);

    /* Active segmented/tab block */
    --ed-inverse-bg: light-dark(#141311, #F2EFE7);
    --ed-inverse-ink: light-dark(#FAF8F3, #141311);

    --ed-control-bg: light-dark(#FAF8F3, #1D1C19);
    --ed-control-hover: light-dark(#F2EDE3, #272521);
    --ed-code-bg: light-dark(#E6E1D6, #262420);
    --ed-table-head: light-dark(#E5E0D4, #24221E);

    --ed-grain-opacity: light-dark(0.32, 0.14);
    --ed-grain-blend: light-dark(multiply, soft-light);

    --ed-font-serif: 'Newsreader', Georgia, 'Times New Roman', serif;
    --ed-font-sans: 'Inter Tight', system-ui, -apple-system, sans-serif;
    --ed-font-mono: 'IBM Plex Mono', ui-monospace, monospace;

    --ed-radius: 3px;
    --ease-expo: cubic-bezier(0.16, 1, 0.3, 1);
    --ease-quint: cubic-bezier(0.22, 1, 0.36, 1);
}}

/* ==========================================================================
   1. MOTION CHOREOGRAPHY (Masked Editorial Reveal + Staggered Deck Entrance)
   ========================================================================== */
@keyframes edMaskRise {{
    from {{
        opacity: 0;
        transform: translateY(14px);
        clip-path: inset(0 0 100% 0);
    }}
    to {{
        opacity: 1;
        transform: translateY(0);
        clip-path: inset(0 0 0 0);
    }}
}}

@keyframes edDeckIn {{
    from {{
        opacity: 0;
        transform: translateY(12px);
    }}
    to {{
        opacity: 1;
        transform: translateY(0);
    }}
}}

/* ==========================================================================
   2. CANVAS & SUBTLE ARCHIVAL PRINT PAPER GRAIN (Zero Orbs, Zero Grids)
   ========================================================================== */
html,
body,
[data-testid="stApp"],
[data-testid="stAppViewContainer"] {{
    background-color: var(--ed-canvas) !important;
    background-image: none !important;
    color: var(--ed-ink) !important;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
}}

::selection {{
    background: var(--ed-accent-fill);
    color: #ffffff;
}}

/* Tactile printed-paper grain overlay (MotionSites Technique #8) */
[data-testid="stApp"]::after {{
    content: "";
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 90;
    opacity: var(--ed-grain-opacity);
    mix-blend-mode: var(--ed-grain-blend);
    background-size: 220px 220px;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0.44 0 0 0 0 0.41 0 0 0 0 0.36 0 0 0 0.24 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}}

/* ==========================================================================
   3. ARCHITECTURAL HEADER & EDITORIAL PAGE CONTAINER
   ========================================================================== */
[data-testid="stHeader"] {{
    background: var(--ed-header) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border-bottom: 1px solid var(--ed-rule) !important;
}}

[data-testid="stMainBlockContainer"] {{
    max-width: 1280px !important;
    padding-top: 4.5rem !important;
    padding-left: clamp(1.25rem, 3vw, 2.75rem) !important;
    padding-right: clamp(1.25rem, 3vw, 2.75rem) !important;
    padding-bottom: 4rem !important;
}}

/* ==========================================================================
   4. EDITORIAL TYPOGRAPHY (Newsreader Serif + Inter Tight + IBM Plex Mono)
   ========================================================================== */
[data-testid="stMainBlockContainer"] h1 {{
    font-family: var(--ed-font-serif) !important;
    font-size: clamp(2.05rem, 3.1vw, 2.75rem) !important;
    font-weight: 500 !important;
    letter-spacing: -0.025em !important;
    line-height: 1.08 !important;
    color: var(--ed-ink) !important;
    margin-top: 0 !important;
    margin-bottom: 0.35rem !important;
    padding-bottom: 0.65rem !important;
    border-bottom: 1.5px solid var(--ed-rule-strong) !important;
    animation: edMaskRise 640ms var(--ease-expo) both;
}}

[data-testid="stMainBlockContainer"] h2 {{
    font-family: var(--ed-font-serif) !important;
    font-size: clamp(1.38rem, 1.9vw, 1.65rem) !important;
    font-weight: 500 !important;
    letter-spacing: -0.018em !important;
    line-height: 1.2 !important;
    color: var(--ed-ink) !important;
    padding-bottom: 0.25rem;
}}

[data-testid="stMainBlockContainer"] h3,
[data-testid="stMainBlockContainer"] h5 {{
    font-family: var(--ed-font-serif) !important;
    font-weight: 600 !important;
    letter-spacing: -0.012em !important;
    line-height: 1.28 !important;
    color: var(--ed-ink) !important;
}}

[data-testid="stMainBlockContainer"] [data-testid="stMarkdownContainer"] p,
[data-testid="stMainBlockContainer"] [data-testid="stMarkdownContainer"] li {{
    font-family: var(--ed-font-sans);
    font-size: 0.93rem;
    line-height: 1.62;
    color: var(--ed-ink-soft);
}}

[data-testid="stMainBlockContainer"] [data-testid="stMarkdownContainer"] strong {{
    color: var(--ed-ink);
    font-weight: 600;
}}

[data-testid="stMainBlockContainer"] [data-testid="stMarkdownContainer"] blockquote {{
    border-left: 3px solid var(--ed-accent) !important;
    background: var(--ed-accent-soft) !important;
    padding: 0.75rem 1rem !important;
    border-radius: 0 var(--ed-radius) var(--ed-radius) 0 !important;
    margin: 0.65rem 0 !important;
}}

[data-testid="stCaptionContainer"],
[data-testid="stCaptionContainer"] p {{
    font-family: var(--ed-font-sans) !important;
    font-size: 0.82rem !important;
    line-height: 1.52 !important;
    color: var(--ed-muted) !important;
}}

/* KPI Metric Labels (Mono Index) & Values (Editorial Display Serif — termasuk inner <p> Streamlit 1.68) */
[data-testid="stMetricLabel"],
[data-testid="stMetricLabel"] [data-testid="stMarkdownContainer"] p,
[data-testid="stMetricLabel"] p {{
    font-family: var(--ed-font-mono) !important;
    font-size: 0.66rem !important;
    font-weight: 500 !important;
    text-transform: uppercase !important;
    letter-spacing: 0.055em !important;
    line-height: 1.35 !important;
    color: var(--ed-muted) !important;
}}

[data-testid="stMetricValue"],
[data-testid="stMetricValue"] * {{
    font-family: 'Newsreader', Georgia, 'Times New Roman', serif !important;
    font-size: clamp(1.52rem, 2.05vw, 1.92rem) !important;
    font-weight: 500 !important;
    font-variant-numeric: tabular-nums !important;
    letter-spacing: -0.025em !important;
    line-height: 1.15 !important;
    color: var(--ed-ink) !important;
    margin: 0 !important;
}}

[data-testid="stMetricDelta"],
[data-testid="stMetricDelta"] > div {{
    font-family: var(--ed-font-mono) !important;
    font-size: 0.74rem !important;
    font-variant-numeric: tabular-nums !important;
    font-weight: 500 !important;
}}

/* ==========================================================================
   5. SIDEBAR: ARCHITECTURAL INDEX RAIL (No Glass, Crisp Book-Spine Edge)
   ========================================================================== */
[data-testid="stSidebar"],
[data-testid="stSidebar"] > div:first-child {{
    background: var(--ed-rail) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
}}

[data-testid="stSidebar"] {{
    border-right: 1px solid var(--ed-rule-strong) !important;
    box-shadow: none !important;
}}

[data-testid="stSidebar"] hr {{
    border-color: var(--ed-rule) !important;
    margin: 0.85rem 0 !important;
}}

[data-testid="stSidebar"] [data-testid="stRadio"] div[role="radiogroup"] {{
    gap: 3px !important;
}}

[data-testid="stSidebar"] [data-testid="stRadio"] label {{
    padding: 0.58rem 0.8rem !important;
    border-radius: var(--ed-radius) !important;
    border: 1px solid transparent !important;
    border-left: 3px solid transparent !important;
    font-family: var(--ed-font-sans) !important;
    transition:
        background-color 180ms var(--ease-quint),
        border-color 180ms var(--ease-quint),
        transform 200ms var(--ease-expo) !important;
}}

[data-testid="stSidebar"] [data-testid="stRadio"] label p {{
    font-weight: 500 !important;
    font-size: 0.90rem !important;
    color: var(--ed-ink-soft) !important;
}}

[data-testid="stSidebar"] [data-testid="stRadio"] label:hover {{
    background: var(--ed-paper) !important;
    border-color: var(--ed-rule) !important;
    border-left-color: var(--ed-rule-strong) !important;
    transform: translateX(3px);
}}

[data-testid="stSidebar"] [data-testid="stRadio"] label:has(input:checked) {{
    background: var(--ed-paper) !important;
    border-color: var(--ed-rule) !important;
    border-left: 3px solid var(--ed-accent) !important;
    box-shadow: 2px 2px 0 var(--ed-rule) !important;
}}

[data-testid="stSidebar"] [data-testid="stRadio"] label:has(input:checked) p {{
    color: var(--ed-ink) !important;
    font-weight: 600 !important;
}}

/* ==========================================================================
   6. EDITORIAL PAPER CARDS & KPI LEDGER BLOCKS (Sharp 3px + Mechanical Lift)
   ========================================================================== */
[data-testid="stGridCellContent"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"],
[data-testid="stColumn"] > [data-testid="stVerticalBlock"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"],
[data-testid="stMainBlockContainer"] > [data-testid="stVerticalBlock"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"],
[data-testid="stVerticalBlockBorderWrapper"],
[data-testid="stMetric"] {{
    background: var(--ed-paper) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid var(--ed-rule) !important;
    border-radius: var(--ed-radius) !important;
    box-shadow: none !important;
    transition:
        transform 240ms var(--ease-expo),
        border-color 200ms ease,
        background-color 200ms ease,
        box-shadow 240ms var(--ease-expo) !important;
}}

/* KPI Metric top editorial accent rule */
[data-testid="stMetric"] {{
    border-top: 2.5px solid var(--ed-ink) !important;
    padding: 0.95rem 1.05rem !important;
}}

[data-testid="stMetric"]:hover {{
    background: var(--ed-paper-hover) !important;
    border-color: var(--ed-ink) !important;
    border-top-color: var(--ed-accent) !important;
    box-shadow: 4px 4px 0 var(--ed-shadow-hard) !important;
    transform: translate(-2px, -2px);
}}

/* Staggered card deck reveal (MotionSites 45ms offsets) */
[data-testid="stGridCellContent"] {{
    animation: edDeckIn 420ms var(--ease-expo) both;
}}
[data-testid="stGridCellContent"]:nth-child(2) {{ animation-delay: 45ms; }}
[data-testid="stGridCellContent"]:nth-child(3) {{ animation-delay: 90ms; }}
[data-testid="stGridCellContent"]:nth-child(4) {{ animation-delay: 135ms; }}
[data-testid="stGridCellContent"]:nth-child(5) {{ animation-delay: 175ms; }}
[data-testid="stGridCellContent"]:nth-child(6) {{ animation-delay: 215ms; }}
[data-testid="stGridCellContent"]:nth-child(n+7) {{ animation-delay: 245ms; }}

/* Interactive card hover inside grids & columns */
[data-testid="stGridCellContent"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:hover,
[data-testid="stColumn"] > [data-testid="stVerticalBlock"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:hover,
[data-testid="stVerticalBlockBorderWrapper"]:hover {{
    background: var(--ed-paper-hover) !important;
    border-color: var(--ed-rule-strong) !important;
    box-shadow: 4px 4px 0 var(--ed-shadow-hard) !important;
    transform: translate(-2px, -2px);
}}

/* Pastikan container horizontal tanpa border (toolbar filter, tombol berjajar) tetap bersih */
[data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"]:has(> [data-testid="stElementContainer"] [data-testid="stButtonGroup"]):not([style*="border"]),
[data-testid="stMainBlockContainer"] > [data-testid="stVerticalBlock"] > [data-testid="stLayoutWrapper"]:has(> [data-testid="stHorizontalBlock"]) > [data-testid="stVerticalBlock"] {{
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    transform: none !important;
}}

/* Transparansi penuh untuk sparkline st.metric */
[data-testid="stMetricChart"],
[data-testid="stMetricChart"] > div,
[data-testid="stMetricChart"] .vega-embed,
[data-testid="stMetricChart"] svg,
[data-testid="stMetricChart"] canvas {{
    background: transparent !important;
    background-color: transparent !important;
    border: none !important;
}}

[data-testid="stMetricChart"] svg rect.background,
[data-testid="stMetricChart"] svg path.background,
[data-testid="stMetricChart"] .marks rect:first-child {{
    fill: transparent !important;
    stroke: transparent !important;
}}

/* ==========================================================================
   7. BUTTONS: MOTIONSITES SLIDING-FILL WIPE + HARD PRINT OFFSET SHADOW
   ========================================================================== */
[data-testid="stBaseButton-secondary"],
[data-testid="stBaseButton-primary"],
[data-testid="stBaseButton-tertiary"] {{
    border-radius: var(--ed-radius) !important;
    min-height: 2.5rem !important;
    font-family: var(--ed-font-sans) !important;
    font-weight: 600 !important;
    letter-spacing: 0.01em !important;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    transition:
        transform 220ms var(--ease-expo),
        box-shadow 220ms var(--ease-expo),
        border-color 180ms ease,
        background-color 180ms ease,
        color 180ms ease !important;
}}

/* Primary button: Carbon ink (Light) / Charcoal+Vermilion border (Dark) -> Signal Vermilion sweep.
   Teks terang tetap tajam >4.6:1 di seluruh fase animasi wipe (0%..100%) tanpa flash kontras. */
[data-testid="stBaseButton-primary"] {{
    background: var(--ed-btn-prim-bg) !important;
    color: var(--ed-btn-prim-ink) !important;
    border: 1.5px solid var(--ed-btn-prim-border) !important;
    box-shadow: none !important;
}}

[data-testid="stBaseButton-primary"] > * {{
    position: relative;
    z-index: 1;
}}

[data-testid="stBaseButton-primary"] p,
[data-testid="stBaseButton-primary"] span,
[data-testid="stBaseButton-primary"] [data-testid="stMarkdownContainer"] p {{
    color: var(--ed-btn-prim-ink) !important;
    font-weight: 600 !important;
}}

[data-testid="stBaseButton-primary"]::before {{
    content: "";
    position: absolute;
    inset: 0;
    z-index: 0;
    background: var(--ed-accent-fill);
    transform: translateX(-102%);
    transition: transform 320ms var(--ease-expo);
    pointer-events: none;
}}

[data-testid="stBaseButton-primary"]:hover {{
    color: #ffffff !important;
    border-color: var(--ed-accent-fill) !important;
    transform: translate(-2px, -2px);
    box-shadow: 3px 3px 0 var(--ed-shadow-hard) !important;
}}

[data-testid="stBaseButton-primary"]:hover p,
[data-testid="stBaseButton-primary"]:hover span,
[data-testid="stBaseButton-primary"]:hover [data-testid="stMarkdownContainer"] p {{
    color: #ffffff !important;
}}

[data-testid="stBaseButton-primary"]:hover::before {{
    transform: translateX(0);
}}

/* Secondary button: Crisp archival paper outline with mechanical press lift */
[data-testid="stBaseButton-secondary"] {{
    background: var(--ed-paper) !important;
    color: var(--ed-ink) !important;
    border: 1px solid var(--ed-rule-strong) !important;
    box-shadow: none !important;
}}

[data-testid="stBaseButton-secondary"] p,
[data-testid="stBaseButton-secondary"] span,
[data-testid="stBaseButton-secondary"] [data-testid="stMarkdownContainer"] p {{
    color: var(--ed-ink) !important;
}}

[data-testid="stBaseButton-secondary"]:hover {{
    background: var(--ed-control-hover) !important;
    border-color: var(--ed-ink) !important;
    color: var(--ed-ink) !important;
    transform: translate(-2px, -2px);
    box-shadow: 3px 3px 0 var(--ed-shadow-hard) !important;
}}

[data-testid="stBaseButton-secondary"]:active,
[data-testid="stBaseButton-primary"]:active {{
    transform: translate(0, 0) !important;
    box-shadow: none !important;
}}

[data-testid="stBaseButton-secondary"]:disabled,
[data-testid="stBaseButton-primary"]:disabled {{
    opacity: 0.45 !important;
    transform: none !important;
    box-shadow: none !important;
}}

/* WCAG AA Focus-visible ring */
button:focus-visible,
a:focus-visible,
input:focus-visible,
[tabindex]:focus-visible {{
    outline: 2px solid var(--ed-accent) !important;
    outline-offset: 2px !important;
}}

/* ==========================================================================
   8. INPUTS, CATALOGUE SEGMENTED TABS, TABLES, EXPANDERS & POPOVER KELOLA
   ========================================================================== */
[data-baseweb="select"] > div,
[data-baseweb="input"] > div,
[data-baseweb="textarea"] > div {{
    background: var(--ed-control-bg) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid var(--ed-rule-strong) !important;
    border-radius: var(--ed-radius) !important;
    box-shadow: none !important;
    transition: border-color 180ms ease, box-shadow 180ms ease !important;
}}

[data-baseweb="select"] > div:hover,
[data-baseweb="input"] > div:hover,
[data-baseweb="textarea"] > div:hover {{
    border-color: var(--ed-ink) !important;
}}

[data-baseweb="select"] > div:focus-within,
[data-baseweb="input"] > div:focus-within,
[data-baseweb="textarea"] > div:focus-within {{
    border-color: var(--ed-accent) !important;
    box-shadow: 2px 2px 0 var(--ed-accent-soft) !important;
}}

/* Multiselect chips: ringkas agar tidak menabrak tombol Clear (x) */
[data-baseweb="tag"] {{
    border-radius: 2px !important;
    background: var(--ed-accent-soft) !important;
    border: 1px solid var(--ed-accent) !important;
    color: var(--ed-ink) !important;
    font-family: var(--ed-font-mono) !important;
    font-size: 0.74rem !important;
    max-width: calc(100% - 28px) !important;
}}

/* Segmented Control: MotionSites Shelf-Hero Boxed Catalogue Strip
   (Streamlit 1.68 memakai role="radio" + aria-checked="true" / data-selected="true") */
[data-testid="stButtonGroup"] [data-baseweb="button-group"],
[data-testid="stButtonGroup"] > div:last-child {{
    background: var(--ed-paper) !important;
    background-color: var(--ed-paper) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid var(--ed-rule-strong) !important;
    border-radius: var(--ed-radius) !important;
    padding: 3px !important;
    gap: 3px !important;
    box-shadow: none !important;
}}

[data-testid="stButtonGroup"] button,
[data-testid="stBaseButton-segmented_control"] {{
    background: transparent !important;
    background-color: transparent !important;
    color: var(--ed-ink-soft) !important;
    border: 1px solid transparent !important;
    border-radius: 2px !important;
    min-height: 2.15rem !important;
    box-shadow: none !important;
    font-family: var(--ed-font-sans) !important;
    font-weight: 500 !important;
    transition: background-color 160ms ease, color 160ms ease !important;
}}

[data-testid="stButtonGroup"] button p,
[data-testid="stBaseButton-segmented_control"] p {{
    color: var(--ed-ink-soft) !important;
}}

[data-testid="stButtonGroup"] button:hover,
[data-testid="stBaseButton-segmented_control"]:hover {{
    background: var(--ed-control-hover) !important;
    background-color: var(--ed-control-hover) !important;
    color: var(--ed-ink) !important;
}}

[data-testid="stButtonGroup"] button:hover p,
[data-testid="stBaseButton-segmented_control"]:hover p {{
    color: var(--ed-ink) !important;
}}

[data-testid="stButtonGroup"] button[aria-pressed="true"],
[data-testid="stButtonGroup"] button[aria-checked="true"],
[data-testid="stButtonGroup"] button[data-selected="true"],
[data-testid="stBaseButton-segmented_controlActive"] {{
    background: var(--ed-inverse-bg) !important;
    background-color: var(--ed-inverse-bg) !important;
    color: var(--ed-inverse-ink) !important;
    border: 1px solid var(--ed-ink) !important;
    border-bottom: 2.5px solid var(--ed-accent) !important;
    border-radius: 2px !important;
    font-weight: 600 !important;
    box-shadow: none !important;
}}

[data-testid="stButtonGroup"] button[aria-pressed="true"] p,
[data-testid="stButtonGroup"] button[aria-checked="true"] p,
[data-testid="stButtonGroup"] button[data-selected="true"] p,
[data-testid="stButtonGroup"] button[aria-pressed="true"] span,
[data-testid="stButtonGroup"] button[aria-checked="true"] span,
[data-testid="stButtonGroup"] button[data-selected="true"] span,
[data-testid="stBaseButton-segmented_controlActive"] p {{
    color: var(--ed-inverse-ink) !important;
    font-weight: 600 !important;
}}

/* Inline code & code blocks */
[data-testid="stMarkdownContainer"] code,
code {{
    font-family: var(--ed-font-mono) !important;
    background: var(--ed-code-bg) !important;
    color: var(--ed-ink) !important;
    border: 1px solid var(--ed-rule) !important;
    border-radius: 2px !important;
    padding: 0.1em 0.42em !important;
    font-size: 0.84em !important;
}}

[data-testid="stCode"],
pre {{
    background: var(--ed-paper) !important;
    border: 1px solid var(--ed-rule) !important;
    border-radius: var(--ed-radius) !important;
}}

[data-testid="stCode"] > div,
[data-testid="stCode"] pre,
pre code {{
    background: transparent !important;
    border: none !important;
}}

pre code {{
    padding: 0 !important;
}}

/* Printed Ledger Tables & Dataframes */
[data-testid="stTable"] {{
    background: var(--ed-paper) !important;
    border-radius: var(--ed-radius) !important;
    overflow: hidden !important;
    border: 1px solid var(--ed-rule-strong) !important;
}}

[data-testid="stTable"] table,
[data-testid="stTable"] thead,
[data-testid="stTable"] tbody,
[data-testid="stTable"] tr,
[data-testid="stTable"] td {{
    background: transparent !important;
    border-color: var(--ed-rule) !important;
    color: var(--ed-ink) !important;
    font-variant-numeric: tabular-nums;
}}

[data-testid="stTable"] th {{
    background: var(--ed-table-head) !important;
    border-bottom: 1.5px solid var(--ed-rule-strong) !important;
    color: var(--ed-ink) !important;
    font-family: var(--ed-font-mono) !important;
    font-size: 0.76rem !important;
    text-transform: uppercase !important;
    letter-spacing: 0.06em !important;
}}

[data-testid="stDataFrame"] {{
    border-radius: var(--ed-radius) !important;
    overflow: hidden !important;
    border: 1px solid var(--ed-rule-strong) !important;
    box-shadow: none !important;
}}

.katex-display {{
    margin: 0.6rem 0 !important;
    overflow-x: auto;
    overflow-y: hidden;
}}

.katex,
.katex-display {{
    color: var(--ed-ink) !important;
}}

/* Popover Kelola & BaseWeb Portal Menus (100% sinkron tema aktif Light/Dark via st.context.theme) */
[data-baseweb="popover"] > div,
[data-testid="stPopoverBody"] {{
    background: {pop_bg} !important;
    background-color: {pop_bg} !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1.5px solid {pop_border} !important;
    border-radius: 3px !important;
    color: {pop_ink} !important;
    box-shadow: 6px 6px 0 {pop_shadow} !important;
}}

[data-testid="stPopoverBody"] {{
    padding: 0.9rem 1rem !important;
    max-height: 82vh !important;
}}

[data-testid="stPopoverBody"] [data-testid="stVerticalBlock"] {{
    gap: 0.45rem !important;
}}

[data-testid="stPopoverBody"] hr {{
    border-color: {pop_border_soft} !important;
    margin: 0.4rem 0 !important;
}}

[data-testid="stPopoverBody"] label,
[data-testid="stPopoverBody"] [data-testid="stWidgetLabel"] p,
[data-testid="stPopoverBody"] [data-testid="stMarkdownContainer"] p,
[data-testid="stPopoverBody"] [data-testid="stMarkdownContainer"] strong,
[data-testid="stPopoverBody"] svg {{
    color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stCaptionContainer"],
[data-testid="stPopoverBody"] [data-testid="stCaptionContainer"] p {{
    color: {pop_muted} !important;
}}

[data-testid="stPopoverBody"] [data-baseweb="input"] > div,
[data-testid="stPopoverBody"] [data-baseweb="select"] > div {{
    background: {pop_ctrl_bg} !important;
    border: 1px solid {pop_border} !important;
    color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] input {{
    color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stBaseButton-secondary"] {{
    background: {pop_ctrl_bg} !important;
    color: {pop_ink} !important;
    border: 1px solid {pop_border} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stBaseButton-secondary"] p,
[data-testid="stPopoverBody"] [data-testid="stBaseButton-secondary"] span {{
    color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stBaseButton-secondary"]:hover {{
    background: {pop_ctrl_hover} !important;
    border-color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stBaseButton-primary"] {{
    background: {pop_accent} !important;
    color: #ffffff !important;
    border: 1px solid {pop_accent} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stBaseButton-primary"] p,
[data-testid="stPopoverBody"] [data-testid="stBaseButton-primary"] span {{
    color: #ffffff !important;
}}

[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] [data-baseweb="button-group"],
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] > div:last-child {{
    background: {pop_ctrl_bg} !important;
    border: 1px solid {pop_border} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button,
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button p {{
    color: {pop_ink} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[aria-pressed="true"],
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[aria-checked="true"],
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[data-selected="true"] {{
    background: {pop_accent} !important;
    color: #ffffff !important;
    border-color: {pop_accent} !important;
}}

[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[aria-pressed="true"] p,
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[aria-checked="true"] p,
[data-testid="stPopoverBody"] [data-testid="stButtonGroup"] button[data-selected="true"] p {{
    color: #ffffff !important;
    font-weight: 600 !important;
}}

/* Dropdown menu list di dalam BaseWeb popover */
[data-baseweb="menu"] {{
    background: {pop_bg} !important;
    color: {pop_ink} !important;
}}

[data-baseweb="menu"] li:hover {{
    background: {pop_ctrl_hover} !important;
}}

/* Expander, Alert, File Uploader & Tabs */
[data-testid="stExpander"] {{
    background: var(--ed-paper) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid var(--ed-rule) !important;
    border-radius: var(--ed-radius) !important;
    box-shadow: none !important;
    overflow: hidden !important;
}}

[data-testid="stExpander"] details {{
    border: none !important;
    background: transparent !important;
}}

[data-testid="stAlert"] {{
    border-radius: var(--ed-radius) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1px solid var(--ed-rule) !important;
    border-left: 3px solid var(--ed-accent) !important;
    box-shadow: none !important;
}}

[data-testid="stFileUploaderDropzone"] {{
    background: var(--ed-paper) !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
    border: 1.5px dashed var(--ed-rule-strong) !important;
    border-radius: var(--ed-radius) !important;
    box-shadow: none !important;
    transition: background-color 180ms ease, border-color 180ms ease !important;
}}

[data-testid="stFileUploaderDropzone"]:hover {{
    background: var(--ed-paper-hover) !important;
    border-color: var(--ed-accent) !important;
}}

[data-testid="stTabs"] [data-baseweb="tab-list"] {{
    background: var(--ed-paper) !important;
    border: 1px solid var(--ed-rule-strong) !important;
    border-radius: var(--ed-radius) !important;
    padding: 3px !important;
    gap: 3px !important;
    box-shadow: none !important;
}}

[data-testid="stTabs"] [data-baseweb="tab"] {{
    border-radius: 2px !important;
    color: var(--ed-muted) !important;
    padding: 0.45rem 0.9rem !important;
    font-weight: 500 !important;
    transition: background-color 160ms ease, color 160ms ease !important;
}}

[data-testid="stTabs"] [data-baseweb="tab"]:hover {{
    background: var(--ed-control-hover) !important;
    color: var(--ed-ink) !important;
}}

[data-testid="stTabs"] [data-baseweb="tab"][aria-selected="true"] {{
    background: var(--ed-inverse-bg) !important;
    color: var(--ed-inverse-ink) !important;
    border-bottom: 2.5px solid var(--ed-accent) !important;
}}

[data-testid="stTabs"] [data-baseweb="tab"][aria-selected="true"] p {{
    color: var(--ed-inverse-ink) !important;
    font-weight: 600 !important;
}}

[data-testid="stTabs"] [data-baseweb="tab-highlight"] {{
    display: none !important;
}}

/* ==========================================================================
   9. ACCESSIBILITY: REDUCED MOTION FALLBACK
   ========================================================================== */
@media (prefers-reduced-motion: reduce) {{
    [data-testid="stMainBlockContainer"] h1,
    [data-testid="stGridCellContent"],
    [data-testid="stGridCellContent"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"],
    [data-testid="stColumn"] > [data-testid="stVerticalBlock"] > [data-testid="stLayoutWrapper"] > [data-testid="stVerticalBlock"],
    [data-testid="stVerticalBlockBorderWrapper"],
    [data-testid="stMetric"],
    [data-testid="stSidebar"] [data-testid="stRadio"] label,
    [data-testid="stBaseButton-secondary"],
    [data-testid="stBaseButton-primary"],
    [data-testid="stBaseButton-primary"]::before,
    [data-testid="stBaseButton-segmented_control"],
    [data-testid="stFileUploaderDropzone"],
    [data-testid="stTabs"] [data-baseweb="tab"] {{
        animation: none !important;
        transition: none !important;
        transform: none !important;
        clip-path: none !important;
    }}
}}
</style>
"""
    st.html(css)

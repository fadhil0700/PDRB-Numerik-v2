"""Sidebar navigasi utama aplikasi PDRB bergaya Swiss Editorial Index Rail."""

from __future__ import annotations

import streamlit as st

NAV_OPTIONS: list[str] = [
    "Panduan & kamus",
    "Kategori sektor",
    "Bandingkan data",
    "Ringkasan makro",
    "Input & data luar",
    "Export & validasi",
]

NAV_LABELS: dict[str, str] = {
    "Panduan & kamus": ":material/menu_book: Panduan & kamus",
    "Kategori sektor": ":material/grid_view: Kategori sektor",
    "Bandingkan data": ":material/compare_arrows: Bandingkan data",
    "Ringkasan makro": ":material/monitoring: Ringkasan makro",
    "Input & data luar": ":material/upload_file: Input & data luar",
    "Export & validasi": ":material/download: Export & validasi",
}


def render_sidebar() -> str:
    """Render sidebar navigasi utama dan kembalikan menu aktif."""
    if st.session_state.get("nav_menu") not in NAV_OPTIONS:
        st.session_state["nav_menu"] = "Panduan & kamus"

    with st.sidebar:
        st.markdown(
            """
            <div style="padding: 0.25rem 0.15rem 0.85rem 0.15rem; border-bottom: 1.5px solid currentColor; margin-bottom: 0.75rem;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.45rem;">
                    <span style="font-family:'IBM Plex Mono',monospace;font-size:0.64rem;letter-spacing:0.14em;text-transform:uppercase;opacity:0.72;">MONOGRAF EKONOMI</span>
                    <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:1px solid currentColor;border-radius:2px;" aria-hidden="true">
                        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <rect x="1.5" y="8.5" width="3" height="6" fill="currentColor"/>
                            <rect x="6.5" y="4.5" width="3" height="10" fill="currentColor"/>
                            <rect x="11.5" y="1.5" width="3" height="13" fill="var(--ed-accent, #C83E1D)"/>
                        </svg>
                    </span>
                </div>
                <div style="font-family:'Newsreader',Georgia,serif;font-weight:500;font-size:1.48rem;letter-spacing:-0.025em;line-height:1.06;">
                    PDRB <em style="font-style:italic;opacity:0.78;">Analytics</em>
                </div>
                <div style="font-family:'IBM Plex Mono',monospace;font-size:0.64rem;letter-spacing:0.01em;opacity:0.70;margin-top:0.35rem;white-space:nowrap;">
                    KBLI 2009 · Subsektor → Sektor → Makro
                </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

        nav_menu = st.radio(
            "Navigasi utama",
            options=NAV_OPTIONS,
            format_func=lambda x: NAV_LABELS[x],
            key="nav_menu",
            label_visibility="collapsed",
        )

        st.divider()
        st.markdown(
            ":green-badge[:material/shield_lock: Mode Privasi Lokal]",
        )
        st.caption(
            "Data yang Anda unggah hanya diproses di sesi privat perangkat Anda, "
            "tidak disimpan ke database server bersama."
        )
        if st.button(
            "Bersihkan data sesi",
            icon=":material/cleaning_services:",
            width="stretch",
            help="Hapus seluruh data yang telah Anda unggah dari memori sesi dan kembali ke data simulasi awal.",
            key="sidebar_reset_session_btn",
        ):
            from utils.history_store import reset_riwayat_sesi

            reset_riwayat_sesi()
            st.toast("Seluruh data sesi berhasil dibersihkan.", icon=":material/verified_user:")
            st.rerun()

    return nav_menu

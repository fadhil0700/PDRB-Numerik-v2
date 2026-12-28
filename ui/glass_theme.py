"""Kompatibilitas pemanggil tema lama — meneruskan ke tema Swiss Editorial Monograph (versi lama di legacy_design/)."""

from __future__ import annotations

from ui.editorial_theme import inject_editorial_theme


def inject_glass_theme() -> None:
    """Alias kompatibilitas agar impor lama tetap berjalan menuju tema aktif."""
    inject_editorial_theme()

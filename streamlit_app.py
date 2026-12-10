"""Devran proforma editörünü ziyaretçinin tarayıcısında çalıştırır."""
import base64
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

ROOT = Path(__file__).resolve().parent
st.set_page_config(page_title="Devran | Proforma Fatura", page_icon=str(ROOT / "devran-mark.png"), layout="wide", initial_sidebar_state="collapsed")


@st.cache_data
def editor_html() -> str:
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    script = (ROOT / "app.js").read_text(encoding="utf-8")
    page = page.replace('<script src="app.js"></script>', f"<script>{script}</script>")
    for name, mime in (("devran-logo.webp", "image/webp"), ("devran-mark.png", "image/png")):
        data = base64.b64encode((ROOT / name).read_bytes()).decode("ascii")
        page = page.replace(name, f"data:{mime};base64,{data}")
    return page


components.html(editor_html(), height=1100, scrolling=True)

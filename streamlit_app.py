from pathlib import Path
from tempfile import TemporaryDirectory
import base64
import re
import shutil

import streamlit as st
import streamlit.components.v1 as components
from proforma_pdf import render_pdf

ROOT = Path(__file__).resolve().parent
st.set_page_config(page_title="Devran | Proforma Fatura", page_icon=str(ROOT / "devran-mark.png"), layout="wide")


@st.cache_resource
def frontend(version):
    directory = TemporaryDirectory()
    for name in ("index.html", "app.js", "xlsx.full.min.js", "excel-import.js", "Proforma_Kalemleri.xlsx", "devran-mark.png", "devran-logo.webp"):
        shutil.copyfile(ROOT / name, Path(directory.name) / name)
    return directory


editor = components.declare_component("devran_proforma", path=frontend((ROOT / "app.js").stat().st_mtime_ns).name)
result = st.session_state.get("pdf_result", {})
request = editor(result=result, key="editor", default=None)
if request and request["id"] != result.get("id"):
    response = {"id": request["id"]}
    try:
        data = request["document"]
        response["pdf"] = base64.b64encode(render_pdf(data)).decode("ascii")
        name = re.sub(r'[^\w. -]', '-', data["no"]).strip(". ") or "Proforma"
        response["name"] = name + ".pdf"
    except Exception:
        response["error"] = "PDF hazırlanamadı. Belge bilgilerini ve logoyu kontrol ederek tekrar deneyin."
    st.session_state["pdf_result"] = response
    st.rerun()

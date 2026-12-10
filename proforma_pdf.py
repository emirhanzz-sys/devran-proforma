"""Print the editor's own document with the Chromium A4 print engine."""
import base64
import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent
FIELDS = ('no', 'date', 'currency', 'mode', 'sellerName', 'sellerAddress', 'sellerTax',
          'sellerOffice', 'buyerName', 'buyerAddress', 'buyerTax', 'buyerOffice', 'notes')
ITEM_FIELDS = ('name', 'quantity', 'unit', 'price', 'vat')


def print_document(data):
    invoice = {key: str(data.get(key, '')) for key in FIELDS}
    if invoice['currency'] not in ('TRY', 'USD', 'EUR', 'GBP'):
        raise ValueError('Unsupported currency')
    invoice['items'] = [{key: str(row.get(key, '')) for key in ITEM_FIELDS}
                        for row in data['items']]
    logo = data.get('sellerLogo')
    if logo:
        if not re.fullmatch(r'data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+', logo):
            raise ValueError('Invalid logo')
        if len(logo) > 2_000_000:
            raise ValueError('Invalid logo size')
        base64.b64decode(logo.partition(',')[2], validate=True)
        invoice['sellerLogo'] = logo

    model = json.dumps(invoice, ensure_ascii=True).replace('<', r'\u003c')
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    script = (ROOT / 'app.js').read_text(encoding='utf-8')
    # Execute the same preview and print functions the two browser buttons use.
    script += f'\ndoc={model};preview();document.body.replaceChildren(printablePaper());'
    source = source.replace('<script src="app.js"></script>', '<script>'+script+'</script>')
    csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
    return source.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'">')


def render_pdf(data):
    browser = shutil.which('chromium-headless-shell') or shutil.which('chromium')
    if not browser:
        raise RuntimeError('Chromium print engine missing')
    with TemporaryDirectory() as folder:
        work = Path(folder)
        html = work / 'invoice.html'
        pdf = work / 'invoice.pdf'
        html.write_text(print_document(data), encoding='utf-8')
        command = [browser, '--headless', '--disable-gpu', '--disable-dev-shm-usage',
                   '--disable-background-networking', '--hide-scrollbars', '--no-pdf-header-footer',
                   '--user-data-dir='+str(work/'profile'), '--virtual-time-budget=2000',
                   '--print-to-pdf='+str(pdf), html.as_uri()]
        # Streamlit runs in a container without a usable Chromium sandbox.
        # Each render opens a private local page with trusted scripts and no network sources.
        command.insert(1, '--no-sandbox')
        subprocess.run(command, check=True, timeout=45, capture_output=True, env={**os.environ,'HOME':folder})
        result = pdf.read_bytes()
        if not result.startswith(b'%PDF-'):
            raise ValueError('Invalid PDF output')
        return result

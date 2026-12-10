import base64
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, LongTable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parent
for name, file in [('Devran', 'DejaVuSans.ttf'), ('DevranBold', 'DejaVuSans-Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(ROOT / file)))


def paragraph(value, size=10, bold=False, right=False):
    style = ParagraphStyle('text', fontName='DevranBold' if bold else 'Devran',
                           fontSize=size, leading=size * 1.4, alignment=TA_RIGHT if right else 0)
    return Paragraph(escape(str(value or '')).replace('\n', '<br/>'), style)


def logo_image(source, max_width, max_height):
    with PILImage.open(source) as img:
        img.thumbnail((800, 500))
        buf = BytesIO()
        img.convert('RGBA').save(buf, 'PNG')
        scale = min(max_width / img.width, max_height / img.height)
        buf.seek(0)
        logo = Image(buf, width=img.width * scale, height=img.height * scale)
        logo.hAlign = 'LEFT'
        return logo


def render_pdf(data):
    output = BytesIO()
    pdf = SimpleDocTemplate(output, pagesize=A4, leftMargin=14*mm, rightMargin=14*mm,
                            topMargin=13*mm, bottomMargin=33*mm, title='Proforma '+data['no'])
    def footer(canvas, document):
        canvas.saveState()
        canvas.setStrokeColor(colors.HexColor('#abb4bf'))
        canvas.line(14*mm, 29*mm, 196*mm, 29*mm)
        canvas.setFont('Devran', 8)
        canvas.drawString(14*mm, 25*mm, 'Bu belge teklif amacıyla hazırlanmıştır.')
        canvas.drawString(14*mm, 13*mm, 'Bu uygulama Devran Mali Müşavirlik tarafından geliştirilmiştir.')
        canvas.drawRightString(196*mm, 13*mm, str(document.page))
        canvas.restoreState()

    parts = [paragraph('Proforma Fatura', 24, True),
             paragraph(data['no']+'  ·  '+'.'.join(data['date'].split('-')[::-1])), Spacer(1, 7*mm)]
    parties = []
    for key, label in [('seller', 'DÜZENLEYEN'), ('buyer', 'ALICI')]:
        block = [paragraph(label, 8)]
        if key == 'seller':
            logo = data.get('sellerLogo')
            if logo:
                raw = base64.b64decode(logo.split(',',1)[1], validate=True)
                block.append(logo_image(BytesIO(raw), 36*mm, 16*mm))
        block.append(paragraph(data[key+'Name'], 11, True))
        for field, prefix in [('Address',''),('Office','Vergi dairesi: '),('Tax','VKN / TCKN: ')]:
            if data.get(key+field):
                block.append(paragraph(prefix+data[key+field], 9))
        parties.append(block)
    parts += [Table([parties], colWidths=[89*mm,89*mm], style=[('VALIGN',(0,0),(-1,-1),'TOP')]), Spacer(1, 7*mm)]
    headers = ['Ürün / hizmet','Miktar','Birim fiyat','KDV','Net tutar']
    rows = [[paragraph(x,9,True) for x in headers]]
    for item in data['items']:
        rows.append([paragraph(item[k],9,right=i>0) for i,k in enumerate(('description','quantity','price','vat','net'))])
    parts += [LongTable(rows,repeatRows=1,splitInRow=1,colWidths=[65*mm,26*mm,34*mm,16*mm,37*mm],
                        style=TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('BACKGROUND',(0,0),(-1,0),colors.HexColor('#eef1f4')),('LINEBELOW',(0,0),(-1,-1),0.4,colors.lightgrey)])),
              paragraph('Birim fiyatlar: '+data['mode'],8),Spacer(1,4*mm)]
    for title,value in zip(['Ara toplam','Toplam KDV','Genel toplam'],data['totals']):
        parts.append(paragraph(title+'    '+value,11,title=='Genel toplam',True))
    if data.get('notes'):
        parts += [Spacer(1,5*mm),paragraph('Teklif koşulları',10,True),paragraph(data['notes'])]
    pdf.build(parts,onFirstPage=footer,onLaterPages=footer)
    return output.getvalue()

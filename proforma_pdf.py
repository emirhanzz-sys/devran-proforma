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
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, KeepTogether, HRFlowable, Image, LongTable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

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
    stream = BytesIO()
    width, height = A4
    left = 14 * mm
    body = width - 2 * left
    pdf = BaseDocTemplate(stream, pagesize=A4, title='Proforma '+data['no'])
    frame = Frame(left, 28*mm, body, height-left-28*mm, leftPadding=0,
                  rightPadding=0, topPadding=0, bottomPadding=0)

    def page_marks(c, _):
        c.saveState()
        c.setFont('Devran', 7.5)
        c.drawString(8*mm, height-8*mm, str(data.get('printStamp','')))
        c.drawCentredString(width/2, height-8*mm, 'Proforma '+data['no'])
        c.setStrokeColor(colors.HexColor('#c8c8c8'))
        c.line(left, 24*mm, width-left, 24*mm)
        c.drawString(left, 20*mm, 'Bu belge teklif amacıyla hazırlanmıştır.')
        c.drawString(left, 14*mm, 'Bu uygulama Devran Mali Müşavirlik tarafından geliştirilmiştir.')
        c.restoreState()

    pdf.addPageTemplates(PageTemplate(id='A4',frames=[frame],onPage=page_marks))
    def rule(weight, color):
        return HRFlowable(width='100%', thickness=weight, color=colors.HexColor(color),
                          spaceBefore=0,spaceAfter=0)
    title = Paragraph('Proforma Fatura', ParagraphStyle('title',fontName='Times-Roman',fontSize=30,leading=34))
    parts = [rule(3,'#555555'),Spacer(1,13),title,Spacer(1,8),
             paragraph(data['no']+'   ·   '+'.'.join(data['date'].split('-')[::-1]),9),
             Spacer(1,15),rule(0.7,'#555555'),Spacer(1,20)]
    parties = []
    for key,label in [('seller','DÜZENLEYEN'),('buyer','ALICI')]:
        block=[paragraph(label,8,True),Spacer(1,4)]
        if key=='seller' and data.get('sellerLogo'):
            raw=base64.b64decode(data['sellerLogo'].partition(',')[2],validate=True)
            block.extend([logo_image(BytesIO(raw),36*mm,16*mm),Spacer(1,3)])
        block.extend([paragraph(data[key+'Name'],11,True),Spacer(1,3)])
        details=[data.get(key+'Address','')]
        if data.get(key+'Office'): details.append(data[key+'Office']+' VD')
        if data.get(key+'Tax'): details.append('VKN / TCKN '+data[key+'Tax'])
        detail = paragraph('\n'.join(filter(None,details)),9)
        detail.style.leading = 15.2
        block.append(detail)
        parties.append(block)
    plain=[('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),
           ('RIGHTPADDING',(0,0),(-1,-1),0),('TOPPADDING',(0,0),(-1,-1),0),
           ('BOTTOMPADDING',(0,0),(-1,-1),0)]
    parts.extend([Table([[parties[0],'',parties[1]]],colWidths=[(body-12)/2,12,(body-12)/2],
                        style=plain,splitInRow=1),Spacer(1,21)])
    rows=[[paragraph(h,9,True,i>0) for i,h in enumerate(['Açıklama','Miktar','Birim fiyat¹','KDV','Net tutar'])]]
    for item in data['items']:
        rows.append([paragraph(item[k],9,right=i>0) for i,k in enumerate(('description','quantity','price','vat','net'))])
    parts.extend([LongTable(rows,repeatRows=1,splitInRow=1,colWidths=[body*f for f in (.32,.15,.24,.085,.205)],
                  style=[('VALIGN',(0,0),(-1,-1),'MIDDLE'),('LEFTPADDING',(0,0),(-1,-1),2),
                         ('RIGHTPADDING',(0,0),(-1,-1),2),('TOPPADDING',(0,0),(-1,-1),7),
                         ('BOTTOMPADDING',(0,0),(-1,-1),8),('LINEBELOW',(0,0),(-1,-1),0.5,colors.HexColor('#cbcbcb'))]),
                  paragraph('¹ '+data['mode'],9),Spacer(1,13)])
    totalrows=[[paragraph(title,12 if i==2 else 10,i==2),paragraph(val,12 if i==2 else 10,True,True)]
               for i,(title,val) in enumerate(zip(['Ara toplam','Toplam KDV','Genel toplam'],data['totals']))]
    parts.append(KeepTogether([Table(totalrows,colWidths=[111,92],hAlign='RIGHT',style=[
        ('TOPPADDING',(0,0),(-1,-1),4),('BOTTOMPADDING',(0,0),(-1,-1),4),
        ('LINEABOVE',(0,2),(-1,2),1.5,colors.HexColor('#b48630'))])]))
    if data.get('notes'):
        parts.extend([Spacer(1,6*mm),paragraph('Teklif koşulları',10,True),paragraph(data['notes'])])
    pdf.build(parts)
    return stream.getvalue()

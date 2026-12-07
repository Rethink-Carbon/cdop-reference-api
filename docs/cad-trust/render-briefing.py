"""Render the editable briefing to a three-page PDF. Requires reportlab."""
from pathlib import Path
import re
from html import escape
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Preformatted, KeepTogether
from reportlab.lib.pagesizes import A4
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf/cdop-cad-trust-briefing.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
NAVY = colors.HexColor('#12383D')
TEAL = colors.HexColor('#007D78')
INK = colors.HexColor('#243B40')
MUTED = colors.HexColor('#54696C')
PALE = colors.HexColor('#EEF5F3')
styles = {
    'body': ParagraphStyle('body', fontName='Helvetica', fontSize=10, leading=14, textColor=INK, spaceAfter=9),
    'h1': ParagraphStyle('h1', fontName='Helvetica-Bold', fontSize=27, leading=31, textColor=NAVY, spaceAfter=14),
    'h2': ParagraphStyle('h2', fontName='Helvetica-Bold', fontSize=21, leading=25, textColor=NAVY, spaceAfter=14),
    'h3': ParagraphStyle('h3', fontName='Helvetica-Bold', fontSize=12, leading=16, textColor=TEAL, spaceBefore=8, spaceAfter=7),
    'cell': ParagraphStyle('cell', fontName='Helvetica', fontSize=9, leading=12, textColor=INK),
    'head': ParagraphStyle('head', fontName='Helvetica-Bold', fontSize=9, leading=12, textColor=colors.white),
    'small': ParagraphStyle('small', fontName='Helvetica', fontSize=8, leading=11, textColor=MUTED, spaceAfter=7),
    'code': ParagraphStyle('code', fontName='Courier', fontSize=9, leading=11.5, textColor=NAVY, backColor=PALE, borderPadding=10, spaceBefore=5, spaceAfter=14),
}

def inline(text):
    text = escape(text.replace('—', '-').replace('–', '-').replace('↔', '/'))
    text = re.sub(r'\[([^]]+)\]\(([^)]+)\)', r'<a href="\2" color="#007D78"><u>\1</u></a>', text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', text)
    text = re.sub(r'`([^`]+)`', r'<font name="Courier">\1</font>', text)
    return text

def footer(canvas, doc):
    canvas.setStrokeColor(TEAL)
    canvas.setLineWidth(2)
    canvas.line(44, 799, 551, 799)
    canvas.setFont('Helvetica-Bold', 8)
    canvas.setFillColor(TEAL)
    canvas.drawString(44, 811, 'RETHINK CARBON')
    canvas.setFont('Helvetica', 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(44, 28, 'CAD Trust / CDOP     |     Proposed mapping for review     |     24 November 2026')
    canvas.drawRightString(551, 28, str(doc.page))

lines = (ROOT / 'docs/cad-trust/briefing.md').read_text().splitlines()
story = []
i = 0
while i < len(lines):
    line = lines[i]
    if not line.strip():
        i += 1
        continue
    if line == '<!-- pagebreak -->':
        story.append(PageBreak())
        i += 1
        continue
    if line.startswith('```'):
        code = []
        i += 1
        while i < len(lines) and not lines[i].startswith('```'):
            code.append(lines[i])
            i += 1
        story.append(Preformatted('\n'.join(code), styles['code']))
        i += 1
        continue
    if line.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].startswith('|'):
            cells = [x.strip() for x in lines[i].strip('|').split('|')]
            if not all(re.fullmatch(r'[-: ]+', x) for x in cells):
                style = styles['head'] if not rows else styles['cell']
                rows.append([Paragraph(inline(x), style) for x in cells])
            i += 1
        widths = [177, 330] if len(rows[0]) == 2 else [157, 180, 170]
        t = Table(rows, colWidths=widths, hAlign='LEFT')
        t.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), NAVY),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [PALE, colors.white]),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('LEFTPADDING', (0, 0), (-1, -1), 9),
            ('RIGHTPADDING', (0, 0), (-1, -1), 9),
            ('TOPPADDING', (0, 0), (-1, -1), 8),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ]))
        story.extend([t, Spacer(1, 12)])
        continue
    heading = re.match(r'^(#{1,3}) (.+)', line)
    if heading:
        story.append(Paragraph(inline(heading[2]), styles['h' + str(len(heading[1]))]))
        if heading[2] == 'The example at a glance':
            flow = Drawing(507, 48)
            for x, label in [(0, 'CAD Trust record'), (177, 'Explicit mapping rule'), (354, 'CDOP fragment')]:
                flow.add(Rect(x, 12, 153, 30, rx=4, ry=4, fillColor=PALE, strokeColor=TEAL, strokeWidth=0.6))
                flow.add(String(x + 76.5, 23, label, textAnchor='middle', fontName='Helvetica-Bold', fontSize=9, fillColor=NAVY))
            for x in [155, 332]:
                flow.add(Line(x, 27, x + 18, 27, strokeColor=TEAL))
                flow.add(Polygon([x + 18, 27, x + 13, 30, x + 13, 24], fillColor=TEAL, strokeColor=TEAL))
            story.append(flow)
    else:
        style = 'small' if line.startswith(('Sources:', 'Source definitions:', 'Prepared by', 'Prepared for')) else 'body'
        story.append(Paragraph(inline(line), styles[style]))
    i += 1

doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=44, rightMargin=44, topMargin=58, bottomMargin=47,
                        title='From alignment to a worked example: CAD Trust and CDOP', author='Mark Caulfield, Rethink Carbon')
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print(OUT)

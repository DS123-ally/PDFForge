"""Recreate the synthetic Office print fixtures beside this file."""
from datetime import date
from io import BytesIO
from pathlib import Path

from PIL import Image
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches as WordInches
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.drawing.image import Image as SheetImage
from openpyxl.styles import Alignment, Font
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Inches, Pt

folder = Path(__file__).resolve().parent


def picture():
    stream = BytesIO()
    image = Image.new("RGB", (96, 48), (220, 24, 48))
    image.paste((16, 48, 160), (48, 0, 96, 48))
    image.save(stream, format="PNG")
    stream.seek(0)
    return stream


doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = WordInches(8.5), WordInches(11)
section.header.paragraphs[0].text = "Operations header"
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
footer.text = "Internal footer"
paragraph = doc.add_paragraph()
paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
title = paragraph.add_run("Quarterly summary")
title.bold = True
doc.add_paragraph().add_run("Prepared locally").italic = True
doc.add_paragraph().add_run("Original typeface").font.name = "Geist"
doc.add_picture(picture(), width=WordInches(2))
doc.add_page_break()
doc.add_paragraph("Second page body")
doc.save(folder / "report.docx")

slides = Presentation()
slides.slide_width, slides.slide_height = Inches(12), Inches(6.75)
first = slides.slides.add_slide(slides.slide_layouts[6])
shape = first.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(1), Inches(1), Inches(4), Inches(2))
shape.fill.solid()
shape.fill.fore_color.rgb = RGBColor(16, 150, 64)
text = first.shapes.add_textbox(Inches(7), Inches(3), Inches(4), Inches(1))
run = text.text_frame.paragraphs[0].add_run()
run.text = "Positioned title"
run.font.size, run.font.bold = Pt(26), True
first.shapes.add_textbox(Inches(1), Inches(6), Inches(4), Inches(.5)).text = "Slide footer"
last = slides.slides.add_slide(slides.slide_layouts[6])
last.shapes.add_picture(picture(), Inches(4), Inches(2), Inches(4), Inches(2))
slides.save(folder / "briefing.pptx")

book = Workbook()
sheet = book.active
sheet.title = "Summary"
sheet.merge_cells("A1:C1")
sheet["A1"] = "Sales summary"
sheet["A1"].font = Font(b=True, size=16)
sheet["A1"].alignment = Alignment(horizontal="center")
sheet["A2"], sheet["B2"] = "Segment", "Sales"
sheet["A3"], sheet["B3"] = "North", 125
sheet["A4"], sheet["B4"] = "South", 200
sheet["A5"], sheet["B5"] = "Total", "=SUM(B3:B4)"
sheet["B5"].number_format = '"$"#,##0.00'
sheet["A6"] = date(2024, 11, 20)
sheet["A6"].number_format = "yyyy-mm-dd"
sheet.column_dimensions["A"].width = 22
chart = BarChart()
chart.title = "Regional sales"
chart.add_data(Reference(sheet, min_col=2, min_row=2, max_row=4), titles_from_data=True)
chart.set_categories(Reference(sheet, min_col=1, min_row=3, max_row=4))
chart.width, chart.height = 12, 6
sheet.add_chart(chart, "A9")
sheet.add_image(SheetImage(picture()), "E2")
sheet["Z50"] = "OUTSIDE PRINT AREA"
sheet.print_area = "A1:J24"
sheet.page_setup.orientation = "landscape"
sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
sheet.sheet_properties.pageSetUpPr.fitToPage = True
sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight = 1, 1
sheet.oddHeader.center.text = "Sales header"
sheet.oddFooter.right.text = "Sales footer"
hidden = book.create_sheet("Internal")
hidden["A1"], hidden.sheet_state = "HIDDEN SHEET", "hidden"
book.save(folder / "sales.xlsx")

ledger = Workbook()
sheet = ledger.active
sheet.title = "Ledger"
sheet.append(["Reference", "Amount"])
for number in range(1, 361):
    sheet.append([f"Line-{number:03}", number * 3])
    sheet.row_dimensions[number + 1].height = 18
sheet.column_dimensions["A"].width = 24
sheet.print_title_rows = "1:1"
sheet.print_area = "A1:B361"
sheet.page_setup.paperSize = sheet.PAPERSIZE_A4
sheet.sheet_properties.pageSetUpPr.fitToPage = True
sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight = 1, 0
ledger.save(folder / "ledger.xlsx")

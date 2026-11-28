import os
from datetime import UTC
from pathlib import Path

from fpdf import FPDF
from fpdf.enums import XPos, YPos


def amount(value: str, currency: str) -> str:
    whole, _, fraction = value.partition(".")
    return f"{currency} {whole}.{fraction.rstrip('0').ljust(2, '0')}"


def render_invoice(invoice: dict, number: str) -> bytes:
    snapshot = invoice["snapshot"]
    currency = invoice["currency"]
    pdf = FPDF()
    if os.name == "nt":
        fonts = Path(os.environ["WINDIR"]) / "Fonts"
        regular, bold = fonts / "arial.ttf", fonts / "arialbd.ttf"
        bengali, arabic = fonts / "Nirmala.ttc", fonts / "arial.ttf"
    else:
        fonts = Path("/usr/share/fonts/truetype/noto")
        regular, bold = fonts / "NotoSans-Regular.ttf", fonts / "NotoSans-Bold.ttf"
        bengali = fonts / "NotoSansBengali-Regular.ttf"
        arabic = fonts / "NotoSansArabic-Regular.ttf"
    pdf.add_font("Invoice", fname=regular)
    pdf.add_font("Invoice", style="B", fname=bold)
    pdf.add_font("Bengali", fname=bengali)
    pdf.add_font("Arabic", fname=arabic)
    pdf.set_fallback_fonts(["Bengali", "Arabic"], exact_match=False)
    pdf.set_text_shaping(True)

    pdf.set_title(number)
    pdf.set_auto_page_break(True, margin=15)
    pdf.add_page()

    def line(value: str) -> None:
        pdf.multi_cell(
            w=pdf.epw,
            h=5,
            text=value.expandtabs(4),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

    pdf.set_font("Invoice", size=18, style="B")
    line(f"Invoice {number}")
    pdf.ln(4)
    pdf.set_font("Invoice", size=10)
    line(f"Issued {invoice['issued_at'].astimezone(UTC):%Y-%m-%d} (UTC)")
    line(f"Sales order SO-{snapshot['order_number']:04d}")
    line(f"Payment status: {invoice['payment_status'].replace('_', ' ').title()}")
    if invoice["voided_at"]:
        line("Voided")

    for label, party in (
        ("From", snapshot["organization"]),
        ("Bill to", snapshot["customer"]),
    ):
        pdf.ln(4)
        pdf.set_font("Invoice", size=11, style="B")
        line(label)
        pdf.set_font("Invoice", size=10)
        for field in ("name", "contact_person", "address", "email", "phone"):
            if value := party.get(field):
                line(value)

    pdf.ln(6)
    with pdf.table(
        col_widths=(78, 26, 43, 43), text_align=("LEFT", "RIGHT", "RIGHT", "RIGHT")
    ) as table:
        table.row(("Product / SKU", "Quantity", "Unit price", "Line total"))
        for item in snapshot["lines"]:
            table.row(
                (
                    f"{item['product']}\n{item['sku']}",
                    item["quantity"].rstrip("0").rstrip("."),
                    amount(item["unit_price"], currency),
                    amount(item["line_total"], currency),
                )
            )
    pdf.ln(4)
    pdf.set_font("Invoice", size=12, style="B")
    line(f"Total: {amount(invoice['total'], currency)}")
    return bytes(pdf.output())

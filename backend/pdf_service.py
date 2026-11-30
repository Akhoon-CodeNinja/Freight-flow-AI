import base64
import io
from collections import OrderedDict
from typing import List, Optional

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from schemas import BillConfig, DCRowInput


def _prepare_pdf_logo(logo_base64: Optional[str]) -> Optional[RLImage]:
    if not logo_base64:
        return None
    try:
        raw = logo_base64.split(",", 1)[1] if "," in logo_base64 else logo_base64
        img_bytes = base64.b64decode(raw)
        with PILImage.open(io.BytesIO(img_bytes)) as im:
            bg = PILImage.new("RGB", im.size, (255, 255, 255))
            if im.mode in ("RGBA", "LA"):
                bg.paste(im, mask=im.split()[-1])
            else:
                bg.paste(im.convert("RGB"))
            w, h = bg.size
            max_w, max_h = 120, 46
            scale = min(max_w / max(w, 1), max_h / max(h, 1))
            out = io.BytesIO()
            bg.save(out, format="PNG")
            out.seek(0)
            return RLImage(out, width=w * scale, height=h * scale)
    except Exception:
        return None


def _fmt_num(val: float, decimals: int = 2) -> str:
    return f"{val:,.{decimals}f}"


def generate_pdf_invoice(config: BillConfig, rows: List[DCRowInput]) -> bytes:
    """Generates a branded landscape A4 Freight & SRB Tax PDF Invoice."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=10 * mm,
        bottomMargin=12 * mm,
        title=f"Freight Invoice - {config.client_name}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TransporterTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "TransporterSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#475569"),
    )
    right_meta_style = ParagraphStyle(
        "RightMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        alignment=2,
        textColor=colors.HexColor("#1E293B"),
    )
    section_heading = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading3"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=6,
        spaceAfter=4,
    )

    elements = []
    logo_flowable = _prepare_pdf_logo(config.logo_base64)

    left_brand = [
        Paragraph(config.transporter_name.upper(), title_style),
        Paragraph(config.transporter_subtitle, sub_style),
        Spacer(1, 4),
        Paragraph(f"<b>BILL TO:</b> {config.client_name}", sub_style),
    ]

    tax_pct = float(config.tax_percentage)
    tax_label = f"{int(tax_pct)}%" if tax_pct.is_integer() else f"{tax_pct:g}%"

    right_meta = [
        Paragraph("<b>FREIGHT &amp; SRB SALES TAX INVOICE</b>", right_meta_style),
        Paragraph(f"<b>Billing Period:</b> {config.start_date} to {config.end_date}", right_meta_style),
        Paragraph(f"<b>SRB Tax Rate:</b> {tax_label} &nbsp;|&nbsp; <b>Total DCs:</b> {len(rows)}", right_meta_style),
        Paragraph(f"<b>Plan Tier:</b> {config.plan_tier.upper()}", right_meta_style),
    ]

    if logo_flowable:
        header_tbl = Table(
            [[logo_flowable, left_brand, right_meta]],
            colWidths=[42 * mm, 138 * mm, 93 * mm],
        )
    else:
        header_tbl = Table(
            [[left_brand, right_meta]],
            colWidths=[180 * mm, 93 * mm],
        )

    header_tbl.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LINEBELOW", (0, 0), (-1, 0), 1.2, colors.HexColor("#0F172A")),
            ]
        )
    )
    elements.append(header_tbl)
    elements.append(Spacer(1, 5 * mm))

    # Main Chronological DC Ledger Table
    sorted_rows = sorted(rows, key=lambda item: (item.date or "", item.dc_no or ""))
    table_data = [
        [
            "S.#",
            "Date",
            "Truck #",
            "Location",
            "D.C #",
            "Item / Size",
            "Pkg Qty",
            "Weight (kg)",
            "Rate",
            "Freight (Rs)",
            f"SRB {tax_label}",
            "Total (Rs)",
        ]
    ]

    total_qty = 0
    total_weight = 0.0
    total_freight = 0.0
    total_tax = 0.0
    sub_total = 0.0

    grouped_trucks = OrderedDict()

    for idx, r in enumerate(sorted_rows, start=1):
        wt = float(r.weight or 0.0)
        rt = float(r.rate or 0.0)
        qty = int(r.pkg_qty or 0)
        freight = wt * rt
        tax_amt = freight * (tax_pct / 100.0)
        row_total = freight + tax_amt

        total_qty += qty
        total_weight += wt
        total_freight += freight
        total_tax += tax_amt
        sub_total += row_total

        t_key = (r.truck_no or "UNASSIGNED").strip().upper()
        if t_key not in grouped_trucks:
            grouped_trucks[t_key] = {"trips": 0, "weight": 0.0, "freight": 0.0, "tax": 0.0, "total": 0.0}
        grouped_trucks[t_key]["trips"] += 1
        grouped_trucks[t_key]["weight"] += wt
        grouped_trucks[t_key]["freight"] += freight
        grouped_trucks[t_key]["tax"] += tax_amt
        grouped_trucks[t_key]["total"] += row_total

        table_data.append(
            [
                str(idx),
                r.date,
                t_key,
                (r.location or "").upper(),
                str(r.dc_no),
                (r.item_size or "").upper(),
                f"{qty:,}",
                _fmt_num(wt, 1),
                f"{rt:.3f}",
                _fmt_num(freight),
                _fmt_num(tax_amt),
                _fmt_num(row_total),
            ]
        )

    table_data.append(
        [
            "",
            "",
            "",
            "",
            "",
            "SUB-TOTAL",
            f"{total_qty:,}",
            _fmt_num(total_weight, 1),
            "—",
            _fmt_num(total_freight),
            _fmt_num(total_tax),
            _fmt_num(sub_total),
        ]
    )

    col_widths = [
        10 * mm,
        21 * mm,
        22 * mm,
        25 * mm,
        22 * mm,
        25 * mm,
        17 * mm,
        25 * mm,
        16 * mm,
        30 * mm,
        27 * mm,
        33 * mm,
    ]

    ledger_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    ts = [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 8),
        ("ALIGN", (0, 0), (-1, 0), "CENTER"),
        ("FONTNAME", (0, 1), (-1, -2), "Helvetica"),
        ("FONTSIZE", (0, 1), (-1, -2), 8),
        ("ALIGN", (0, 1), (2, -2), "CENTER"),
        ("ALIGN", (4, 1), (5, -2), "CENTER"),
        ("ALIGN", (6, 1), (-1, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#E2E8F0")),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, -1), (-1, -1), 8.5),
    ]
    for r_i in range(1, len(table_data) - 1):
        if r_i % 2 == 0:
            ts.append(("BACKGROUND", (0, r_i), (-1, r_i), colors.HexColor("#F8FAFC")))
    ledger_table.setStyle(TableStyle(ts))
    elements.append(ledger_table)
    elements.append(Spacer(1, 5 * mm))

    # Bottom Section: Left = Truck-wise Summary (Pro/Enterprise) | Right = Financial Settlement Summary
    include_fuel = config.plan_tier in ("pro", "enterprise")
    adv_fuel = float(config.advance_fuel or 0.0) if include_fuel else 0.0
    adv_fuel_tax = adv_fuel * (tax_pct / 100.0)
    total_fuel_deduction = adv_fuel + adv_fuel_tax
    grand_total = sub_total - total_fuel_deduction

    summary_rows = [
        ["Gross Freight Amount", f"PKR {_fmt_num(total_freight)}"],
        [f"Add: SRB Sales Tax ({tax_label})", f"PKR {_fmt_num(total_tax)}"],
        ["Sub-Total Invoice Amount", f"PKR {_fmt_num(sub_total)}"],
    ]
    if include_fuel:
        summary_rows.extend(
            [
                ["Less: Advance Fuel Principal", f"- PKR {_fmt_num(adv_fuel)}"],
                [f"Less: Advance Fuel Tax ({tax_label})", f"- PKR {_fmt_num(adv_fuel_tax)}"],
                ["Total Advance Fuel Deduction", f"- PKR {_fmt_num(total_fuel_deduction)}"],
            ]
        )
    summary_rows.append(["GRAND TOTAL PAYABLE", f"PKR {_fmt_num(grand_total)}"])

    fin_table = Table(summary_rows, colWidths=[62 * mm, 48 * mm])
    fin_style = [
        ("FONTNAME", (0, 0), (-1, -2), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -2), 8.5),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("FONTNAME", (0, 2), (-1, 2), "Helvetica-Bold"),
        ("BACKGROUND", (0, 2), (-1, 2), colors.HexColor("#F1F5F9")),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#064E3B")),
        ("TEXTCOLOR", (0, -1), (-1, -1), colors.white),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, -1), (-1, -1), 9.5),
    ]
    if include_fuel:
        fin_style.append(("TEXTCOLOR", (0, 3), (-1, 5), colors.HexColor("#991B1B")))
        fin_style.append(("BACKGROUND", (0, 5), (-1, 5), colors.HexColor("#FEF2F2")))
        fin_style.append(("FONTNAME", (0, 5), (-1, 5), "Helvetica-Bold"))
    fin_table.setStyle(TableStyle(fin_style))

    if config.plan_tier in ("pro", "enterprise") and grouped_trucks:
        truck_tbl_data = [["Truck #", "Trips", "Weight (kg)", "Freight (Rs)", f"SRB {tax_label}", "Truck Total"]]
        for t_no, agg in grouped_trucks.items():
            truck_tbl_data.append(
                [
                    t_no,
                    str(agg["trips"]),
                    _fmt_num(agg["weight"], 1),
                    _fmt_num(agg["freight"]),
                    _fmt_num(agg["tax"]),
                    _fmt_num(agg["total"]),
                ]
            )
        truck_tbl = Table(
            truck_tbl_data,
            colWidths=[25 * mm, 14 * mm, 26 * mm, 29 * mm, 26 * mm, 32 * mm],
        )
        truck_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("ALIGN", (0, 0), (1, -1), "CENTER"),
                    ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
                ]
            )
        )
        left_box = [Paragraph("Truck-Wise Fleet Breakdown", section_heading), truck_tbl]
    else:
        left_box = [
            Paragraph(
                "<i>Starter Plan: Single Consolidated TOTAL View. Upgrade to Pro Fleet for Truck-Wise Breakdown &amp; Fuel Deductions.</i>",
                sub_style,
            )
        ]

    right_box = [Paragraph("Settlement Summary", section_heading), fin_table]
    bottom_split = Table([[left_box, right_box]], colWidths=[160 * mm, 113 * mm])
    bottom_split.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    elements.append(bottom_split)

    elements.append(Spacer(1, 8 * mm))
    sig_tbl = Table(
        [
            [
                "____________________________________\nPrepared By: Fleet Billing Manager",
                "____________________________________\nClient Verification & Accounts Stamp",
            ]
        ],
        colWidths=[136 * mm, 137 * mm],
    )
    sig_tbl.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#475569")),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
            ]
        )
    )
    elements.append(sig_tbl)

    doc.build(elements)
    return buffer.getvalue()

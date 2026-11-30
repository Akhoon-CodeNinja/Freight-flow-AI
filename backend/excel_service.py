import base64
import io
import re
from collections import OrderedDict
from typing import List, Optional

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from PIL import Image as PILImage

from schemas import BillConfig, DCRowInput

HEADER_ROW = 14
DATA_START_ROW = 15


def _format_tax_num(tax_pct: float) -> str:
    if float(tax_pct).is_integer():
        return str(int(tax_pct))
    return f"{tax_pct:g}"


def _decode_logo_bytes(logo_base64: Optional[str]) -> Optional[bytes]:
    if not logo_base64:
        return None
    try:
        raw = logo_base64.split(",", 1)[1] if "," in logo_base64 else logo_base64
        img_bytes = base64.b64decode(raw)
        with PILImage.open(io.BytesIO(img_bytes)) as im:
            im = im.convert("RGBA")
            im.thumbnail((220, 80), PILImage.Resampling.LANCZOS)
            out = io.BytesIO()
            im.save(out, format="PNG")
            return out.getvalue()
    except Exception:
        return None


def _sanitize_sheet_title(raw_title: str, existing: set) -> str:
    cleaned = re.sub(r"[:\\/?*\[\]]", "-", (raw_title or "TRUCK").strip().upper())
    cleaned = cleaned[:28] or "TRUCK"
    candidate = cleaned
    idx = 2
    while candidate in existing:
        candidate = f"{cleaned[:24]}-{idx}"
        idx += 1
    existing.add(candidate)
    return candidate


def _populate_ledger_sheet(
    ws,
    config: BillConfig,
    rows: List[DCRowInput],
    sheet_subtitle: str,
    include_fuel_deduction: bool,
    logo_png_bytes: Optional[bytes],
) -> None:
    navy_fill = PatternFill("solid", fgColor="0F172A")
    slate_sub_fill = PatternFill("solid", fgColor="F1F5F9")
    zebra_fill = PatternFill("solid", fgColor="F8FAFC")
    total_fill = PatternFill("solid", fgColor="E2E8F0")
    fuel_fill = PatternFill("solid", fgColor="FEF2F2")
    grand_fill = PatternFill("solid", fgColor="064E3B")

    thin_side = Side(border_style="thin", color="CBD5E1")
    double_bottom = Side(border_style="double", color="0F172A")
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
    summary_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=double_bottom)

    ws.views.sheetView[0].showGridLines = True

    # Logo placement (Cols A-B, Rows 2-5) if uploaded
    title_start_col = "C" if logo_png_bytes else "A"
    if logo_png_bytes:
        xl_img = XLImage(io.BytesIO(logo_png_bytes))
        ws.add_image(xl_img, "A2")

    # Top Branded Company & Client Bill Header (Rows 2 to 12)
    ws.merge_cells(f"{title_start_col}2:L2")
    ws[f"{title_start_col}2"] = config.transporter_name.upper()
    ws[f"{title_start_col}2"].font = Font(name="Calibri", size=16, bold=True, color="0F172A")
    ws[f"{title_start_col}2"].alignment = Alignment(vertical="center")
    ws.row_dimensions[2].height = 24

    ws.merge_cells(f"{title_start_col}3:L3")
    ws[f"{title_start_col}3"] = config.transporter_subtitle
    ws[f"{title_start_col}3"].font = Font(name="Calibri", size=10, italic=True, color="475569")

    ws.merge_cells("A6:G6")
    ws["A6"] = f"CLIENT / M/S: {config.client_name}"
    ws["A6"].font = Font(name="Calibri", size=11, bold=True, color="0F172A")

    ws.merge_cells("H6:L6")
    ws["H6"] = f"Bill From {config.start_date} to {config.end_date}"
    ws["H6"].font = Font(name="Calibri", size=11, bold=True, color="1E3A8A")
    ws["H6"].alignment = Alignment(horizontal="right", vertical="center")

    ws.merge_cells("A7:G7")
    ws["A7"] = sheet_subtitle
    ws["A7"].font = Font(name="Calibri", size=10, bold=True, color="334155")

    tax_str = _format_tax_num(config.tax_percentage)
    ws.merge_cells("H7:L7")
    ws["H7"] = f"SRB Sales Tax Rate: {tax_str}%  |  Currency: PKR (Rs.)"
    ws["H7"].font = Font(name="Calibri", size=10, color="475569")
    ws["H7"].alignment = Alignment(horizontal="right", vertical="center")

    for col_idx in range(1, 13):
        for r_idx in (6, 7):
            c = ws.cell(row=r_idx, column=col_idx)
            c.fill = slate_sub_fill

    ws.merge_cells("A9:L12")
    ws["A9"] = (
        "STATEMENT OF FREIGHT & DELIVERY CHALLAN LEDGER — "
        "All Freight, SRB Tax, Sub-Total, Fuel Deduction, and Grand Total cells contain live Excel formulas."
    )
    ws["A9"].font = Font(name="Calibri", size=9, italic=True, color="64748B")
    ws["A9"].alignment = Alignment(vertical="center")

    # Row 14: Table Column Headers (matching exact H=Weight, I=Rate, J=Freight, K=SRB Tax, L=TOTAL coordinates)
    headers = [
        "S.#",
        "Date",
        "Truck #",
        "Location",
        "D.C#",
        "Item type/Size",
        "Pakg Qty",
        "Weight",
        "Rate",
        "Freight in Rs",
        f"SRB TAX {tax_str}%",
        "TOTAL",
    ]

    ws.row_dimensions[HEADER_ROW].height = 26
    for col_idx, text in enumerate(headers, start=1):
        cell = ws.cell(row=HEADER_ROW, column=col_idx, value=text)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = navy_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = cell_border

    # Row 15+: Chronological Data Rows with Live Formulas
    sorted_rows = sorted(rows, key=lambda item: (item.date or "", item.dc_no or ""))
    for idx, item in enumerate(sorted_rows):
        r = DATA_START_ROW + idx
        ws.row_dimensions[r].height = 20

        ws.cell(row=r, column=1, value=idx + 1).alignment = Alignment(horizontal="center", vertical="center")
        ws.cell(row=r, column=2, value=item.date).alignment = Alignment(horizontal="center", vertical="center")
        ws.cell(row=r, column=3, value=item.truck_no.upper()).alignment = Alignment(horizontal="center", vertical="center")
        ws.cell(row=r, column=4, value=item.location.upper()).alignment = Alignment(horizontal="left", vertical="center")
        ws.cell(row=r, column=5, value=str(item.dc_no)).alignment = Alignment(horizontal="center", vertical="center")
        ws.cell(row=r, column=6, value=item.item_size.upper()).alignment = Alignment(horizontal="center", vertical="center")

        c_qty = ws.cell(row=r, column=7, value=int(item.pkg_qty))
        c_qty.number_format = "#,##0"
        c_qty.alignment = Alignment(horizontal="right", vertical="center")

        c_wt = ws.cell(row=r, column=8, value=float(item.weight))
        c_wt.number_format = "#,##0.00"
        c_wt.alignment = Alignment(horizontal="right", vertical="center")

        c_rate = ws.cell(row=r, column=9, value=float(item.rate))
        c_rate.number_format = "0.000"
        c_rate.alignment = Alignment(horizontal="right", vertical="center")

        # Exact live Excel formulas requested in specification:
        # Row 15 -> =H15*I15 , =J15/100*15 , =SUM(J15:K15)
        c_freight = ws.cell(row=r, column=10, value=f"=H{r}*I{r}")
        c_freight.number_format = "#,##0.00"
        c_freight.alignment = Alignment(horizontal="right", vertical="center")

        c_tax = ws.cell(row=r, column=11, value=f"=J{r}/100*{tax_str}")
        c_tax.number_format = "#,##0.00"
        c_tax.alignment = Alignment(horizontal="right", vertical="center")

        c_total = ws.cell(row=r, column=12, value=f"=SUM(J{r}:K{r})")
        c_total.number_format = "#,##0.00"
        c_total.font = Font(name="Calibri", size=10, bold=True, color="0F172A")
        c_total.alignment = Alignment(horizontal="right", vertical="center")

        for col_idx in range(1, 13):
            cell = ws.cell(row=r, column=col_idx)
            cell.border = cell_border
            if idx % 2 == 1:
                cell.fill = zebra_fill
            if col_idx < 12:
                cell.font = Font(name="Calibri", size=10, color="1E293B")

    end_row = DATA_START_ROW + max(len(sorted_rows) - 1, 0)
    if not sorted_rows:
        # Empty placeholder row so SUM formulas stay valid
        for col_idx in range(1, 13):
            ws.cell(row=DATA_START_ROW, column=col_idx, value=0 if col_idx >= 7 else "").border = cell_border

    # Summary Row 1: TOTAL
    total_row = end_row + 1
    ws.row_dimensions[total_row].height = 24
    ws.merge_cells(f"A{total_row}:F{total_row}")
    ws[f"A{total_row}"] = "TOTAL"
    ws[f"A{total_row}"].alignment = Alignment(horizontal="right", vertical="center")

    ws[f"G{total_row}"] = f"=SUM(G{DATA_START_ROW}:G{end_row})"
    ws[f"G{total_row}"].number_format = "#,##0"

    ws[f"H{total_row}"] = f"=SUM(H{DATA_START_ROW}:H{end_row})"
    ws[f"H{total_row}"].number_format = "#,##0.00"

    ws[f"I{total_row}"] = ""

    ws[f"J{total_row}"] = f"=SUM(J{DATA_START_ROW}:J{end_row})"
    ws[f"J{total_row}"].number_format = "#,##0.00"

    ws[f"K{total_row}"] = f"=SUM(K{DATA_START_ROW}:K{end_row})"
    ws[f"K{total_row}"].number_format = "#,##0.00"

    ws[f"L{total_row}"] = f"=SUM(L{DATA_START_ROW}:L{end_row})"
    ws[f"L{total_row}"].number_format = "#,##0.00"

    for col_idx in range(1, 13):
        c = ws.cell(row=total_row, column=col_idx)
        c.fill = total_fill
        c.border = summary_border
        c.font = Font(name="Calibri", size=10, bold=True, color="0F172A")
        if col_idx >= 7:
            c.alignment = Alignment(horizontal="right", vertical="center")

    if include_fuel_deduction:
        # Summary Row 2: ADVANCE FUEL AMOUNT + 15% TAX = TOTAL FUEL DEDUCTION
        fuel_row = total_row + 1
        ws.row_dimensions[fuel_row].height = 23
        ws.merge_cells(f"A{fuel_row}:I{fuel_row}")
        ws[f"A{fuel_row}"] = f"ADVANCE FUEL AMOUNT (LESS ADVANCE FUEL + {tax_str}% SRB TAX)"
        ws[f"A{fuel_row}"].alignment = Alignment(horizontal="right", vertical="center")

        ws[f"J{fuel_row}"] = float(config.advance_fuel or 0.0)
        ws[f"J{fuel_row}"].number_format = "#,##0.00"

        ws[f"K{fuel_row}"] = f"=J{fuel_row}/100*{tax_str}"
        ws[f"K{fuel_row}"].number_format = "#,##0.00"

        ws[f"L{fuel_row}"] = f"=SUM(J{fuel_row}:K{fuel_row})"
        ws[f"L{fuel_row}"].number_format = "#,##0.00"

        for col_idx in range(1, 13):
            c = ws.cell(row=fuel_row, column=col_idx)
            c.fill = fuel_fill
            c.border = cell_border
            c.font = Font(name="Calibri", size=10, bold=True, color="991B1B")
            if col_idx >= 10:
                c.alignment = Alignment(horizontal="right", vertical="center")

        # Summary Row 3: GRAND TOTAL AMOUNT
        grand_row = total_row + 2
        ws.row_dimensions[grand_row].height = 28
        ws.merge_cells(f"A{grand_row}:K{grand_row}")
        ws[f"A{grand_row}"] = "GRAND TOTAL AMOUNT PAYABLE (PKR)"
        ws[f"A{grand_row}"].alignment = Alignment(horizontal="right", vertical="center")

        ws[f"L{grand_row}"] = f"=L{total_row}-L{fuel_row}"
        ws[f"L{grand_row}"].number_format = "#,##0.00"
        ws[f"L{grand_row}"].alignment = Alignment(horizontal="right", vertical="center")

        for col_idx in range(1, 13):
            c = ws.cell(row=grand_row, column=col_idx)
            c.fill = grand_fill
            c.border = summary_border
            c.font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")

    # Set crisp column widths
    col_widths = {
        1: 6,
        2: 13,
        3: 14,
        4: 16,
        5: 14,
        6: 16,
        7: 11,
        8: 14,
        9: 10,
        10: 16,
        11: 15,
        12: 18,
    }
    for col_idx, width in col_widths.items():
        ws.column_dimensions[get_column_letter(col_idx)].width = width


def generate_excel_workbook(config: BillConfig, rows: List[DCRowInput]) -> bytes:
    """Builds a multi-sheet .xlsx workbook with TOTAL + per-Truck sheets and live Excel formulas."""
    wb = Workbook()
    logo_png = _decode_logo_bytes(config.logo_base64)
    used_titles = {"TOTAL"}

    # 1. Master TOTAL Sheet
    ws_total = wb.active
    ws_total.title = "TOTAL"
    ws_total.sheet_properties.tabColor = "0F172A"
    _populate_ledger_sheet(
        ws=ws_total,
        config=config,
        rows=rows,
        sheet_subtitle=f"Master Consolidated Ledger ({len(rows)} Delivery Challans)",
        include_fuel_deduction=True,
        logo_png_bytes=logo_png,
    )

    # 2. Individual Truck Sheets (grouped automatically by unique Truck #)
    grouped: "OrderedDict[str, List[DCRowInput]]" = OrderedDict()
    for row in sorted(rows, key=lambda item: (item.date or "", item.dc_no or "")):
        truck_key = (row.truck_no or "UNASSIGNED").strip().upper()
        grouped.setdefault(truck_key, []).append(row)

    tab_palette = ["1D4ED8", "047857", "B45309", "6D28D9", "BE123C", "0E7490"]
    for idx, (truck_no, truck_rows) in enumerate(grouped.items()):
        sheet_name = _sanitize_sheet_title(truck_no, used_titles)
        ws_truck = wb.create_sheet(title=sheet_name)
        ws_truck.sheet_properties.tabColor = tab_palette[idx % len(tab_palette)]
        _populate_ledger_sheet(
            ws=ws_truck,
            config=config,
            rows=truck_rows,
            sheet_subtitle=f"Dedicated Vehicle Statement — Truck # {truck_no} ({len(truck_rows)} Trips)",
            include_fuel_deduction=False,
            logo_png_bytes=logo_png,
        )

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()

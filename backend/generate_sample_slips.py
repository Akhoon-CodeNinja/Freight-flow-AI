"""Generates synthetic, safe Delivery Challan (DC) images + sample company logo in ../sample_dcs/."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(__file__).resolve().parent.parent / "sample_dcs"


def _load_font(size: int, bold: bool = False):
    candidates = (
        ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/calibrib.ttf"]
        if bold
        else ["C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/calibri.ttf"]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def create_sample_logo():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGBA", (360, 120), (15, 23, 42, 255))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([(6, 6), (354, 114)], radius=14, outline=(59, 130, 246, 255), width=3)
    f_big = _load_font(28, bold=True)
    f_sub = _load_font(14, bold=False)
    draw.text((24, 28), "ABASIN FLEET", fill=(255, 255, 255, 255), font=f_big)
    draw.text((24, 68), "LOGISTICS & INDUSTRIAL CARRIERS", fill=(147, 197, 253, 255), font=f_sub)
    img.save(OUT_DIR / "abasin_fleet_logo.png")


def create_dc_slip(filename: str, dc_no: str, date_str: str, truck_no: str, location: str, item_size: str, pkg_qty: int, weight_kg: int):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (900, 620), (252, 251, 247))
    draw = ImageDraw.Draw(img)

    f_title = _load_font(26, bold=True)
    f_sub = _load_font(15, bold=False)
    f_lbl = _load_font(16, bold=True)
    f_val = _load_font(18, bold=False)
    f_val_b = _load_font(19, bold=True)

    # Outer border
    draw.rectangle([(24, 24), (876, 596)], outline=(30, 41, 59), width=3)
    draw.rectangle([(24, 24), (876, 118)], fill=(15, 23, 42))

    draw.text((44, 42), "INDUS PORCELAIN & BUILDING MATERIALS LTD.", fill=(255, 255, 255), font=f_title)
    draw.text((44, 80), "SYNTHETIC DEMO DELIVERY CHALLAN / GATE DISPATCH PASS (NO REAL PII)", fill=(148, 163, 184), font=f_sub)

    # Metadata Grid
    draw.rectangle([(44, 140), (856, 270)], outline=(100, 116, 139), width=2)
    draw.line([(450, 140), (450, 270)], fill=(100, 116, 139), width=2)
    draw.line([(44, 205), (856, 205)], fill=(100, 116, 139), width=1)

    draw.text((60, 158), "D.C #:", fill=(71, 85, 105), font=f_lbl)
    draw.text((185, 156), dc_no, fill=(185, 28, 28), font=f_val_b)

    draw.text((470, 158), "Dispatch Date:", fill=(71, 85, 105), font=f_lbl)
    draw.text((625, 156), date_str, fill=(15, 23, 42), font=f_val_b)

    draw.text((60, 222), "Truck / Vehicle #:", fill=(71, 85, 105), font=f_lbl)
    draw.text((230, 220), truck_no, fill=(15, 23, 42), font=f_val_b)

    draw.text((470, 222), "Destination:", fill=(71, 85, 105), font=f_lbl)
    draw.text((625, 220), location, fill=(15, 23, 42), font=f_val_b)

    # Line Item Table
    draw.rectangle([(44, 300), (856, 460)], outline=(30, 41, 59), width=2)
    draw.rectangle([(44, 300), (856, 350)], fill=(226, 232, 240), outline=(30, 41, 59), width=2)

    cols = [44, 130, 480, 660, 856]
    for x in cols[1:-1]:
        draw.line([(x, 300), (x, 460)], fill=(30, 41, 59), width=1)

    draw.text((62, 316), "S.#", fill=(15, 23, 42), font=f_lbl)
    draw.text((155, 316), "Item Type / Size", fill=(15, 23, 42), font=f_lbl)
    draw.text((505, 316), "Pakg Qty", fill=(15, 23, 42), font=f_lbl)
    draw.text((685, 316), "Gross Weight (kg)", fill=(15, 23, 42), font=f_lbl)

    draw.text((70, 385), "1", fill=(15, 23, 42), font=f_val)
    draw.text((155, 385), item_size, fill=(15, 23, 42), font=f_val_b)
    draw.text((525, 385), f"{pkg_qty}", fill=(15, 23, 42), font=f_val_b)
    draw.text((695, 385), f"{weight_kg:.1f} kg", fill=(15, 23, 42), font=f_val_b)

    draw.text((44, 515), "Carrier: Abasin Fleet & Logistics Enterprises", fill=(71, 85, 105), font=f_sub)
    draw.text((590, 515), "Gate Stamp: VERIFIED DISPATCH", fill=(22, 101, 52), font=f_lbl)

    img.save(OUT_DIR / filename)


if __name__ == "__main__":
    create_sample_logo()
    create_dc_slip(
        filename="DC_80057105_KSS-1544.png",
        dc_no="80057105",
        date_str="2026-09-04",
        truck_no="KSS-1544",
        location="KARACHI",
        item_size="24*24",
        pkg_qty=1120,
        weight_kg=31360,
    )
    create_dc_slip(
        filename="DC_80057118_AACT-012.png",
        dc_no="80057118",
        date_str="2026-09-11",
        truck_no="AACT-012",
        location="HYDERABAD",
        item_size="DRY BOND",
        pkg_qty=1500,
        weight_kg=30000,
    )
    create_dc_slip(
        filename="DC_80057132_JV-6643.png",
        dc_no="80057132",
        date_str="2026-09-19",
        truck_no="JV-6643",
        location="KARACHI",
        item_size="16*32",
        pkg_qty=840,
        weight_kg=29400,
    )
    print(f"Generated synthetic sample DCs and logo in: {OUT_DIR}")

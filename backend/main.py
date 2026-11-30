import os
import re
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from excel_service import generate_excel_workbook
from gemini_service import extract_dc_from_image, is_api_key_configured
from pdf_service import generate_pdf_invoice
from sample_data import SAMPLE_BILL_CONFIG, SAMPLE_DC_ROWS
from schemas import ExportRequest, ExtractedDC

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")

app = FastAPI(
    title="FreightFlow AI API",
    description="Automated Freight & Logistics Billing SaaS powered by Google Gemini 2.5 Flash Vision",
    version="1.0.0",
)

cors_origins_raw = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
)
allowed_origins = [origin.strip() for origin in cors_origins_raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
}


@app.get("/api/health")
async def health_check():
    """Returns backend health and boolean status of Gemini configuration (never exposes the key)."""
    return {
        "status": "ok",
        "service": "FreightFlow AI Backend",
        "gemini_configured": is_api_key_configured(),
        "model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash"),
    }


@app.get("/api/sample-dcs")
async def get_sample_dcs():
    """Returns 8 synthetic anonymized sample DC rows across 3 trucks for Instant Demo Mode."""
    return {
        "config": SAMPLE_BILL_CONFIG,
        "rows": SAMPLE_DC_ROWS,
    }


@app.post("/api/extract-dc", response_model=ExtractedDC)
async def extract_dc_endpoint(file: UploadFile = File(...)):
    """Extracts structured DC fields from an uploaded challan image using Gemini 2.5 Flash Vision."""
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{content_type}'. Please upload a PNG, JPG, WEBP, or PDF slip.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(image_bytes) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 15 MB limit. Please upload a smaller image.")

    mime = "image/jpeg" if content_type == "image/jpg" else content_type
    return await extract_dc_from_image(image_bytes=image_bytes, mime_type=mime)


@app.post("/api/export/excel")
async def export_excel_endpoint(payload: ExportRequest):
    """Generates a multi-sheet .xlsx workbook with TOTAL + per-truck tabs and live Excel formulas."""
    if payload.config.plan_tier == "starter":
        raise HTTPException(
            status_code=403,
            detail="Multi-sheet Excel export with live formulas is locked on the Starter plan. Upgrade to Pro Fleet or Enterprise.",
        )
    if not payload.rows:
        raise HTTPException(status_code=400, detail="Add at least one Delivery Challan row before exporting.")

    xlsx_bytes = generate_excel_workbook(config=payload.config, rows=payload.rows)
    safe_client = re.sub(r"[^A-Za-z0-9_-]+", "_", payload.config.client_name)[:30].strip("_") or "Invoice"
    filename = f"FreightFlow_{safe_client}_{payload.config.start_date}_to_{payload.config.end_date}.xlsx"

    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/export/pdf")
async def export_pdf_endpoint(payload: ExportRequest):
    """Generates a branded landscape A4 Freight & SRB Tax PDF Invoice."""
    if not payload.rows:
        raise HTTPException(status_code=400, detail="Add at least one Delivery Challan row before exporting.")

    pdf_bytes = generate_pdf_invoice(config=payload.config, rows=payload.rows)
    safe_client = re.sub(r"[^A-Za-z0-9_-]+", "_", payload.config.client_name)[:30].strip("_") or "Invoice"
    filename = f"FreightFlow_{safe_client}_{payload.config.start_date}_to_{payload.config.end_date}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

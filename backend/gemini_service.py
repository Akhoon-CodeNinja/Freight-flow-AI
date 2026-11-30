import json
import logging
import os
import re
from pathlib import Path
from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai
from google.genai import types
from google.genai.errors import APIError

from schemas import ExtractedDC

logger = logging.getLogger("freightflow.gemini")

# Strictly load backend/.env without ever exposing the key
ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

PRIMARY_GEMINI_MODEL = "gemini-3.5-flash"
FALLBACK_GEMINI_MODELS = [
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
]

EXTRACTION_PROMPT = """You are an expert Pakistani logistics & freight billing OCR assistant.
Analyze this Delivery Challan (DC) / Gate Pass / Bilty slip image or PDF and extract the exact fields into JSON.

Extraction Rules:
1. `date`: Convert the challan dispatch/issue date to strict `YYYY-MM-DD` format (e.g., `02-09-2026` or `02/Sep/26` -> `2026-09-02`). If year is 2 digits, assume `20xx`.
2. `truck_no`: Extract the vehicle / truck / trailer registration number in clean UPPERCASE with a hyphen between letters and digits (e.g., `KSS-1544`, `AACT-012`, `JV-6643`, `TKA-889`).
3. `location`: Extract destination city or delivery site in UPPERCASE (e.g., `KARACHI`, `HYDERABAD`, `LAHORE`, `PESHAWAR`, `SUKKUR`).
4. `dc_no`: Extract the Delivery Challan / D.C # / Document number as a clean string without labels (e.g., `80056142`).
5. `item_size`: Extract the primary product type or tile dimension (e.g., `24*24`, `16*32`, `12*24`, `9*36`, `9*18`, `10*20`, `8*12`, `6*37`, `DRY BOND`, `GROUT`, `OPC CEMENT`). Normalize `x` between dimensions to `*` (e.g., `24x24` -> `24*24`). If multiple lines exist, summarize the main item size or join with `/`.
6. `pkg_qty`: Total quantity of packages/boxes/bags/cartons as an integer (sum line items if multiple rows appear on one DC).
7. `weight`: Total gross/net shipment weight in kilograms (kg) as a float. If stated in Metric Tons (MT / Tons), multiply by 1000 to convert to kg (e.g., `10 MT` -> `10000.0`). Sum line item weights if multiple rows appear on the same DC.
"""


def _normalize_truck_no(raw: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9-]", "", (raw or "").upper().strip())
    match = re.match(r"^([A-Z]+)-?(\d+[A-Z]?)$", cleaned)
    if match:
        return f"{match.group(1)}-{match.group(2)}"
    return cleaned or "UNKNOWN-000"


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _build_candidate_models(client: genai.Client | None = None) -> list[str]:
    configured = os.getenv("GEMINI_MODEL", PRIMARY_GEMINI_MODEL).strip() or PRIMARY_GEMINI_MODEL
    ordered: list[str] = []
    for candidate in [configured, *FALLBACK_GEMINI_MODELS]:
        if candidate and candidate not in ordered:
            ordered.append(candidate)

    # Dynamic discovery fallback so retired model IDs never block extraction
    if client is not None:
        try:
            for m in client.models.list():
                name = (m.name or "").replace("models/", "")
                low = name.lower()
                if (
                    "gemini" in low
                    and "flash" in low
                    and "image" not in low
                    and "embedding" not in low
                    and name not in ordered
                ):
                    ordered.append(name)
        except Exception:
            pass
    return ordered


def is_api_key_configured() -> bool:
    load_dotenv(dotenv_path=ENV_PATH, override=True)
    key = os.getenv("GEMINI_API_KEY", "").strip()
    return bool(key and key != "your_gemini_api_key_here")


async def extract_dc_from_image(image_bytes: bytes, mime_type: str) -> ExtractedDC:
    """Calls Gemini 2.5 Flash Vision with automatic active-model fallback via `google-genai`."""
    load_dotenv(dotenv_path=ENV_PATH, override=True)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=503,
            detail=(
                "Gemini API key is not configured yet. Add GEMINI_API_KEY to backend/.env, "
                "or click 'Load 8 Sample DCs' for Instant Demo Mode."
            ),
        )

    client = genai.Client(api_key=api_key)
    candidates = _build_candidate_models()
    file_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
    gen_config = types.GenerateContentConfig(
        temperature=0.0,
        response_mime_type="application/json",
        response_schema=ExtractedDC,
    )

    tried: set[str] = set()
    idx = 0
    discovered_dynamically = False

    while idx < len(candidates):
        model_id = candidates[idx]
        idx += 1
        if model_id in tried:
            continue
        tried.add(model_id)

        try:
            response = client.models.generate_content(
                model=model_id,
                contents=[file_part, EXTRACTION_PROMPT],
                config=gen_config,
            )

            extracted: ExtractedDC | None = None
            if getattr(response, "parsed", None) is not None and isinstance(
                response.parsed, ExtractedDC
            ):
                extracted = response.parsed
            elif response and response.text:
                parsed_dict = json.loads(_strip_json_fences(response.text))
                extracted = ExtractedDC(**parsed_dict)

            if extracted is None:
                raise HTTPException(
                    status_code=502,
                    detail="Gemini Vision returned an empty response. Please retry with a clearer DC photo.",
                )

            extracted.truck_no = _normalize_truck_no(extracted.truck_no)
            extracted.location = (extracted.location or "KARACHI").strip().upper()
            extracted.dc_no = str(extracted.dc_no or "").strip()
            extracted.item_size = (extracted.item_size or "STANDARD").strip().upper()
            return extracted

        except HTTPException:
            raise
        except APIError as exc:
            status = getattr(exc, "code", None) or getattr(exc, "status_code", None) or 502
            is_not_found = status == 404 or "NOT_FOUND" in str(exc).upper() or "404" in str(exc)

            if is_not_found:
                if idx >= len(candidates) and not discovered_dynamically:
                    discovered_dynamically = True
                    for dyn in _build_candidate_models(client=client):
                        if dyn not in candidates:
                            candidates.append(dyn)
                if idx < len(candidates):
                    logger.warning(
                        "Model '%s' returned 404; falling back to '%s'",
                        model_id,
                        candidates[idx],
                    )
                    continue

            logger.warning("Gemini API error on model '%s' (status=%s)", model_id, status)
            if status == 429:
                raise HTTPException(
                    status_code=429,
                    detail="Gemini API rate limit reached. Please wait a few seconds and retry.",
                )
            if status in (401, 403):
                raise HTTPException(
                    status_code=502,
                    detail="Gemini API authentication failed. Please verify GEMINI_API_KEY in backend/.env.",
                )
            if is_not_found:
                raise HTTPException(
                    status_code=502,
                    detail="No compatible Gemini Flash model was found for this API key.",
                )
            raise HTTPException(
                status_code=502,
                detail="Gemini Vision API encountered a temporary service issue. Please retry.",
            )
        except Exception as exc:
            logger.warning("Unexpected extraction failure on model '%s': %s", model_id, type(exc).__name__)
            raise HTTPException(
                status_code=500,
                detail="Could not extract fields from this file. Ensure it is a clear PNG, JPG, WEBP, or PDF slip.",
            )

    raise HTTPException(
        status_code=502,
        detail="Could not find an available Gemini Vision model for this API key.",
    )

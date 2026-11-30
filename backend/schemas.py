from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class ExtractedDC(BaseModel):
    """Strict schema returned by Gemini 2.5 Flash Vision for each Delivery Challan."""
    date: str = Field(description="Delivery Challan date in YYYY-MM-DD format, e.g. 2026-09-02")
    truck_no: str = Field(description="Truck registration number in uppercase, e.g. KSS-1544")
    location: str = Field(description="Destination city or site in uppercase, e.g. KARACHI")
    dc_no: str = Field(description="Delivery Challan (D.C) number string, e.g. 80056142")
    item_size: str = Field(description="Item type or tile size, e.g. 24*24, 16*32, DRY BOND, GROUT")
    pkg_qty: int = Field(description="Number of packages, cartons, or bags as integer, e.g. 500")
    weight: float = Field(description="Total shipment weight in kilograms (kg), e.g. 10000.0")


class WeightRateTier(BaseModel):
    min_weight: float = 0.0
    max_weight: Optional[float] = None
    rate: float


class DCRowInput(BaseModel):
    id: Optional[str] = None
    date: str
    truck_no: str
    location: str
    dc_no: str
    item_size: str
    pkg_qty: int = 0
    weight: float = 0.0
    rate: float = 1.939


class BillConfig(BaseModel):
    transporter_name: str = "Khyber Pakhtunkhwa Goods Transport Co."
    transporter_subtitle: str = "Fleet & Industrial Freight Contractors | SRB Registered"
    client_name: str = "Karakoram Ceramics & Tiles Ltd. (Industrial Estate)"
    start_date: str = "2026-09-01"
    end_date: str = "2026-09-30"
    default_rate: float = 1.939
    tax_percentage: float = 15.0
    advance_fuel: float = 343000.0
    logo_base64: Optional[str] = None
    plan_tier: Literal["starter", "pro", "enterprise"] = "pro"


class ExportRequest(BaseModel):
    config: BillConfig
    rows: List[DCRowInput]

# FreightFlow AI

**Event:** Hack Day Peshawar  
**Category:** Category 1 — Best AI Startup MVP  
**Team Members:** Dilawer & Rayan

> **FreightFlow AI** is an automated B2B Freight & Logistics Billing SaaS that transforms stacks of paper Delivery Challans (DCs) into reconciled, multi-truck Excel workbooks (with live formulas) and branded SRB Sales Tax PDF invoices in minutes instead of days.

---

## 1. Problem & Named Customer

### Named Customer
**Freight & Logistics Transport Contractors in Pakistan** (operating 5–50 commercial trucks/trailers serving tile, cement, dry-bond, and building-material manufacturers across industrial corridors in Karachi, Peshawar, Hyderabad, Sukkur, and Lahore).

### The Real-World Pain Point
1. **150+ Paper Slips Per Month:** Every month, fleet managers collect 150+ stamped paper Delivery Challans (DCs) and gate passes across multiple trucks (`KSS-1544`, `AACT-012`, `JV-6643`, etc.).
2. **2–3 Days of Manual Data Entry:** Managers manually type dates, `D.C #`, item sizes (`24*24`, `16*32`, `DRY BOND`, `GROUT`), package quantities, and shipment weights into spreadsheets at month-end.
3. **Complex Freight & Tax Accounting:**
   - **Mid-Month Diesel Rate Changes:** Per-kg freight rates change multiple times within a single month whenever fuel prices are revised (e.g., `Rs 1.939/kg` → `Rs 1.963/kg` → `Rs 2.041/kg`).
   - **Duplicate Challan Rejections:** Accidental duplicate `D.C #` entries delay corporate client payouts during audit.
   - **Multi-Sheet & Tax Requirements:** Corporate accounts departments require a consolidated `TOTAL` ledger **plus** dedicated individual worksheets per `Truck #`, `15%` SRB (Sindh Revenue Board) sales tax calculations, and **Advance Fuel + 15% fuel tax deductions**.

---

## 2. Solution & Complete User Journey

**FreightFlow AI** replaces manual month-end spreadsheet typing with a guided, high-contrast B2B SaaS workspace:

1. **Manager Sign-In & SaaS Tier Selection:** Fleet manager signs into the workspace and selects their subscription tier (**Starter**, **Pro Fleet**, or **Enterprise**).
2. **Workspace Dashboard & Fleet/Client Management:**
   - View live KPIs (Net Payable, Total Freight Revenue, Total Weight Billed, SRB Sales Tax, Advance Fuel Deducted, and Per-Truck Tonnage/Earnings bars).
   - Maintain registered **Fleet Vehicles** and **Client Rate Profiles** for one-click bill setup.
3. **Step 1 — Bill Header & Date-Wise Freight Rate Schedule:**
   - Configure Transporter Name, Company Logo, Client Name, Billing Period, and SRB Tax %.
   - Define **Multiple Date-Based Rate Periods** (e.g., `01–03 Sep @ 1.939`, `04–18 Sep @ 1.963`, `19–30 Sep @ 2.041`) so mid-month diesel revisions are handled automatically.
4. **Step 2 — AI Delivery Challan Extraction & Live Editable Ledger:**
   - Drag and drop single or batch DC photos/PDFs (or click **Load 8 Sample DCs** for instant demo mode).
   - AI Vision extracts `date`, `truck_no`, `location`, `dc_no`, `item_size`, `pkg_qty`, and `weight` into strict JSON, automatically assigns the matching date-period rate, flags duplicate `D.C #` numbers in red, groups rows into **Truck-wise tabs**, and allows inline cell editing.
5. **Step 3 — Finalize, Deduct Advance Fuel & Export:**
   - Enter **Advance Fuel Amount** to automatically deduct fuel principal + `15%` tax from the invoice sub-total.
   - Export a **Multi-Sheet `.xlsx` Workbook** (`TOTAL` sheet + one worksheet per unique `Truck #` with live Excel formulas) and a **Branded `.pdf` Tax Invoice** in one click.

---

## 3. Tech Stack & Architecture

| Layer | Technology | Role in FreightFlow AI |
| :--- | :--- | :--- |
| **Frontend UI** | **React 18, Vite, Tailwind CSS**, Lucide Icons | Accessible high-contrast B2B SaaS workspace (`Figtree` + `Atkinson Hyperlegible`), 3-step bill builder, live ledger & fleet analytics |
| **Backend API** | **Python, FastAPI, Uvicorn, Pydantic v2** | REST endpoints, file validation, SaaS tier enforcement, and resilient error/rate-limit handling |
| **AI Vision OCR** | **Google Gemini 2.5 Flash Vision API** (`google-genai` SDK, with automatic active-model fallback) | Structured multimodal extraction from DC slip images & PDFs using strict JSON `response_schema` |
| **Excel Engine** | **OpenPyXL (`openpyxl`)** + **Pillow** | Generates multi-sheet `.xlsx` workbooks (`TOTAL` + per-truck tabs) with embedded company logo and live Excel formulas (`=H15*I15`, `=J15/100*15`, `=SUM(J15:K15)`) |
| **PDF Engine** | **ReportLab (`reportlab`)** | Generates landscape A4 branded Freight & SRB Sales Tax PDF invoices with fleet breakdown and signature blocks |

### Core Billing Formulas
- **Freight in Rs:** $\text{Weight (kg)} \times \text{Rate/kg}$ (`=H15*I15`)
- **SRB Sales Tax (15%):** $\text{Freight in Rs} \times \frac{\text{Tax\%}}{100}$ (`=J15/100*15`)
- **Row Total:** $\text{Freight in Rs} + \text{SRB Tax}$ (`=SUM(J15:K15)`)
- **Total Fuel Deduction:** $\text{Advance Fuel} + \left(\text{Advance Fuel} \times \frac{\text{Tax\%}}{100}\right)$
- **Grand Total Payable:** $\text{Sub-Total Amount} - \text{Total Fuel Deduction}$

---

## 4. Local Setup & Run Instructions

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**
- A **Google Gemini API Key** (from Google AI Studio)

### Step 1: Configure Backend Environment (`.env`)
```bash
cd backend
cp .env.example .env
```
Open `backend/.env` and add your Gemini API key:
```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```
> **Security Note:** `.env` and `backend/.env` are strictly git-ignored in `.gitignore`. API keys are loaded server-side via `python-dotenv` and are never exposed in frontend code, logs, or responses.

### Step 2: Start the FastAPI Backend (`Port 8000`)
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
*(Windows shortcut: double-click `start_backend.bat` in the root folder.)*

### Step 3: Start the React Frontend (`Port 5173`)
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
*(Windows shortcut: double-click `start_frontend.bat` in the root folder.)*

Open **http://127.0.0.1:5173** in your browser. Synthetic test challans and a sample company logo are included in [`sample_dcs/`](./sample_dcs/) for immediate live testing.

---

## 5. SaaS Business Model & Scale Plan

### 3-Tier B2B SaaS Subscription Pricing

| Plan | Price | Monthly Quota | Included Capabilities |
| :--- | :--- | :--- | :--- |
| **Starter** | **Free** | Up to **30 DCs / mo** | Single consolidated `TOTAL` ledger + branded PDF invoice export (for owner-operators with 1–2 trucks) |
| **Pro Fleet** *(Default)* | **PKR 5,000 / month** | Up to **500 DCs / mo** | Unlocks **Multi-sheet Excel (`.xlsx`) export with live formulas**, **Truck-wise sheet grouping**, **Duplicate `D.C #` red alerts**, **Date-wise diesel rate schedules**, and **Advance Fuel + SRB tax deductions** |
| **Enterprise** | **PKR 15,000 / month** | **Unlimited DCs** | Everything in Pro Fleet + **Multi-Client corporate profiles**, **Automated Weight-Based Rate Tiers**, and priority fleet onboarding |

### Scale Plan
1. **Phase 1 — Industrial Transport Corridors (Months 1–3):** Onboard fleet contractors serving ceramic tile, cement, and FMCG plants in Karachi (Port Qasim / Nooriabad), Peshawar (Ring Road / Hayatabad Industrial Estate), and Hattar.
2. **Phase 2 — Manufacturer-Sponsored Portals (Months 4–9):** Partner directly with factory dispatch & accounts departments so standardized digital DCs flow straight from gate-pass issuance to contractor reconciliation.
3. **Unit Economics:** Extracting 500 DCs via Gemini Flash Vision costs `< PKR 60/month` in API tokens against a `PKR 5,000/month` subscription (**>98% gross margin**), while saving each contractor 20+ hours of accounting labor per month.

---

## 6. Honest Current Limits & Next Steps

### Current MVP Limits
- **In-Browser Session Storage:** Bills, fleet entries, and rate schedules currently reside in browser session memory during the hackathon MVP; refreshing the browser resets unsaved session rows unless exported to `.xlsx` / `.pdf`.
- **Heavily Smudged Carbon Slips:** Torn or faded handwritten carbon-copy gate passes may occasionally misread a digit, which is mitigated by our inline click-to-edit ledger cells.
- **Sequential Batch Processing:** Batch image uploads run sequentially to prevent free-tier API burst rate-limiting.

### Next Steps
1. **WhatsApp Driver Bot Integration:** Let truck drivers snap and send DC photos directly via WhatsApp at the delivery gate, automatically queuing verified slips in the manager's dashboard.
2. **Cloud Database & Multi-User Roles:** Add PostgreSQL persistence with role-based access for Fleet Owners, Billing Clerks, and Client Auditors.
3. **One-Click Tax Portal Annexures:** Direct CSV/XML sales tax return exports formatted for **SRB**, **KPRA**, **PRA**, and **FBR** portals.

---

## Data Privacy & Synthetic Data Compliance
All pre-built sample records (`backend/sample_data.py`) and generated test slips (`sample_dcs/`) contain **100% synthetic, anonymized data** with zero personal phone numbers or confidential third-party records.

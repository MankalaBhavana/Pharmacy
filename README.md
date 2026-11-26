# Hospital Pharmacy Module (HospAI)

Production-ready, standalone Hospital Pharmacy management application with Outpatient (OP) & Inpatient (IP) dispensing, FEFO inventory, Goods Receipt (GRN) with OCR/CSV invoice parsing, profit analysis, and compliance registers.

---

## Project Structure

```
e:\Pharmacy
├── .gitignore                     # Git ignore rules for Python, Node, Vite, and cache files
├── README.md                      # Comprehensive project documentation
├── run.bat                        # One-click Windows runner (starts DB, Backend, and Frontend)
│
├── backend/                       # Python FastAPI Backend
│   ├── alembic/                   # Alembic database migrations
│   │   ├── versions/              # Migration revision scripts (0001_initial_schema.py)
│   │   └── env.py                 # Migration runtime environment
│   ├── app/                       # Application source code
│   │   ├── models/                # SQLAlchemy 2.0 ORM models (Item, Batch, Store, Vendor, etc.)
│   │   ├── routers/               # FastAPI REST API endpoints
│   │   │   ├── dispensing.py      # OP & IP dispensing, sales returns, prescriber checks
│   │   │   ├── inventory.py       # Stock batches, FEFO allocation, store transfers
│   │   │   ├── masters.py         # Drug catalog, suppliers, and location masters
│   │   │   ├── procurement.py     # PO, PR, and Goods Receipt Notes (GRN)
│   │   │   └── reports.py         # Daily collection, GST, Schedule H1 logs, profit analysis
│   │   ├── schemas/               # Pydantic v2 validation schemas
│   │   ├── services/              # Business logic (FEFO, OCR/CSV parser, tax calculations)
│   │   ├── config.py              # Application settings & DB connection string
│   │   ├── db.py                  # SQLAlchemy engine & session factory
│   │   ├── main.py                # FastAPI app initialization, middleware, & router mounts
│   │   └── pgserver_helper.py     # Automated embedded PostgreSQL 16 lifecycle helper
│   ├── tests/                     # Pytest suite (42 unit and integration tests)
│   ├── alembic.ini                # Alembic database configuration
│   ├── pytest.ini                 # Pytest test runner configuration
│   └── requirements.txt           # Python backend dependencies
│
├── frontend/                      # React 18 + TypeScript + Vite Frontend
│   ├── public/                    # Static assets
│   ├── src/                       # Frontend source code
│   │   ├── api/                   # Typed API client and TypeScript interfaces
│   │   │   ├── client.ts          # Typed REST API client
│   │   │   └── types.ts           # Domain models and request/response types
│   │   ├── assets/                # Logos and branding artwork (HospAI logo)
│   │   ├── components/            # Reusable UI components (Modals, Tables, Cards, Notices)
│   │   ├── views/                 # Module Views
│   │   │   ├── Overview.tsx       # Pharmacy Dashboard (KPIs, active ledger, quick shortcuts)
│   │   │   ├── OPDispense.tsx     # Outpatient POS Billing & Dispensing (split payment, FEFO)
│   │   │   ├── IPDispense.tsx     # Inpatient Dispensing & Ward Indents fulfillment
│   │   │   ├── InventoryBatches.tsx# Batch-wise inventory, expiry tracking & inter-store transfers
│   │   │   ├── PurchaseAndGRN.tsx # Goods Receipt Note (GRN) entry & CSV/OCR invoice auto-fill
│   │   │   ├── Suppliers.tsx      # Supplier master directory & ledger tracking
│   │   │   ├── InsuranceClaims.tsx# Cashless insurance & TPA pre-auth claim management
│   │   │   ├── Reports.tsx        # Daily collection, GST slab, and Schedule H1 / Narcotic logs
│   │   │   ├── ProfitLossAnalysis.tsx# Medicine profit analysis & financial trends
│   │   │   └── Settings.tsx       # Master catalog registration, dosage forms & store locations
│   │   ├── App.tsx                # Shell layout & 10-module navigation sidebar
│   │   ├── main.tsx               # React application entrypoint
│   │   ├── styles.css             # HospAI hospital theme stylesheet (pure white canvas)
│   │   └── vite-env.d.ts          # Vite asset & environment declarations
│   ├── index.html                 # Single-page application HTML template
│   ├── package.json               # NPM packages and build scripts
│   ├── tsconfig.json              # Strict TypeScript compiler options
│   └── vite.config.ts             # Vite bundler configuration & backend API proxy
│
└── e2e/                           # End-to-End Test Suite
    ├── tests/
    │   └── test_pharmacy_flows.py # 14 Selenium browser workflow tests
    ├── conftest.py                # Selenium WebDriver test fixtures and UI automation helper
    ├── pytest.ini                 # E2E test configuration
    └── requirements.txt           # E2E test dependencies (selenium, requests, pytest)
```

---

## Tech Stack
- **Frontend**: React 18, TypeScript (strict mode), Vite SPA with clean HospAI hospital theme
- **Backend**: Python 3.12 / 3.11, FastAPI, Uvicorn, Pydantic v2
- **Database**: PostgreSQL 16, SQLAlchemy 2.0 ORM, Alembic migrations, transactional row-level locking
- **Testing**: Pytest (42 backend unit/integration tests) and Selenium WebDriver (14 E2E browser tests)

---

## Quick Start (Run Locally)

### Option 1: One-Click Runner (Windows)
Double-click `run.bat` in the project root (`e:\Pharmacy\run.bat`).
It will:
1. Initialize the PostgreSQL database and apply any pending Alembic migrations.
2. Launch the FastAPI Uvicorn backend on `http://127.0.0.1:8000`.
3. Launch the React Vite frontend on `http://127.0.0.1:5173`.
4. Open `http://localhost:5173` in your default browser.

---

### Option 2: Manual Terminal Execution

#### 1. Backend Server
```powershell
cd e:\Pharmacy\backend
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Base: `http://127.0.0.1:8000`
- Interactive Swagger API Docs: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health`

#### 2. Frontend Development Server
```powershell
cd e:\Pharmacy\frontend
npm run dev
```
- Web Application: `http://localhost:5173`

---

## Running Test Suites

### Backend Tests (Pytest)
```powershell
cd e:\Pharmacy\backend
.venv\Scripts\python.exe -m pytest tests\ -v
```
*(42 tests covering FEFO, concurrent stock locking, GRN batch persistence, allergen checks, and profit calculations)*

### End-to-End Browser Tests (Selenium WebDriver)
Ensure both Backend (port 8000) and Frontend (port 5173) are running, then:
```powershell
cd e:\Pharmacy\e2e
..\backend\.venv\Scripts\python.exe -m pytest -v
```
*(14 tests automating Chrome/Edge against live workflows: drug master creation, GRN batch addition, dynamic CSV invoice imports, OP dispensing with split payments, allergy alerts, schedule drug prescribers, IP indent fulfillment, stock transfers, and report exports)*

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.config import settings
from app.db import engine
from app.errors import DomainError
from app.routers import dispensing, inventory, masters, procurement, reports

app = FastAPI(title="Hospital Pharmacy Module", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"],
                   expose_headers=["Content-Disposition"])


@app.exception_handler(DomainError)
async def domain_error_handler(_: Request, exc: DomainError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message, "code": exc.code, **exc.extra})


@app.exception_handler(IntegrityError)
async def integrity_handler(_: Request, exc: IntegrityError):
    return JSONResponse(status_code=409, content={"detail": f"Data integrity violation: {exc.orig}", "code": "integrity"})


@app.exception_handler(DBAPIError)
async def dbapi_handler(_: Request, exc: DBAPIError):
    # deadlock / serialization failures are safe for the client to retry
    return JSONResponse(status_code=503, content={"detail": "Database busy, please retry", "code": "db_busy"})


for r in (masters.router, procurement.router, inventory.router, dispensing.router, reports.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health")
def health():
    with engine.connect() as c:
        return {"status": "ok", "postgres": c.execute(text("show server_version")).scalar()}

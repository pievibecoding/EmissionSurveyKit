import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import run_migrations
from app.api.routes import kits, readings, register_map, reports, sessions

logging.basicConfig(level=settings.log_level)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Running DB migrations...")
    run_migrations()
    logger.info("Migrations complete.")
    yield


app = FastAPI(
    title="Emission Survey Kit – Backend API",
    version="0.2.0",
    description="Nhận dữ liệu khí thải từ router script và cung cấp cho frontend dashboard.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # Tighten in production
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(kits.router)
app.include_router(readings.router)
app.include_router(register_map.router)
app.include_router(reports.router)
app.include_router(sessions.router)


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "env": settings.app_env}

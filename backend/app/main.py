from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

import app.models  # noqa: F401 - ensures ORM models are registered on Base before create_all
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routers import ai_planner, meal_plans, recipes, shopping_list
from app.services.meal_plans import ensure_default_columns


def _ensure_sqlite_columns() -> None:
    """Add any newly introduced columns to existing local SQLite tables without losing data."""
    if not settings.database_url.startswith("sqlite"):
        return
    inspector = inspect(engine)
    if "shopping_list_items" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("shopping_list_items")}
        if "has_past_days" not in cols:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "ALTER TABLE shopping_list_items "
                        "ADD COLUMN has_past_days BOOLEAN NOT NULL DEFAULT 0"
                    )
                )


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables and seed default planner columns on startup."""
    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_columns()
    with SessionLocal() as db:
        ensure_default_columns(db)
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(recipes.router)
app.include_router(meal_plans.router)
app.include_router(shopping_list.router)
app.include_router(ai_planner.router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Simple health check endpoint to verify backend connectivity."""
    return {"status": "ok"}

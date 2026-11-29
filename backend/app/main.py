from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - ensures ORM models are registered on Base before create_all
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routers import meal_plans, recipes, shopping_list
from app.services.meal_plans import ensure_default_columns


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables and seed default planner columns on startup."""
    Base.metadata.create_all(bind=engine)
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


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Simple health check endpoint to verify backend connectivity."""
    return {"status": "ok"}

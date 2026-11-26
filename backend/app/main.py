from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - ensures ORM models are registered on Base before create_all
from app.config import settings
from app.database import Base, engine
from app.routers import recipes


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables on startup if they do not exist yet."""
    Base.metadata.create_all(bind=engine)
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


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Simple health check endpoint to verify backend connectivity."""
    return {"status": "ok"}

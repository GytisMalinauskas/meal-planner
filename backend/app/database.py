from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# SQLite blocks cross-thread access by default; FastAPI uses multiple threads per request.
connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

# Engine manages the connection pool to the database (created once at startup).
engine = create_engine(settings.database_url, connect_args=connect_args)

# Factory that creates a fresh, short-lived database Session for each API request.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Empty parent class that all ORM models (e.g., Recipe) inherit from so SQLAlchemy tracks their tables."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency: opens a DB session per request, yields it to the route, and always closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

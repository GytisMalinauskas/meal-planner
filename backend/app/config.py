from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed app configuration loaded automatically from OS env vars and .env."""

    app_name: str = "Meal Planner API"
    database_url: str = "sqlite:///./meal_planner.db"
    frontend_origins: list[str] = ["http://localhost:5173"]
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"

    # Tells Pydantic where to find .env and to ignore unused env vars (e.g., future API keys).
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


# Shared settings instance imported by database.py, main.py, etc.
settings = Settings()

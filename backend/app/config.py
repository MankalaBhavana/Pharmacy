import os
from dataclasses import dataclass, field


def _default_db_url() -> str:
    """Return the DATABASE_URL from env, or discover it via the embedded pgserver."""
    env = os.environ.get("DATABASE_URL")
    if env:
        return env
    try:
        from app.pgserver_helper import get_database_url
        return get_database_url("pharmacy")
    except Exception:
        # Fall back to conventional default so the app still starts if pgserver
        # is not installed (e.g. in a Docker/CI environment with a real PG).
        return "postgresql+psycopg://postgres:@localhost:5432/pharmacy"


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=_default_db_url)
    pool_size: int = field(default_factory=lambda: int(os.environ.get("DB_POOL_SIZE", "10")))
    max_overflow: int = field(default_factory=lambda: int(os.environ.get("DB_MAX_OVERFLOW", "20")))
    cors_origins: list[str] = field(
        default_factory=lambda: os.environ.get(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
    )


settings = Settings()

"""
pgserver_helper.py – single point of truth for the embedded PostgreSQL URL.

The project uses the `pgserver` package to run an embedded PostgreSQL 16
instance whose port is dynamically assigned on every start-up.
This module ensures the server is running and returns the correct
SQLAlchemy connection URL for the given database name.
"""
from __future__ import annotations

import os

_cache: dict[str, str] = {}

PGDATA = os.environ.get(
    "PGDATA_PATH",
    os.path.join(os.path.dirname(__file__), "..", "..", ".cache", "pgdata"),
)


def get_database_url(dbname: str = "pharmacy") -> str:
    """Return the SQLAlchemy URL for the embedded pgserver database."""
    if dbname in _cache:
        return _cache[dbname]

    try:
        import psutil
        pgdata = os.path.abspath(PGDATA)
        pid_file = os.path.join(pgdata, "postmaster.pid")
        if os.path.exists(pid_file):
            try:
                with open(pid_file, "r") as f:
                    pid_line = f.readline().strip()
                if pid_line.isdigit() and not psutil.pid_exists(int(pid_line)):
                    os.remove(pid_file)
            except Exception:
                pass
    except Exception:
        pass

    try:
        import pgserver  # type: ignore[import-untyped]

        pgdata = os.path.abspath(PGDATA)
        server = pgserver.get_server(pgdata, cleanup_mode="stop")
        server.ensure_postgres_running()
        base_uri = server.get_uri()  # e.g. postgresql://postgres:@127.0.0.1:PORT/postgres
        url = base_uri.replace("postgresql://", "postgresql+psycopg://").rsplit("/", 1)[0] + f"/{dbname}"
        _cache[dbname] = url
        return url
    except Exception as exc:
        raise RuntimeError(
            f"pgserver is not available and DATABASE_URL env var is not set: {exc}"
        ) from exc

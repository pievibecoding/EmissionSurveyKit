"""
Database connection – dual mode:
  - Local dev (Windows / no libsql wheel): uses stdlib sqlite3
  - Production (Render / Linux): uses libsql_experimental for Turso

Detection: if TURSO_AUTH_TOKEN is set → libsql (Turso cloud)
           else                        → sqlite3 (local file)
"""
import pathlib
import sqlite3
import sys
from typing import Any

from app.core.config import settings

# ── Connection singleton ──────────────────────────────────────────────────────

_conn: Any = None          # sqlite3.Connection or libsql Connection
_use_libsql: bool = False  # set during initialise()


def _init_libsql() -> Any:
    import libsql_experimental as libsql  # type: ignore[import]
    return libsql.connect(
        database=settings.turso_database_url,
        auth_token=settings.turso_auth_token,
    )


def _init_sqlite() -> sqlite3.Connection:
    db_path = settings.turso_database_url
    # Strip "file:" prefix if present (e.g. "file:local.db")
    if db_path.startswith("file:"):
        db_path = db_path[5:]
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_connection() -> Any:
    global _conn, _use_libsql
    if _conn is None:
        if settings.turso_auth_token:
            _conn = _init_libsql()
            _use_libsql = True
        else:
            _conn = _init_sqlite()
            _use_libsql = False
    return _conn


def run_migrations() -> None:
    """Apply all numbered SQL migration files on startup."""
    import re
    conn = get_connection()
    migrations_dir = pathlib.Path(__file__).parent.parent.parent / "migrations"
    for sql_file in sorted(migrations_dir.glob("*.sql")):
        sql = sql_file.read_text(encoding="utf-8")
        if _use_libsql:
            conn.executescript(sql)
            conn.commit()
        else:
            # Run each statement individually so idempotent migrations
            # (e.g. ADD COLUMN that already exists) don't abort the whole file
            statements = [s.strip() for s in re.split(r";\s*\n", sql) if s.strip()]
            for stmt in statements:
                # Skip comment-only lines
                clean = "\n".join(
                    l for l in stmt.splitlines() if not l.strip().startswith("--")
                ).strip()
                if not clean:
                    continue
                try:
                    conn.execute(clean)
                    conn.commit()
                except Exception as exc:
                    msg = str(exc)
                    if any(k in msg for k in (
                        "duplicate column name",
                        "already exists",
                    )):
                        continue
                    raise


# FastAPI dependency
def get_db() -> Any:
    return get_connection()

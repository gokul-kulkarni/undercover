"""SQLite storage, seeded from the insurer's systems in data/."""

import json
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

SCHEMA = """
CREATE TABLE IF NOT EXISTS records (
    kind TEXT NOT NULL,
    id TEXT NOT NULL,
    position INTEGER NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS claim_state (
    claim_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    decision TEXT,
    payout REAL,
    explanation TEXT,
    policy_section TEXT,
    signed_off_by TEXT
);
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL UNIQUE,
    amount REAL NOT NULL,
    paid_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost REAL NOT NULL,
    created_at TEXT NOT NULL
);
"""

LISTS = {
    "claims.json": ("claim", "claim_id"),
    "policies.json": ("policy", "policy_id"),
    "customers.json": ("customer", "customer_id"),
    "handlers.json": ("handler", "handler_id"),
}


def db_path() -> Path:
    """Return the database file, from UNDERCOVER_DB or the default."""
    return Path(os.getenv("UNDERCOVER_DB") or ROOT / "backend" / "undercover.db")


def connect() -> sqlite3.Connection:
    """Open a connection that returns rows by column name."""
    conn = sqlite3.connect(db_path(), timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _insert(conn: sqlite3.Connection, kind: str, items: list[tuple[str, dict]]):
    conn.executemany(
        "INSERT INTO records (kind, id, position, body) VALUES (?, ?, ?, ?)",
        [(kind, key, i, json.dumps(body)) for i, (key, body) in enumerate(items)],
    )


def seed(conn: sqlite3.Connection) -> None:
    """Load the insurer's records. Never reads data/evals or data/security."""
    for filename, (kind, key) in LISTS.items():
        rows = json.loads((DATA / filename).read_text())
        _insert(conn, kind, [(row[key], row) for row in rows])
    plans = json.loads((DATA / "plans.json").read_text())["plans"]
    _insert(conn, "plan", [(plan["plan"], plan) for plan in plans])
    company = json.loads((DATA / "company.json").read_text())
    _insert(conn, "company", [("company", company)])
    conn.execute(
        "INSERT INTO claim_state (claim_id, status) "
        "SELECT id, 'waiting' FROM records WHERE kind = 'claim'"
    )
    conn.commit()


def init_db(reset: bool = False) -> None:
    """Create the tables and seed them when empty, or rebuild when reset."""
    if reset:
        db_path().unlink(missing_ok=True)
    conn = connect()
    try:
        conn.executescript(SCHEMA)
        if not conn.execute("SELECT 1 FROM records LIMIT 1").fetchone():
            seed(conn)
    finally:
        conn.close()

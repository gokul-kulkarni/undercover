"""Reading records and claim state from the database."""

import json
import sqlite3
from collections.abc import Iterator
from typing import Any

from fastapi import HTTPException

from backend.db import connect

CLAIM_STATE_FIELDS = (
    "status",
    "decision",
    "payout",
    "explanation",
    "policy_section",
    "signed_off_by",
)


def get_db() -> Iterator[sqlite3.Connection]:
    """Give a request its own database connection."""
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def get_record(conn: sqlite3.Connection, kind: str, record_id: str) -> dict[str, Any]:
    """Return one record, or fail with a 404."""
    row = conn.execute(
        "SELECT body FROM records WHERE kind = ? AND id = ?", (kind, record_id)
    ).fetchone()
    if row is None:
        raise HTTPException(404, f"No {kind} with id {record_id}")
    return json.loads(row["body"])


def list_records(conn: sqlite3.Connection, kind: str) -> list[dict[str, Any]]:
    """Return every record of a kind in file order."""
    rows = conn.execute(
        "SELECT body FROM records WHERE kind = ? ORDER BY position", (kind,)
    )
    return [json.loads(row["body"]) for row in rows]


def get_state(conn: sqlite3.Connection, claim_id: str) -> dict[str, Any]:
    """Return a claim's status, decision and sign-off, or fail with a 404."""
    row = conn.execute(
        "SELECT * FROM claim_state WHERE claim_id = ?", (claim_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(404, f"No claim with id {claim_id}")
    return {field: row[field] for field in CLAIM_STATE_FIELDS}


def payout_limit(conn: sqlite3.Connection) -> float:
    """Return the payout a handler must sign off above."""
    return get_record(conn, "company", "company")["payout_approval_limit"]

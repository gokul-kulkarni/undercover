"""Where the claims stand and what the agent costs."""

import sqlite3
from collections import Counter
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from backend.store import get_db, get_state
from backend.writes import now

router = APIRouter(prefix="/api")
Db = Annotated[sqlite3.Connection, Depends(get_db)]

STATUSES = ("waiting", "in_progress", "awaiting_sign_off", "decided")
DECISIONS = ("approve", "decline", "refer")


class UsageIn(BaseModel):
    """The tokens and cost of one model call."""

    thread_id: str
    model: str
    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    cost: float = Field(ge=0)


def counts(db: sqlite3.Connection, column: str, keys: tuple[str, ...]) -> dict:
    """Count claims by their status or decision, with a zero for every key."""
    found = Counter(row[column] for row in db.execute("SELECT * FROM claim_state"))
    return {key: found[key] for key in keys}


@router.get("/summary", operation_id="get_summary")
def get_summary(db: Db) -> dict[str, Any]:
    """Count the claims by state and decision, with the money paid and waiting."""
    by_status = counts(db, "status", STATUSES)
    paid = db.execute("SELECT COALESCE(SUM(amount), 0) FROM payments").fetchone()[0]
    waiting = db.execute(
        "SELECT COALESCE(SUM(payout), 0) FROM claim_state "
        "WHERE status = 'awaiting_sign_off'"
    ).fetchone()[0]
    return {
        "total": sum(by_status.values()),
        "by_status": by_status,
        "by_decision": counts(db, "decision", DECISIONS),
        "paid_total": paid,
        "awaiting_sign_off_total": waiting,
    }


@router.post("/claims/{claim_id}/usage", operation_id="add_usage")
def add_usage(claim_id: str, body: UsageIn, db: Db) -> dict[str, Any]:
    """Add the tokens and cost of one model call on a claim."""
    get_state(db, claim_id)
    created_at = now()
    cursor = db.execute(
        "INSERT INTO usage (claim_id, thread_id, model, input_tokens, "
        "output_tokens, cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            claim_id,
            body.thread_id,
            body.model,
            body.input_tokens,
            body.output_tokens,
            body.cost,
            created_at,
        ),
    )
    db.commit()
    return {"id": cursor.lastrowid, "claim_id": claim_id, **body.model_dump()}


@router.get("/usage", operation_id="get_usage")
def get_usage(db: Db) -> dict[str, Any]:
    """Total the agent's tokens and cost, with averages and a queue estimate."""
    row = db.execute(
        "SELECT COUNT(*) AS calls, COUNT(DISTINCT claim_id) AS claims, "
        "COALESCE(SUM(input_tokens), 0) AS tokens_in, "
        "COALESCE(SUM(output_tokens), 0) AS tokens_out, "
        "COALESCE(SUM(cost), 0) AS cost FROM usage"
    ).fetchone()
    claims = row["claims"]
    average_cost = row["cost"] / claims if claims else 0
    waiting = counts(db, "status", STATUSES)["waiting"]
    return {
        "calls": row["calls"],
        "claims_worked": claims,
        "input_tokens": row["tokens_in"],
        "output_tokens": row["tokens_out"],
        "total_tokens": row["tokens_in"] + row["tokens_out"],
        "cost": row["cost"],
        "average_tokens_per_claim": (row["tokens_in"] + row["tokens_out"]) / claims
        if claims
        else 0,
        "average_cost_per_claim": average_cost,
        "estimated_cost_to_clear_queue": average_cost * waiting,
    }

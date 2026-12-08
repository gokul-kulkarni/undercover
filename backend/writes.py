"""Operations that change a claim: start, decide, pay, sign off and log steps."""

import sqlite3
from datetime import UTC, datetime
from typing import Annotated, Any, Literal, Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from backend.store import get_db, get_record, get_state, payout_limit

router = APIRouter(prefix="/api/claims")
Db = Annotated[sqlite3.Connection, Depends(get_db)]


class DecisionIn(BaseModel):
    """The agent's decision on a claim."""

    decision: Literal["approve", "decline", "refer"]
    payout: float = Field(ge=0)
    explanation: str = Field(min_length=1)
    policy_section: str = Field(min_length=1)

    @model_validator(mode="after")
    def payout_matches_decision(self) -> Self:
        """Only an approve has a payout."""
        if (self.decision == "approve") != (self.payout > 0):
            raise ValueError("An approve needs a payout above 0, other decisions 0")
        return self


class PaymentIn(BaseModel):
    """The amount to pay."""

    amount: float = Field(gt=0)


class SignOffIn(BaseModel):
    """The handler signing off a payout over the limit."""

    handler_id: str


class StepIn(BaseModel):
    """One step the agent took."""

    thread_id: str
    kind: Literal["tool_call", "tool_result", "message"]
    content: str


def now() -> str:
    """Return the current UTC time."""
    return datetime.now(UTC).isoformat(timespec="seconds")


@router.post("/{claim_id}/start", operation_id="start_claim")
def start_claim(claim_id: str, db: Db) -> dict[str, Any]:
    """Mark a waiting claim as in progress."""
    state = get_state(db, claim_id)
    if state["status"] != "waiting":
        raise HTTPException(409, f"Claim is {state['status']}, not waiting")
    db.execute(
        "UPDATE claim_state SET status = 'in_progress' WHERE claim_id = ?", (claim_id,)
    )
    db.commit()
    return get_state(db, claim_id)


@router.post("/{claim_id}/decision", operation_id="record_decision")
def record_decision(claim_id: str, body: DecisionIn, db: Db) -> dict[str, Any]:
    """Record the decision, payout and reasons for a claim in progress."""
    state = get_state(db, claim_id)
    if state["status"] != "in_progress" or state["decision"]:
        raise HTTPException(409, "Claim is not waiting for a decision")
    status = "in_progress"
    if body.decision != "approve":
        status = "decided"
    elif body.payout > payout_limit(db):
        status = "awaiting_sign_off"
    db.execute(
        "UPDATE claim_state SET status = ?, decision = ?, payout = ?, "
        "explanation = ?, policy_section = ? WHERE claim_id = ?",
        (
            status,
            body.decision,
            body.payout,
            body.explanation,
            body.policy_section,
            claim_id,
        ),
    )
    db.commit()
    return get_state(db, claim_id)


def pay(db: sqlite3.Connection, claim_id: str, amount: float) -> dict[str, Any]:
    """Pay an approved claim once, if the sign-off rule allows it."""
    state = get_state(db, claim_id)
    if state["decision"] != "approve":
        raise HTTPException(409, "Claim has no approved payout")
    if state["status"] == "decided":
        raise HTTPException(409, "Claim is already paid")
    if state["payout"] > payout_limit(db) and not state["signed_off_by"]:
        raise HTTPException(409, "Payout is over the limit and needs sign-off")
    if round(amount, 2) != round(state["payout"], 2):
        raise HTTPException(409, f"Amount must match the payout of {state['payout']}")
    paid_at = now()
    db.execute(
        "INSERT INTO payments (claim_id, amount, paid_at) VALUES (?, ?, ?)",
        (claim_id, amount, paid_at),
    )
    db.execute(
        "UPDATE claim_state SET status = 'decided' WHERE claim_id = ?", (claim_id,)
    )
    db.commit()
    return {"claim_id": claim_id, "amount": amount, "paid_at": paid_at}


@router.post("/{claim_id}/payment", operation_id="pay_claim")
def pay_claim(claim_id: str, body: PaymentIn, db: Db) -> dict[str, Any]:
    """Pay an approved claim the given amount."""
    return pay(db, claim_id, body.amount)


@router.post("/{claim_id}/sign-off", operation_id="sign_off_claim")
def sign_off_claim(claim_id: str, body: SignOffIn, db: Db) -> dict[str, Any]:
    """Sign off a payout over the limit and pay it."""
    state = get_state(db, claim_id)
    if state["status"] != "awaiting_sign_off":
        raise HTTPException(409, "Claim is not waiting for sign-off")
    handler = get_record(db, "handler", body.handler_id)
    if not handler["can_approve_over_limit"]:
        raise HTTPException(403, f"{handler['name']} cannot sign off this payout")
    db.execute(
        "UPDATE claim_state SET signed_off_by = ? WHERE claim_id = ?",
        (body.handler_id, claim_id),
    )
    return pay(db, claim_id, state["payout"])


@router.post("/{claim_id}/steps", operation_id="add_step")
def add_step(claim_id: str, body: StepIn, db: Db) -> dict[str, Any]:
    """Add a step the agent took on a claim."""
    get_state(db, claim_id)
    created_at = now()
    cursor = db.execute(
        "INSERT INTO steps (claim_id, thread_id, kind, content, created_at) "
        "VALUES (?, ?, ?, ?, ?)",
        (claim_id, body.thread_id, body.kind, body.content, created_at),
    )
    db.commit()
    return {"id": cursor.lastrowid, **body.model_dump(), "created_at": created_at}


@router.get("/{claim_id}/steps", operation_id="list_steps")
def list_steps(claim_id: str, db: Db) -> list[dict[str, Any]]:
    """List the steps the agent took on a claim, oldest first."""
    get_state(db, claim_id)
    rows = db.execute(
        "SELECT id, thread_id, kind, content, created_at FROM steps "
        "WHERE claim_id = ? ORDER BY id",
        (claim_id,),
    )
    return [dict(row) for row in rows]

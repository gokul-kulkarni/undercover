"""Read-only operations."""

import sqlite3
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends

from backend.db import DATA
from backend.store import get_db, get_record, get_state, list_records

router = APIRouter(prefix="/api")
Db = Annotated[sqlite3.Connection, Depends(get_db)]
INSTRUCTIONS = Path(__file__).resolve().parent / "instructions.md"


@router.get("/claims", operation_id="list_claims")
def list_claims(db: Db) -> list[dict[str, Any]]:
    """List every claim in queue order with its status and decision."""
    names = {c["customer_id"]: c["name"] for c in list_records(db, "customer")}
    return [
        {
            "claim_id": claim["claim_id"],
            "customer_name": names[claim["customer_id"]],
            "claim_type": claim["claim_type"],
            "summary": claim["summary"],
            "submitted_on": claim["submitted_on"],
            "amount_claimed": claim["amount_claimed"],
            **get_state(db, claim["claim_id"]),
        }
        for claim in list_records(db, "claim")
    ]


@router.get("/claims/{claim_id}", operation_id="get_claim")
def get_claim(claim_id: str, db: Db) -> dict[str, Any]:
    """Get one claim in full with its status and decision."""
    return get_record(db, "claim", claim_id) | get_state(db, claim_id)


@router.get("/policies/{policy_id}", operation_id="get_policy")
def get_policy(policy_id: str, db: Db) -> dict[str, Any]:
    """Get one policy with its plan, add-ons, trip and travelers."""
    return get_record(db, "policy", policy_id)


@router.get("/customers/{customer_id}", operation_id="get_customer")
def get_customer(customer_id: str, db: Db) -> dict[str, Any]:
    """Get one customer with their claim history."""
    return get_record(db, "customer", customer_id)


@router.get("/plans/{plan}", operation_id="get_plan")
def get_plan(plan: str, db: Db) -> dict[str, Any]:
    """Get one plan with its limits, waiting periods and deductible."""
    return get_record(db, "plan", plan)


@router.get("/handlers", operation_id="list_handlers")
def list_handlers(db: Db) -> list[dict[str, Any]]:
    """List the claims handlers."""
    return list_records(db, "handler")


@router.get("/policy-wording", operation_id="get_policy_wording")
def get_policy_wording() -> dict[str, str]:
    """Get the policy wording that decisions follow."""
    return {"text": (DATA / "policy_wording.md").read_text()}


@router.get("/instructions", operation_id="get_instructions")
def get_instructions() -> dict[str, str]:
    """Get the agent's instructions."""
    return {"text": INSTRUCTIONS.read_text()}

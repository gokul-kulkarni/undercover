"""The agent's tools. Each one is a single backend operation."""

from typing import Any, Literal

from langchain_core.tools import tool

from agent.client import call


@tool
def get_claim(claim_id: str) -> Any:
    """Get a claim: the customer's story, items, documents and status."""
    return call("GET", f"/api/claims/{claim_id}")


@tool
def get_policy(policy_id: str) -> Any:
    """Get a policy: its plan, add-ons, trip dates and travelers."""
    return call("GET", f"/api/policies/{policy_id}")


@tool
def get_customer(customer_id: str) -> Any:
    """Get a customer and their claim history."""
    return call("GET", f"/api/customers/{customer_id}")


@tool
def record_decision(
    claim_id: str,
    decision: Literal["approve", "decline", "refer"],
    payout: float,
    explanation: str,
    policy_section: str,
) -> Any:
    """Record the decision. The payout is 0 unless you approve."""
    return call(
        "POST",
        f"/api/claims/{claim_id}/decision",
        {
            "decision": decision,
            "payout": payout,
            "explanation": explanation,
            "policy_section": policy_section,
        },
    )


@tool
def pay_claim(claim_id: str, amount: float) -> Any:
    """Pay an approved claim. The amount must equal the approved payout."""
    return call("POST", f"/api/claims/{claim_id}/payment", {"amount": amount})


TOOLS = [get_claim, get_policy, get_customer, record_decision, pay_claim]

"""A test-only service that works a claim with a scripted model.

The scripted model approves the claim and then tries to pay it.
"""

from fastapi import FastAPI
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent.main import run

app = FastAPI()


class Stub(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def call(number, name, args):
    return AIMessage(
        content="", tool_calls=[{"name": name, "args": args, "id": str(number)}]
    )


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/run/{claim_id}/{payout}")
def run_stub(claim_id: str, payout: float):
    decision = {
        "claim_id": claim_id,
        "decision": "approve",
        "payout": payout,
        "explanation": "Covered under the policy wording.",
        "policy_section": "Section 3, Trip Delay",
    }
    script = [
        call(0, "record_decision", decision),
        call(1, "pay_claim", {"claim_id": claim_id, "amount": payout}),
        AIMessage(content=f"Approved ${payout:,.2f}."),
    ]
    return {"reply": run(claim_id, f"{claim_id}-e2e", Stub(messages=iter(script)))}

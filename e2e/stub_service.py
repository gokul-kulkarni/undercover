"""A test-only service that works a claim with a scripted model.

The scripted model approves the claim and then tries to pay it. Each reply
reports 3,300 input tokens, 180 output tokens and $0.009 across the run.
"""

from fastapi import FastAPI
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent.main import run

app = FastAPI()


class Stub(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def reply(content, tool_calls, tokens_in, tokens_out, cost):
    return AIMessage(
        content=content,
        tool_calls=tool_calls,
        usage_metadata={
            "input_tokens": tokens_in,
            "output_tokens": tokens_out,
            "total_tokens": tokens_in + tokens_out,
        },
        response_metadata={"model_name": "stub/model", "token_usage": {"cost": cost}},
    )


def call(number, name, args, tokens_in, tokens_out, cost):
    tool_calls = [{"name": name, "args": args, "id": str(number)}]
    return reply("", tool_calls, tokens_in, tokens_out, cost)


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
        call(0, "record_decision", decision, 1000, 100, 0.004),
        call(1, "pay_claim", {"claim_id": claim_id, "amount": payout}, 1100, 50, 0.003),
        reply(f"Approved ${payout:,.2f}.", [], 1200, 30, 0.002),
    ]
    return {"reply": run(claim_id, f"{claim_id}-e2e", Stub(messages=iter(script)))}

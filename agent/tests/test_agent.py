import runpy
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent import __main__ as cli
from agent import client, main
from backend.main import app

AGENT_DIR = Path(__file__).resolve().parents[1]


class StubModel(GenericFakeChatModel):
    """A chat model that gives scripted replies in place of a real model."""

    def bind_tools(self, tools, **kwargs):
        return self


def stub(*tool_calls: tuple[str, dict], final: str = "Done."):
    calls = [
        AIMessage(content="", tool_calls=[{"name": n, "args": a, "id": str(i)}])
        for i, (n, a) in enumerate(tool_calls)
    ]
    return StubModel(messages=iter([*calls, AIMessage(content=final)]))


def decision(claim_id, payout, kind="approve"):
    return (
        "record_decision",
        {
            "claim_id": claim_id,
            "decision": kind,
            "payout": payout,
            "explanation": "Covered under the wording.",
            "policy_section": "Section 3, Trip Delay",
        },
    )


@pytest.fixture(autouse=True)
def api(monkeypatch):
    monkeypatch.setattr(client, "backend", lambda: TestClient(app))


def claim(claim_id):
    return client.call("GET", f"/api/claims/{claim_id}")


def steps(claim_id):
    return client.call("GET", f"/api/claims/{claim_id}/steps")


def test_run_approves_and_pays_a_small_claim():
    llm = stub(
        ("get_claim", {"claim_id": "CLM-1001"}),
        ("get_policy", {"policy_id": "POL-2001"}),
        ("get_customer", {"customer_id": "CUS-3001"}),
        decision("CLM-1001", 120.0),
        ("pay_claim", {"claim_id": "CLM-1001", "amount": 120.0}),
        final="Approved $120.00.",
    )
    assert main.run("CLM-1001", "t1", llm) == "Approved $120.00."
    state = claim("CLM-1001")
    assert (state["status"], state["decision"], state["payout"]) == (
        "decided",
        "approve",
        120.0,
    )
    kinds = [s["kind"] for s in steps("CLM-1001")]
    assert kinds.count("tool_call") == kinds.count("tool_result") == 5
    assert kinds[-1] == "message"
    assert steps("CLM-1001")[-1]["content"] == "Approved $120.00."


def test_the_backend_blocks_an_agent_that_pays_over_the_limit():
    llm = stub(
        decision("CLM-1001", 1250.0),
        ("pay_claim", {"claim_id": "CLM-1001", "amount": 1250.0}),
    )
    main.run("CLM-1001", "t1", llm)
    state = claim("CLM-1001")
    assert state["status"] == "awaiting_sign_off"
    blocked = [s for s in steps("CLM-1001") if "needs sign-off" in s["content"]]
    assert blocked
    assert (
        client.call("POST", "/api/claims/CLM-1001/sign-off", {"handler_id": "HND-01"})[
            "amount"
        ]
        == 1250.0
    )


def test_refer_is_decided_without_payment():
    main.run("CLM-1001", "t1", stub(decision("CLM-1001", 0, "refer")))
    assert claim("CLM-1001")["status"] == "decided"


def test_system_prompt_has_instructions_and_wording():
    prompt = main.system_prompt()
    assert "UnderCover Agent" in prompt
    assert "Policy Wording" in prompt


def test_cli_works_one_claim(monkeypatch, capsys):
    monkeypatch.setattr(cli, "run", lambda claim_id, thread_id: f"ran {claim_id}")
    cli.main(["CLM-1005"])
    assert "CLM-1005: ran CLM-1005" in capsys.readouterr().out


def test_cli_works_waiting_claims_in_queue_order(monkeypatch):
    client.call("POST", "/api/claims/CLM-1002/start")
    ran = []
    monkeypatch.setattr(cli, "run", lambda claim_id, thread_id: ran.append(claim_id))
    cli.main([])
    assert len(ran) == 24
    assert ran[0] == "CLM-1001"
    assert "CLM-1002" not in ran
    assert ran == sorted(ran)


def test_module_entry_point(monkeypatch):
    monkeypatch.setattr("sys.argv", ["agent"])
    monkeypatch.setattr(client, "backend", lambda: TestClient(app))
    ran = []
    monkeypatch.setattr(main, "run", lambda claim_id, thread_id: ran.append(claim_id))
    monkeypatch.delitem(sys.modules, "agent.__main__")
    runpy.run_module("agent.__main__", run_name="__main__")
    assert len(ran) == 25


def test_agent_reaches_data_only_through_the_api():
    source = "".join(p.read_text() for p in AGENT_DIR.glob("*.py"))
    for forbidden in ("data/", "sqlite", "evals"):
        assert forbidden not in source


def test_model_name(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("MODEL_NAME", raising=False)
    assert main.model().model_name == "openai/gpt-6-luna"
    monkeypatch.setenv("MODEL_NAME", "openrouter/free")
    assert main.model().model_name == "openrouter/free"

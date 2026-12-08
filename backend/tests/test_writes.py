import pytest
from fastapi.testclient import TestClient

from backend import db
from backend.main import app

DECISION = {
    "decision": "approve",
    "payout": 120.0,
    "explanation": "Covered.",
    "policy_section": "Section 3",
}


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


def decide(client, claim_id="CLM-1001", **changes):
    client.post(f"/api/claims/{claim_id}/start")
    return client.post(f"/api/claims/{claim_id}/decision", json=DECISION | changes)


def pay(client, amount, claim_id="CLM-1001"):
    return client.post(f"/api/claims/{claim_id}/payment", json={"amount": amount})


def status(client, claim_id="CLM-1001"):
    return client.get(f"/api/claims/{claim_id}").json()["status"]


def test_start_claim(client):
    assert client.post("/api/claims/CLM-1001/start").json()["status"] == "in_progress"
    assert client.post("/api/claims/CLM-1001/start").status_code == 409
    assert client.post("/api/claims/CLM-0000/start").status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"decision": "maybe"},
        {"decision": "decline", "payout": 10.0},
        {"decision": "refer", "payout": 10.0},
        {"payout": 0},
        {"explanation": ""},
    ],
)
def test_decision_validation(client, changes):
    assert decide(client, **changes).status_code == 422


def test_decision_needs_a_claim_in_progress(client):
    response = client.post("/api/claims/CLM-1001/decision", json=DECISION)
    assert response.status_code == 409
    assert decide(client).status_code == 200
    assert (
        client.post("/api/claims/CLM-1001/decision", json=DECISION).status_code == 409
    )


@pytest.mark.parametrize("decision", ["decline", "refer"])
def test_decline_and_refer_are_decided(client, decision):
    state = decide(client, decision=decision, payout=0).json()
    assert state["status"] == "decided"
    assert state["decision"] == decision


def test_small_payout_is_paid_by_the_agent(client):
    decide(client)
    assert pay(client, 120.0).status_code == 200
    assert status(client) == "decided"
    assert pay(client, 120.0).status_code == 409


def test_limit_is_paid_directly(client):
    decide(client, payout=1000.0)
    assert status(client) == "in_progress"
    assert pay(client, 1000.0).status_code == 200


def test_payout_over_the_limit_waits_for_sign_off(client):
    decide(client, payout=1000.01)
    assert status(client) == "awaiting_sign_off"
    response = pay(client, 1000.01)
    assert response.status_code == 409
    assert "sign-off" in response.json()["detail"]
    assert status(client) == "awaiting_sign_off"


def test_amount_must_match_the_payout(client):
    decide(client)
    assert pay(client, 100.0).status_code == 409
    assert status(client) == "in_progress"


def test_cannot_pay_without_an_approve(client):
    assert pay(client, 10.0).status_code == 409
    decide(client, decision="decline", payout=0)
    assert pay(client, 10.0).status_code == 409


def test_sign_off_pays_once(client):
    decide(client, payout=1250.0)
    response = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"}
    )
    assert response.status_code == 200
    assert response.json()["amount"] == 1250.0
    claim = client.get("/api/claims/CLM-1001").json()
    assert (claim["status"], claim["signed_off_by"]) == ("decided", "HND-01")
    again = client.post("/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"})
    assert again.status_code == 409


def test_sign_off_checks_the_handler(client):
    decide(client, payout=1250.0)
    unknown = client.post("/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-9"})
    assert unknown.status_code == 404
    assert status(client) == "awaiting_sign_off"


def test_sign_off_needs_a_claim_waiting_for_it(client):
    decide(client)
    response = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"}
    )
    assert response.status_code == 409


def test_handler_without_authority_cannot_sign_off(client):
    decide(client, payout=1250.0)
    conn = db.connect()
    conn.execute(
        "UPDATE records SET body = replace(body, 'true', 'false') WHERE id = 'HND-03'"
    )
    conn.commit()
    conn.close()
    response = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-03"}
    )
    assert response.status_code == 403


def test_steps_in_order(client):
    for kind, content in [("tool_call", "a"), ("tool_result", "b"), ("message", "c")]:
        body = {"thread_id": "t1", "kind": kind, "content": content}
        assert client.post("/api/claims/CLM-1001/steps", json=body).status_code == 200
    steps = client.get("/api/claims/CLM-1001/steps").json()
    assert [s["content"] for s in steps] == ["a", "b", "c"]
    assert client.get("/api/claims/CLM-1002/steps").json() == []
    assert client.get("/api/claims/CLM-0000/steps").status_code == 404

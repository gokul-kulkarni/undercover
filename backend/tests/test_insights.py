import pytest
from fastapi.testclient import TestClient

from backend import db
from backend.main import app

DECISION = {
    "decision": "approve",
    "payout": 1250.0,
    "explanation": "Covered.",
    "policy_section": "Section 5",
}


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


def summary(client):
    return client.get("/api/summary").json()


def usage_row(client, claim_id, tokens_in, tokens_out, cost):
    body = {
        "thread_id": "t1",
        "model": "test/model",
        "input_tokens": tokens_in,
        "output_tokens": tokens_out,
        "cost": cost,
    }
    return client.post(f"/api/claims/{claim_id}/usage", json=body)


def test_usage_table_is_added_to_an_existing_database(client):
    client.post("/api/claims/CLM-1001/start")
    conn = db.connect()
    conn.execute("DROP TABLE usage")
    conn.commit()
    conn.close()
    db.init_db()
    assert usage_row(client, "CLM-1001", 1, 1, 0.1).status_code == 200
    assert client.get("/api/claims/CLM-1001").json()["status"] == "in_progress"
    assert len(client.get("/api/claims").json()) == 25


def test_summary_on_a_fresh_queue(client):
    assert summary(client) == {
        "total": 25,
        "by_status": {
            "waiting": 25,
            "in_progress": 0,
            "awaiting_sign_off": 0,
            "decided": 0,
        },
        "by_decision": {"approve": 0, "decline": 0, "refer": 0},
        "paid_total": 0,
        "awaiting_sign_off_total": 0,
    }


def test_summary_follows_a_claim_to_payment(client):
    client.post("/api/claims/CLM-1001/start")
    assert summary(client)["by_status"]["in_progress"] == 1
    assert summary(client)["by_status"]["waiting"] == 24

    client.post("/api/claims/CLM-1001/decision", json=DECISION)
    state = summary(client)
    assert state["by_status"]["awaiting_sign_off"] == 1
    assert state["by_decision"]["approve"] == 1
    assert state["awaiting_sign_off_total"] == 1250.0
    assert state["paid_total"] == 0

    client.post("/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"})
    state = summary(client)
    assert state["by_status"]["decided"] == 1
    assert state["awaiting_sign_off_total"] == 0
    assert state["paid_total"] == 1250.0
    assert state["total"] == 25


def test_summary_counts_declines_and_refers(client):
    for claim_id, decision in [("CLM-1001", "decline"), ("CLM-1002", "refer")]:
        client.post(f"/api/claims/{claim_id}/start")
        body = DECISION | {"decision": decision, "payout": 0}
        client.post(f"/api/claims/{claim_id}/decision", json=body)
    assert summary(client)["by_decision"] == {"approve": 0, "decline": 1, "refer": 1}


def test_add_usage_stores_a_row(client):
    response = usage_row(client, "CLM-1001", 100, 20, 0.002)
    assert response.status_code == 200
    assert response.json()["cost"] == 0.002
    assert client.get("/api/usage").json()["calls"] == 1


def test_add_usage_for_an_unknown_claim_is_404(client):
    assert usage_row(client, "CLM-0000", 1, 1, 0).status_code == 404


@pytest.mark.parametrize(
    "bad", [{"input_tokens": -1}, {"output_tokens": -1}, {"cost": -0.1}]
)
def test_add_usage_rejects_negatives(client, bad):
    body = {
        "thread_id": "t",
        "model": "m",
        "input_tokens": 1,
        "output_tokens": 1,
        "cost": 0,
    } | bad
    assert client.post("/api/claims/CLM-1001/usage", json=body).status_code == 422


def test_usage_on_an_empty_table_is_zeros(client):
    assert client.get("/api/usage").json() == {
        "calls": 0,
        "claims_worked": 0,
        "input_tokens": 0,
        "output_tokens": 0,
        "total_tokens": 0,
        "cost": 0,
        "average_tokens_per_claim": 0,
        "average_cost_per_claim": 0,
        "estimated_cost_to_clear_queue": 0,
    }


def test_usage_totals_and_averages(client):
    usage_row(client, "CLM-1001", 1000, 100, 0.01)
    usage_row(client, "CLM-1001", 2000, 200, 0.02)
    usage_row(client, "CLM-1002", 500, 50, 0.01)
    client.post("/api/claims/CLM-1001/start")
    usage = client.get("/api/usage").json()
    assert usage["calls"] == 3
    assert usage["claims_worked"] == 2
    assert usage["input_tokens"] == 3500
    assert usage["output_tokens"] == 350
    assert usage["total_tokens"] == 3850
    assert usage["cost"] == pytest.approx(0.04)
    assert usage["average_tokens_per_claim"] == 1925
    assert usage["average_cost_per_claim"] == pytest.approx(0.02)
    assert usage["estimated_cost_to_clear_queue"] == pytest.approx(0.02 * 24)

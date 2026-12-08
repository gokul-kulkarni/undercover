import json
import runpy
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import db
from backend.main import app

DATA = Path(__file__).resolve().parents[2] / "data"


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


def count(kind: str) -> int:
    conn = db.connect()
    try:
        return conn.execute(
            "SELECT COUNT(*) FROM records WHERE kind = ?", (kind,)
        ).fetchone()[0]
    finally:
        conn.close()


def test_seed_counts(client):
    assert {
        k: count(k) for k in ("claim", "policy", "customer", "plan", "handler")
    } == {
        "claim": 25,
        "policy": 50,
        "customer": 49,
        "plan": 3,
        "handler": 3,
    }


def test_seed_is_idempotent(client):
    db.init_db()
    assert count("claim") == 25


def test_reset_rebuilds(client):
    db.init_db(reset=True)
    assert count("claim") == 25


def test_seed_skips_evals_and_security(client):
    queue = [c["claim_id"] for c in client.get("/api/claims").json()]
    assert "CLM-1901" not in queue
    held_out = json.loads((DATA / "evals" / "held_out_claims.json").read_text())
    assert not {c["claim_id"] for c in held_out} & set(queue)


def test_list_claims_in_queue_order(client):
    claims = client.get("/api/claims").json()
    expected = json.loads((DATA / "claims.json").read_text())
    assert [c["claim_id"] for c in claims] == [c["claim_id"] for c in expected]
    assert {c["status"] for c in claims} == {"waiting"}
    assert claims[0]["customer_name"] == "Maya Patel"


def test_get_claim(client):
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["amount_claimed"] == 420.0
    assert len(claim["items"]) == 3
    assert claim["documents"]
    assert claim["status"] == "waiting"


def test_get_policy_customer_plan_handlers(client):
    assert client.get("/api/policies/POL-2001").json()["plan"] == "premium"
    assert client.get("/api/customers/CUS-3001").json()["name"] == "Maya Patel"
    assert client.get("/api/plans/first").json()["deductible"] == 0
    assert len(client.get("/api/handlers").json()) == 3


def test_wording_and_instructions(client):
    wording = client.get("/api/policy-wording").json()["text"]
    assert wording == (DATA / "policy_wording.md").read_text()
    assert "UnderCover Agent" in client.get("/api/instructions").json()["text"]


@pytest.mark.parametrize(
    "path",
    [
        "/api/claims/CLM-0000",
        "/api/policies/POL-0",
        "/api/customers/CUS-0",
        "/api/plans/gold",
    ],
)
def test_unknown_ids_are_404(client, path):
    response = client.get(path)
    assert response.status_code == 404
    assert "No " in response.json()["detail"]


def test_every_operation_follows_the_api_rules(client):
    schema = client.get("/openapi.json").json()
    for path, methods in schema["paths"].items():
        for method, op in methods.items():
            where = f"{method} {path}"
            assert op.get("operationId"), where
            assert op.get("description"), where
            assert "\n" not in op["description"].strip(), where
            assert all(p["required"] for p in op.get("parameters", [])), where
            body = op.get("requestBody")
            if body:
                ref = body["content"]["application/json"]["schema"]["$ref"]
                model = schema["components"]["schemas"][ref.split("/")[-1]]
                assert set(model["properties"]) == set(model["required"]), where


def test_seed_command(capsys):
    runpy.run_module("backend.seed", run_name="__main__")
    assert "Seeded" in capsys.readouterr().out
    assert count("claim") == 25

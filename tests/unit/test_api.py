"""HTTP API: status codes, validation, the error envelope, OpenAPI documentation and audit views."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import Settings
from app.store import MemoryStore

ALPHA_HEADERS = {"X-Tenant-Id": "TEN-100001"}
BETA_HEADERS = {"X-Tenant-Id": "TEN-100002"}
MARKER = "API-PROMPT-MARKER-4242"


@pytest.fixture
def client():
    main.configure(Settings(model_provider="offline"), MemoryStore())
    return TestClient(main.app)


def body(**kw):
    payload = {"prompt": "What is the retention policy for customer records?", "classification": "internal"}
    payload.update(kw)
    return payload


def test_liveness_and_readiness(client):
    assert client.get("/health/live").json() == {"status": "ok"}
    ready = client.get("/health/ready").json()
    assert ready["status"] == "ok"
    assert ready["enabled_profiles"] == ["offline-local"]


def test_every_route_has_a_summary_and_tags_in_openapi(client):
    spec = client.get("/openapi.json").json()
    operations = [(m, op) for path in spec["paths"].values() for m, op in path.items()]
    assert operations
    for method, op in operations:
        assert op.get("summary"), method
        assert op.get("tags"), method


def test_swagger_ui_is_served(client):
    assert client.get("/docs").status_code == 200


def test_completion_reports_profile_fallback_flag_and_usage(client):
    resp = client.post("/v1/completions", json=body(), headers=ALPHA_HEADERS)
    assert resp.status_code == 200
    data = resp.json()
    assert data["model_profile"] == "offline-local"
    assert data["fallback_used"] is False
    assert data["usage"]["total_tokens"] == data["usage"]["prompt_tokens"] + data["usage"]["completion_tokens"]
    assert data["request_id"]


def test_completion_without_tenant_header_is_401_with_error_envelope(client):
    resp = client.post("/v1/completions", json=body())
    assert resp.status_code == 401
    assert resp.json()["code"] == "unauthenticated"


def test_completion_for_unknown_tenant_is_403(client):
    resp = client.post("/v1/completions", json=body(), headers={"X-Tenant-Id": "TEN-000000"})
    assert resp.status_code == 403
    assert resp.json()["code"] == "TENANT_UNKNOWN"


def test_invalid_classification_is_422_with_error_envelope(client):
    resp = client.post("/v1/completions", json=body(classification="restricted"), headers=ALPHA_HEADERS)
    assert resp.status_code == 422
    assert resp.json()["code"] == "validation_error"


def test_empty_prompt_and_oversized_output_are_422(client):
    assert client.post("/v1/completions", json=body(prompt=""), headers=ALPHA_HEADERS).status_code == 422
    assert client.post("/v1/completions", json=body(max_output_tokens=5000), headers=ALPHA_HEADERS).status_code == 422


def test_tenant_in_body_is_ignored_because_identity_comes_from_the_header(client):
    resp = client.post("/v1/completions", json=body(tenant_id="TEN-100002"), headers=ALPHA_HEADERS)
    assert resp.status_code == 200
    assert client.get("/v1/usage", headers=ALPHA_HEADERS).json()["tokens_used"] > 0


def test_structured_completion_returns_validated_output(client):
    schema = {"type": "object", "required": ["grade"], "properties": {"grade": {"type": "string", "enum": ["A", "B"]}}}
    resp = client.post("/v1/completions", json=body(schema=schema), headers=ALPHA_HEADERS)
    assert resp.status_code == 200
    assert resp.json()["structured"] == {"grade": "A"}


def test_request_over_per_request_budget_is_429():
    main.configure(Settings(model_provider="offline", per_request_token_budget=100), MemoryStore())
    client = TestClient(main.app)
    resp = client.post("/v1/completions", json=body(prompt="x" * 1000), headers=ALPHA_HEADERS)
    assert resp.status_code == 429
    assert resp.json()["code"] == "REQUEST_TOKEN_BUDGET_EXCEEDED"


def test_tenant_over_budget_is_429(client):
    resp = client.post("/v1/completions", json=body(prompt="x" * 2000, max_output_tokens=600), headers=BETA_HEADERS)
    assert resp.status_code == 429
    assert resp.json()["code"] == "TENANT_TOKEN_BUDGET_EXCEEDED"


def test_usage_endpoint_matches_the_completion_usage(client):
    data = client.post("/v1/completions", json=body(), headers=ALPHA_HEADERS).json()
    usage = client.get("/v1/usage", headers=ALPHA_HEADERS).json()
    assert usage["tenant_id"] == "TEN-100001"
    assert usage["tokens_used"] == data["usage"]["total_tokens"]
    assert usage["tokens_remaining"] == usage["token_budget"] - usage["tokens_used"]


def test_calls_endpoint_lists_audit_rows_without_prompt_text(client):
    client.post("/v1/completions", json=body(prompt=f"hello {MARKER}", purpose="demo"), headers=ALPHA_HEADERS)
    rows = client.get("/v1/calls", headers=ALPHA_HEADERS).json()
    assert rows and rows[-1]["outcome"] == "ok"
    assert rows[-1]["purpose"] == "demo"
    assert MARKER not in str(rows)


def test_calls_are_scoped_to_the_verified_tenant(client):
    client.post("/v1/completions", json=body(), headers=ALPHA_HEADERS)
    assert client.get("/v1/calls", headers=BETA_HEADERS).json() == []


def test_routing_profiles_show_approved_classifications(client):
    profiles = {p["name"]: p for p in client.get("/v1/routing/profiles").json()}
    assert set(profiles) == {"bedrock-standard", "bedrock-confidential", "offline-local"}
    assert profiles["offline-local"]["enabled"] is True
    assert profiles["bedrock-standard"]["enabled"] is False
    assert profiles["bedrock-confidential"]["approved_for"] == ["confidential"]

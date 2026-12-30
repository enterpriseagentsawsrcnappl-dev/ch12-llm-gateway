"""Token budgets and tenant checks. Acceptance: a request over budget is refused before any provider call."""

import pytest

from app.tools import GatewayError, estimate_tokens
from tests.unit.support import ALPHA, BETA, PROMPT, build


def test_request_over_per_request_budget_is_refused_before_provider_call():
    h = build(per_request_token_budget=50)
    with pytest.raises(GatewayError) as exc:
        h.invoke(tenant=ALPHA, prompt="x" * 1000)
    assert exc.value.status == 429
    assert exc.value.code == "REQUEST_TOKEN_BUDGET_EXCEEDED"
    assert h.cloud.calls == []


def test_tenant_over_budget_is_refused_before_provider_call():
    h = build()
    h.store.increment("tenant_usage", BETA, "tokens_used", 990)   # budget is 1000
    with pytest.raises(GatewayError) as exc:
        h.invoke(tenant=BETA, max_output_tokens=256)
    assert exc.value.code == "TENANT_TOKEN_BUDGET_EXCEEDED"
    assert h.cloud.calls == []


def test_refusal_is_audited_and_metered():
    h = build()
    h.store.increment("tenant_usage", BETA, "tokens_used", 999)
    with pytest.raises(GatewayError):
        h.invoke(tenant=BETA)
    assert h.store.list("gateway_call")[-1]["outcome"] == "TENANT_TOKEN_BUDGET_EXCEEDED"
    assert "gateway.refused" in h.metrics.names()


def test_successful_call_records_tenant_usage_equal_to_the_response_tokens():
    h = build()
    resp = h.invoke(tenant=ALPHA)
    used = h.store.get("tenant_usage", ALPHA)["tokens_used"]
    assert used == resp.prompt_tokens + resp.completion_tokens


def test_usage_accumulates_across_calls():
    h = build()
    first = h.invoke(tenant=ALPHA)
    second = h.invoke(tenant=ALPHA)
    total = first.prompt_tokens + first.completion_tokens + second.prompt_tokens + second.completion_tokens
    assert h.store.get("tenant_usage", ALPHA)["tokens_used"] == total


def test_unknown_tenant_is_denied_before_any_call():
    h = build()
    with pytest.raises(GatewayError) as exc:
        h.invoke(tenant="TEN-999999")
    assert exc.value.status == 403
    assert exc.value.code == "TENANT_UNKNOWN"
    assert h.cloud.calls == []


def test_audit_rows_hold_metadata_and_never_prompt_text():
    h = build()
    marker = "PROMPT-MARKER-7731"
    h.invoke(tenant=ALPHA, prompt=f"{PROMPT} {marker}")
    rows = h.store.list("gateway_call")
    assert rows and marker not in str(rows)
    assert set(rows[-1]) >= {"request_id", "tenant_id", "classification", "profile", "fallback_used", "attempts", "outcome"}


def test_estimate_tokens_is_about_a_quarter_of_length_with_a_floor_of_one():
    assert estimate_tokens("") == 1
    assert estimate_tokens("abcd" * 4) == 4
    assert estimate_tokens("abcde") == 2

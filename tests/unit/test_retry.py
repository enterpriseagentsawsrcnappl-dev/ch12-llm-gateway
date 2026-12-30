"""Bounded retries, no retry of non-retryable errors, and flagged fallback. Acceptance criteria:
a non-retryable error is never retried; every fallback response is flagged."""

import pytest

from app.llm import ProviderRejected, RetryableProviderError
from app.tools import OFFLINE_MODEL_ID, GatewayError
from tests.unit.support import AlwaysDown, build


def retryable(code="ThrottlingException"):
    return RetryableProviderError(code)


def test_retryable_error_is_retried_until_success():
    h = build([retryable(), None])
    resp = h.invoke(classification="internal")
    assert resp.attempts == 2
    assert resp.fallback_used is False
    assert resp.model_profile == "bedrock-standard"
    assert h.sleeps == [0.2]


def test_retries_are_bounded_and_backoff_grows_exponentially():
    h = build([retryable()] * 10, max_attempts=3)
    resp = h.invoke(classification="internal")
    assert len(h.cloud.calls) == 3          # never more than max_attempts provider calls
    assert h.sleeps == [0.2, 0.4]           # no sleep after the last attempt
    assert resp.fallback_used is True


def test_non_retryable_error_is_never_retried():
    h = build([ProviderRejected("ValidationException")])
    with pytest.raises(GatewayError) as exc:
        h.invoke(classification="internal")
    assert exc.value.status == 502
    assert exc.value.code == "PROVIDER_REJECTED"
    assert len(h.cloud.calls) == 1
    assert h.sleeps == []
    assert h.metrics.names().count("gateway.fallback") == 0  # rejection is not a fallback case


def test_non_retryable_error_does_not_trigger_offline_fallback():
    h = build([ProviderRejected("AccessDeniedException")])
    with pytest.raises(GatewayError):
        h.invoke(classification="public")
    assert "gateway.requests" not in h.metrics.names()
    assert h.store.get("tenant_usage", "TEN-100001") is None  # nothing was served or billed


@pytest.mark.parametrize("classification", ["public", "internal", "confidential"])
def test_every_fallback_response_is_flagged(classification):
    h = build([retryable()] * 5)
    resp = h.invoke(classification=classification)
    assert resp.fallback_used is True
    assert resp.model_profile == "offline-local"
    assert resp.provider == "offline"
    assert resp.model_id == OFFLINE_MODEL_ID


def test_fallback_emits_a_metric():
    h = build([retryable()] * 5)
    h.invoke(classification="internal")
    assert "gateway.fallback" in h.metrics.names()


def test_successful_cloud_answer_is_not_flagged_as_fallback():
    h = build()
    resp = h.invoke(classification="public")
    assert resp.fallback_used is False
    assert resp.model_profile == "bedrock-standard"
    assert resp.text == "provider answer"


def test_confidential_fallback_stays_on_the_offline_profile():
    h = build([retryable()] * 5)
    resp = h.invoke(classification="confidential")
    assert h.cloud.calls == ["conf-model-id"] * 3   # the confidential profile was the only cloud target
    assert resp.model_profile == "offline-local"


def test_offline_profile_unavailable_reports_503_with_no_further_fallback():
    h = build(model_provider="offline")
    down = AlwaysDown()
    h.gateway.providers["offline"] = down
    with pytest.raises(GatewayError) as exc:
        h.invoke(classification="internal")
    assert exc.value.status == 503
    assert exc.value.code == "MODEL_PROVIDER_UNAVAILABLE"
    assert down.calls == 3


def test_fallback_that_also_fails_reports_503():
    h = build([retryable()] * 5)
    h.gateway.providers["offline"] = AlwaysDown()
    with pytest.raises(GatewayError) as exc:
        h.invoke(classification="internal")
    assert exc.value.code == "MODEL_PROVIDER_UNAVAILABLE"


def test_unconfigured_provider_is_reported_not_silently_skipped():
    h = build()
    h.gateway.providers.pop("bedrock")
    with pytest.raises(GatewayError) as exc:
        h.invoke(classification="internal")
    assert exc.value.status == 503
    assert "not configured" in exc.value.message


def test_failures_are_audited_with_their_code():
    h = build([ProviderRejected("ValidationException")])
    with pytest.raises(GatewayError):
        h.invoke(classification="internal")
    calls = h.store.list("gateway_call")
    assert calls[-1]["outcome"] == "PROVIDER_REJECTED"

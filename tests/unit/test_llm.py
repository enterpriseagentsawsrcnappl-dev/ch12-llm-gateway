"""Model adapters: the offline stand-in and the Bedrock adapter (with a fake client, so no AWS)."""

import json

import pytest
from botocore.exceptions import ClientError, EndpointConnectionError

from app.config import Settings
from app.llm import BedrockModel, OfflineModel, ProviderRejected, RetryableProviderError
from app.tools import validate_against_schema

SCHEMA = {
    "type": "object",
    "required": ["answer", "confidence", "sources"],
    "properties": {
        "answer": {"type": "string"},
        "confidence": {"type": "number"},
        "sources": {"type": "array", "items": {"type": "string"}},
        "verified": {"type": "boolean"},
        "grade": {"type": "string", "enum": ["A", "B"]},
        "extra": {"type": "null"},
    },
}


class FakeBedrock:
    def __init__(self, error=None, response=None):
        self.error = error
        self.response = response
        self.requests = []

    def converse(self, **kwargs):
        self.requests.append(kwargs)
        if self.error is not None:
            raise self.error
        return self.response or {
            "output": {"message": {"content": [{"text": "cloud answer"}]}},
            "usage": {"inputTokens": 20, "outputTokens": 7},
        }


def client_error(code):
    return ClientError({"Error": {"Code": code, "Message": "x"}}, "Converse")


def test_offline_answer_is_deterministic_and_bounded_by_max_tokens():
    model = OfflineModel()
    a = model.complete("offline-extractive-v1", "a long prompt " * 50, 5, None)
    b = model.complete("offline-extractive-v1", "a long prompt " * 50, 5, None)
    assert a == b
    assert len(a.text) <= 5 * 4
    assert a.prompt_tokens >= 1 and a.completion_tokens >= 1


def test_offline_structured_output_validates_against_the_schema():
    out = OfflineModel().complete("m", "what is the policy?", 100, SCHEMA)
    value = json.loads(out.text)
    assert validate_against_schema(value, SCHEMA) == []
    assert value["grade"] == "A"          # first enum value
    assert value["sources"] == []


@pytest.mark.parametrize("code", ["ThrottlingException", "ServiceUnavailableException", "ModelTimeoutException"])
def test_bedrock_transient_codes_are_retryable(code):
    model = BedrockModel(Settings(), client=FakeBedrock(error=client_error(code)))
    with pytest.raises(RetryableProviderError):
        model.complete("m", "hi", 10, None)


def test_bedrock_validation_and_access_errors_are_rejected_not_retried():
    for code in ("ValidationException", "AccessDeniedException"):
        model = BedrockModel(Settings(), client=FakeBedrock(error=client_error(code)))
        with pytest.raises(ProviderRejected):
            model.complete("m", "hi", 10, None)


def test_bedrock_connection_errors_are_retryable():
    error = EndpointConnectionError(endpoint_url="https://bedrock-runtime.invalid")
    model = BedrockModel(Settings(), client=FakeBedrock(error=error))
    with pytest.raises(RetryableProviderError):
        model.complete("m", "hi", 10, None)


def test_bedrock_success_reports_the_provider_token_usage():
    fake = FakeBedrock()
    out = BedrockModel(Settings(), client=fake).complete("model-x", "hi", 64, None)
    assert out.text == "cloud answer"
    assert (out.prompt_tokens, out.completion_tokens) == (20, 7)
    request = fake.requests[0]
    assert request["modelId"] == "model-x"
    assert request["inferenceConfig"]["maxTokens"] == 64


def test_bedrock_falls_back_to_estimates_when_usage_is_missing():
    fake = FakeBedrock(response={"output": {"message": {"content": [{"text": "ok"}]}}})
    out = BedrockModel(Settings(), client=fake).complete("m", "hello there", 10, None)
    assert out.prompt_tokens >= 1 and out.completion_tokens >= 1


def test_bedrock_structured_request_asks_for_json_matching_the_schema():
    fake = FakeBedrock()
    BedrockModel(Settings(), client=fake).complete("m", "classify", 50, SCHEMA)
    text = fake.requests[0]["messages"][0]["content"][0]["text"]
    assert "Reply with JSON only" in text
    assert '"required"' in text

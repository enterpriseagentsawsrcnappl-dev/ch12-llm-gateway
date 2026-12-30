"""Model adapters behind one interface: OfflineModel (default, deterministic) and BedrockModel.

The gateway only calls `complete`. OfflineModel is NOT a language model: it returns a fixed
stand-in answer and, for structured requests, a JSON object built from the schema. It exists so
tests, CI and the demo run with no cloud credentials, and so fallback always has a local answer.
BedrockModel calls Amazon Bedrock through the Converse API and is used only when
GATEWAY_MODEL_PROVIDER=bedrock.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Protocol

from botocore.exceptions import BotoCoreError, ClientError

from app.config import Settings
from app.tools import estimate_tokens


class RetryableProviderError(Exception):
    """Transient failure (throttling, timeout, service unavailable). The gateway may retry it."""


class ProviderRejected(Exception):
    """Non-retryable failure (bad request, access denied). The gateway never retries it."""


@dataclass(frozen=True)
class Completion:
    text: str
    prompt_tokens: int
    completion_tokens: int


class ModelProvider(Protocol):
    name: str

    def complete(self, model_id: str, prompt: str, max_tokens: int, schema: dict[str, Any] | None) -> Completion: ...


RETRYABLE_CODES = frozenset({
    "ThrottlingException", "ServiceUnavailableException", "InternalServerException",
    "ModelTimeoutException", "ModelNotReadyException",
})


def _fill(schema: dict[str, Any], excerpt: str) -> Any:
    """Deterministic value that matches a schema node (used only by the offline model)."""
    if schema.get("enum"):
        return schema["enum"][0]
    kind = schema.get("type", "string")
    if kind == "object":
        return {key: _fill(sub, excerpt) for key, sub in schema.get("properties", {}).items()}
    if kind == "array":
        return []
    if kind == "boolean":
        return False
    if kind in ("integer", "number"):
        return 0
    if kind == "null":
        return None
    return excerpt[:80]


class OfflineModel:
    name = "offline"

    def complete(self, model_id: str, prompt: str, max_tokens: int, schema: dict[str, Any] | None) -> Completion:
        excerpt = " ".join(prompt.split())[:200]
        if schema is None:
            text = f"Offline stand-in answer (no provider call): {excerpt}"[: max(1, max_tokens) * 4]
        else:
            text = json.dumps(_fill(schema, excerpt))
        return Completion(text=text, prompt_tokens=estimate_tokens(prompt), completion_tokens=estimate_tokens(text))


class BedrockModel:
    """Calls Amazon Bedrock Converse. Needs AWS credentials; never used in the offline tests."""

    name = "bedrock"

    def __init__(self, settings: Settings, client: Any | None = None) -> None:
        if client is None:
            import boto3

            client = boto3.client("bedrock-runtime", region_name=settings.aws_region)
        self._client = client

    def complete(self, model_id: str, prompt: str, max_tokens: int, schema: dict[str, Any] | None) -> Completion:
        instruction = prompt if schema is None else (
            f"{prompt}\n\nReply with JSON only, matching this JSON Schema:\n{json.dumps(schema)}"
        )
        try:
            resp = self._client.converse(
                modelId=model_id,
                messages=[{"role": "user", "content": [{"text": instruction}]}],
                inferenceConfig={"maxTokens": max_tokens, "temperature": 0},
            )
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "ClientError")
            if code in RETRYABLE_CODES:
                raise RetryableProviderError(code) from exc
            raise ProviderRejected(code) from exc
        except BotoCoreError as exc:  # connection and read-timeout errors
            raise RetryableProviderError(type(exc).__name__) from exc
        text = resp["output"]["message"]["content"][0]["text"]
        usage = resp.get("usage", {})
        return Completion(
            text=text,
            prompt_tokens=int(usage.get("inputTokens", estimate_tokens(instruction))),
            completion_tokens=int(usage.get("outputTokens", estimate_tokens(text))),
        )

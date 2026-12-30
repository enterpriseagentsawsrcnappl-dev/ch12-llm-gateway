"""LLM gateway pipeline. One plain function-calling pipeline; no LangGraph, because there is no
workflow branch or approval gate in this PRD.

Per call: resolve tenant -> check request budget -> select profile from classification ->
check tenant budget -> call provider with bounded retries -> on exhausted retries, fall back to
the offline profile and flag it -> record usage -> validate structured output -> mask -> return.
Refusals and failures are audited too. The audit row holds metadata only, never prompt text.
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Protocol

from app.config import Settings
from app.llm import BedrockModel, Completion, OfflineModel, ModelProvider, ProviderRejected, RetryableProviderError
from app.store import Store
from app.tools import (
    GatewayError,
    ModelProfile,
    build_profiles,
    check_request_budget,
    check_tenant_budget,
    estimate_tokens,
    get_tenant,
    mask_sensitive,
    mask_value,
    record_call,
    record_usage,
    select_profile,
    validate_against_schema,
)

log = logging.getLogger("gateway")


@dataclass(frozen=True)
class GatewayRequest:
    prompt: str
    classification: str
    max_output_tokens: int = 256
    schema: dict[str, Any] | None = None
    purpose: str = "general"


@dataclass(frozen=True)
class GatewayResponse:
    request_id: str
    text: str
    structured: Any
    classification: str
    model_profile: str
    provider: str
    model_id: str
    fallback_used: bool
    attempts: int
    prompt_tokens: int
    completion_tokens: int


class MetricsSink(Protocol):
    def emit(self, name: str, value: float, dims: dict[str, str]) -> None: ...


class LogMetrics:
    """Writes metrics as JSON log lines. Dimensions carry no tenant or personal data."""

    def emit(self, name: str, value: float, dims: dict[str, str]) -> None:
        log.info(json.dumps({"metric": name, "value": value, **dims}))


class CloudWatchMetrics:
    """Publishes to Amazon CloudWatch (GATEWAY_METRICS_SINK=cloudwatch). Not exercised offline."""

    def __init__(self, settings: Settings, client: Any | None = None) -> None:
        if client is None:
            import boto3

            client = boto3.client("cloudwatch", region_name=settings.aws_region)
        self._client = client
        self._namespace = settings.cloudwatch_namespace

    def emit(self, name: str, value: float, dims: dict[str, str]) -> None:
        self._client.put_metric_data(
            Namespace=self._namespace,
            MetricData=[{
                "MetricName": name,
                "Value": float(value),
                "Unit": "None",
                "Dimensions": [{"Name": k, "Value": v} for k, v in dims.items()],
            }],
        )


class ModelGateway:
    def __init__(
        self,
        store: Store,
        profiles: dict[str, ModelProfile],
        providers: dict[str, ModelProvider],
        settings: Settings,
        metrics: MetricsSink,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.store = store
        self.profiles = profiles
        self.providers = providers
        self.settings = settings
        self.metrics = metrics
        self.sleep = sleep

    def invoke(self, tenant_id: str, req: GatewayRequest) -> GatewayResponse:
        request_id = str(uuid.uuid4())
        audit: dict[str, Any] = {
            "request_id": request_id, "tenant_id": tenant_id,
            "classification": req.classification, "purpose": req.purpose,
        }
        try:
            resp = self._run(request_id, tenant_id, req, audit)
        except GatewayError as exc:
            audit["outcome"] = exc.code
            record_call(self.store, audit)
            self.metrics.emit("gateway.refused", 1, {"outcome": exc.code, "classification": req.classification})
            raise
        audit["outcome"] = "ok"
        record_call(self.store, audit)
        self.metrics.emit("gateway.requests", 1, {"profile": resp.model_profile, "classification": req.classification})
        if resp.fallback_used:
            self.metrics.emit("gateway.fallback", 1, {"profile": resp.model_profile})
        return resp

    def _run(self, request_id: str, tenant_id: str, req: GatewayRequest, audit: dict[str, Any]) -> GatewayResponse:
        tenant = get_tenant(self.store, tenant_id)
        schema_text = json.dumps(req.schema) if req.schema is not None else ""
        needed = estimate_tokens(req.prompt + schema_text) + req.max_output_tokens
        check_request_budget(needed, self.settings.per_request_token_budget)
        profile = select_profile(self.profiles, req.classification)
        audit["profile"] = profile.name
        check_tenant_budget(self.store, tenant, needed)  # refused before any provider call

        completion, provider_name, served, attempts, fallback_used = self._call_with_retries(profile, req)
        total = completion.prompt_tokens + completion.completion_tokens
        record_usage(self.store, tenant_id, total)  # tokens were consumed, so bill them even if output is rejected
        audit.update(
            profile=served.name, provider=provider_name, model_id=served.model_id,
            fallback_used=fallback_used, attempts=attempts,
            prompt_tokens=completion.prompt_tokens, completion_tokens=completion.completion_tokens,
        )
        structured, text = self._shape_output(completion.text, req.schema)
        return GatewayResponse(
            request_id=request_id, text=text, structured=structured, classification=req.classification,
            model_profile=served.name, provider=provider_name, model_id=served.model_id,
            fallback_used=fallback_used, attempts=attempts,
            prompt_tokens=completion.prompt_tokens, completion_tokens=completion.completion_tokens,
        )

    def _provider_call(self, profile: ModelProfile, req: GatewayRequest) -> Completion:
        provider = self.providers.get(profile.provider)
        if provider is None:
            raise GatewayError(503, "MODEL_PROVIDER_UNAVAILABLE", f"provider '{profile.provider}' is not configured")
        return provider.complete(profile.model_id, req.prompt, req.max_output_tokens, req.schema)

    def _call_with_retries(self, profile: ModelProfile, req: GatewayRequest):
        """Retry only RetryableProviderError, up to max_attempts, with exponential backoff.
        A non-retryable error is reported at once. When retries run out, fall back to the offline profile."""
        max_attempts = self.settings.max_attempts
        for attempt in range(1, max_attempts + 1):
            try:
                completion = self._provider_call(profile, req)
                return completion, profile.provider, profile, attempt, False
            except ProviderRejected as exc:
                raise GatewayError(502, "PROVIDER_REJECTED", f"the model provider rejected the request ({exc})") from exc
            except RetryableProviderError as exc:
                log.warning("provider %s attempt %d failed: %s", profile.provider, attempt, exc)
                if attempt < max_attempts:
                    self.sleep(self.settings.backoff_base_seconds * (2 ** (attempt - 1)))
        if profile.name == "offline-local":
            raise GatewayError(503, "MODEL_PROVIDER_UNAVAILABLE", "the model provider is unavailable")
        fallback = self.profiles["offline-local"]
        try:
            completion = self._provider_call(fallback, req)
        except RetryableProviderError as exc:
            raise GatewayError(503, "MODEL_PROVIDER_UNAVAILABLE", "the model provider is unavailable") from exc
        return completion, fallback.provider, fallback, max_attempts, True

    @staticmethod
    def _shape_output(raw: str, schema: dict[str, Any] | None) -> tuple[Any, str]:
        if schema is None:
            return None, mask_sensitive(raw)
        try:
            value = json.loads(raw)
        except ValueError as exc:
            raise GatewayError(502, "STRUCTURED_OUTPUT_INVALID", "model output is not valid JSON") from exc
        errors = validate_against_schema(value, schema)
        if errors:
            raise GatewayError(502, "STRUCTURED_OUTPUT_INVALID",
                               "model output does not match the schema: " + "; ".join(errors[:5]))
        masked = mask_value(value)
        return masked, json.dumps(masked)


def build_gateway(settings: Settings, store: Store, bedrock_client: Any | None = None) -> ModelGateway:
    profiles = build_profiles(settings.model_provider, settings.bedrock_model_id, settings.bedrock_confidential_model_id)
    providers: dict[str, ModelProvider] = {"offline": OfflineModel()}
    if settings.model_provider == "bedrock":
        providers["bedrock"] = BedrockModel(settings, bedrock_client)
    metrics: MetricsSink = CloudWatchMetrics(settings) if settings.metrics_sink == "cloudwatch" else LogMetrics()
    return ModelGateway(store, profiles, providers, settings, metrics)

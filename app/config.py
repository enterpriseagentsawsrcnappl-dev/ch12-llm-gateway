"""Runtime settings, read from environment variables (12-factor).

When GATEWAY_CONFIG_SOURCE=ssm, two values are read from AWS Systems Manager Parameter Store
under GATEWAY_SSM_PARAMETER_PREFIX and override the environment. That path is not exercised
by the offline tests (see README, "Not exercised").
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from pydantic_settings import BaseSettings, SettingsConfigDict

# Parameter Store suffix -> (Settings field, cast)
SSM_OVERRIDES: dict[str, tuple[str, type]] = {
    "per-request-token-budget": ("per_request_token_budget", int),
    "bedrock-model-id": ("bedrock_model_id", str),
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="GATEWAY_", extra="ignore")

    database_url: str | None = None                  # None: in-memory store (tests, local demo)
    model_provider: str = "offline"                  # "offline" or "bedrock"
    bedrock_model_id: str = "anthropic.claude-3-5-haiku-20241022-v1:0"
    bedrock_confidential_model_id: str = "anthropic.claude-3-5-haiku-20241022-v1:0"
    aws_region: str = "us-east-1"
    config_source: str = "env"                       # "env" or "ssm"
    ssm_parameter_prefix: str = "/agentic/llm-gateway"
    per_request_token_budget: int = 4000             # prompt estimate + max output, per call
    max_attempts: int = 3                            # bounded provider attempts per call
    backoff_base_seconds: float = 0.2                # doubles on each retry
    metrics_sink: str = "log"                        # "log" or "cloudwatch"
    cloudwatch_namespace: str = "AgenticPlatform/LLMGateway"


def apply_ssm_overrides(settings: Settings, client: Any) -> Settings:
    """Return settings with Parameter Store values applied. `client` is a boto3 SSM client."""
    updates: dict[str, Any] = {}
    for suffix, (field, cast) in SSM_OVERRIDES.items():
        resp = client.get_parameter(Name=f"{settings.ssm_parameter_prefix}/{suffix}")
        updates[field] = cast(resp["Parameter"]["Value"])
    return settings.model_copy(update=updates)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.config_source == "ssm":
        import boto3

        settings = apply_ssm_overrides(settings, boto3.client("ssm", region_name=settings.aws_region))
    return settings

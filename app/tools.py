"""Gateway policy and bookkeeping: routing profiles, budgets, masking, schema checks, usage records.

These are plain functions. The REST routes and the MCP tools both call them. Tenant identity
comes from the caller (the X-Tenant-Id header, or the host-verified tenant_id for MCP), never
from the prompt or from model output. Prompt text is never written to the store.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any

from app.store import Store

CLASSIFICATIONS = ("public", "internal", "confidential")
OFFLINE_MODEL_ID = "offline-extractive-v1"
# Order in which profiles are tried. The first enabled profile approved for the classification wins.
PROFILE_ORDER = ("bedrock-standard", "bedrock-confidential", "offline-local")


class GatewayError(Exception):
    """A refusal or failure with an HTTP status and a stable code (error envelope: code, message)."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


@dataclass(frozen=True)
class ModelProfile:
    name: str
    provider: str            # "offline" or "bedrock"
    model_id: str
    approved_for: frozenset[str]
    enabled: bool


def build_profiles(model_provider: str, standard_model_id: str, confidential_model_id: str) -> dict[str, ModelProfile]:
    """Profiles from the classification policy. Cloud profiles exist only when the provider is bedrock."""
    cloud = model_provider == "bedrock"
    return {
        "bedrock-standard": ModelProfile(
            "bedrock-standard", "bedrock", standard_model_id, frozenset({"public", "internal"}), cloud
        ),
        "bedrock-confidential": ModelProfile(
            "bedrock-confidential", "bedrock", confidential_model_id, frozenset({"confidential"}), cloud
        ),
        # The local offline model runs inside the platform boundary, so it is approved for all classes.
        "offline-local": ModelProfile("offline-local", "offline", OFFLINE_MODEL_ID, frozenset(CLASSIFICATIONS), True),
    }


def select_profile(profiles: dict[str, ModelProfile], classification: str) -> ModelProfile:
    """Deny by default: an unknown classification or no approved profile is a refusal."""
    if classification not in CLASSIFICATIONS:
        raise GatewayError(403, "CLASSIFICATION_DENIED", "unknown data classification")
    for name in PROFILE_ORDER:
        profile = profiles[name]
        if profile.enabled and classification in profile.approved_for:
            return profile
    raise GatewayError(403, "CLASSIFICATION_DENIED", "no approved model profile for this classification")


def estimate_tokens(text: str) -> int:
    """Rough token count (about four characters per token), never less than one."""
    return max(1, math.ceil(len(text) / 4))


def check_request_budget(requested_tokens: int, per_request_budget: int) -> None:
    if requested_tokens > per_request_budget:
        raise GatewayError(
            429, "REQUEST_TOKEN_BUDGET_EXCEEDED",
            f"request needs about {requested_tokens} tokens; the per-request budget is {per_request_budget}",
        )


def get_tenant(store: Store, tenant_id: str) -> dict[str, Any]:
    tenant = store.get("tenant", tenant_id)
    if tenant is None:
        raise GatewayError(403, "TENANT_UNKNOWN", "tenant is not registered")
    return tenant


def tenant_tokens_used(store: Store, tenant_id: str) -> int:
    rec = store.get("tenant_usage", tenant_id)
    return int(rec["tokens_used"]) if rec else 0


def check_tenant_budget(store: Store, tenant: dict[str, Any], requested_tokens: int) -> None:
    """Worst case: tokens already used plus this request's estimate must fit the tenant budget."""
    used = tenant_tokens_used(store, tenant["id"])
    if used + requested_tokens > tenant["token_budget"]:
        raise GatewayError(
            429, "TENANT_TOKEN_BUDGET_EXCEEDED",
            f"tenant token budget of {tenant['token_budget']} would be exceeded",
        )


def record_usage(store: Store, tenant_id: str, tokens: int) -> int:
    return store.increment("tenant_usage", tenant_id, "tokens_used", tokens)


def record_call(store: Store, entry: dict[str, Any]) -> dict[str, Any]:
    return store.put("gateway_call", entry)


def list_calls(store: Store, tenant_id: str) -> list[dict[str, Any]]:
    return [c for c in store.list("gateway_call") if c.get("tenant_id") == tenant_id]


CARD_RE = re.compile(r"\b\d(?:[ -]?\d){12,18}\b")  # 13-19 digits
EMAIL_RE = re.compile(r"\b[\w.+-]+@([\w-]+\.[\w.-]+)\b")
PHONE_RE = re.compile(r"\b\d{3}[-. ]\d{3}[-. ]\d{4}\b")


def mask_sensitive(text: str) -> str:
    """Mask card-like numbers, email addresses and phone numbers before a reply or log line."""
    text = CARD_RE.sub(lambda m: "**** **** **** " + re.sub(r"\D", "", m.group(0))[-4:], text)
    text = EMAIL_RE.sub(lambda m: "***@" + m.group(1), text)
    return PHONE_RE.sub("***-***-****", text)


def mask_value(value: Any) -> Any:
    """Apply mask_sensitive to every string inside a parsed JSON value."""
    if isinstance(value, str):
        return mask_sensitive(value)
    if isinstance(value, list):
        return [mask_value(v) for v in value]
    if isinstance(value, dict):
        return {k: mask_value(v) for k, v in value.items()}
    return value


_JSON_TYPES: dict[str, Any] = {
    "object": dict, "array": list, "string": str, "boolean": bool,
    "integer": int, "number": (int, float), "null": type(None),
}


def validate_against_schema(value: Any, schema: dict[str, Any], path: str = "$") -> list[str]:
    """Check a value against the JSON Schema subset the API accepts: type, enum, properties, required, items."""
    if "enum" in schema and value not in schema["enum"]:
        return [f"{path}: not one of the allowed values"]
    expected = schema.get("type")
    if expected:
        is_bool_number = isinstance(value, bool) and expected in ("integer", "number")
        if is_bool_number or not isinstance(value, _JSON_TYPES[expected]):
            return [f"{path}: expected {expected}"]
    errors: list[str] = []
    if isinstance(value, dict):
        for key in schema.get("required", []):
            if key not in value:
                errors.append(f"{path}.{key}: required")
        for key, sub in schema.get("properties", {}).items():
            if key in value:
                errors.extend(validate_against_schema(value[key], sub, f"{path}.{key}"))
    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value):
            errors.extend(validate_against_schema(item, schema["items"], f"{path}[{i}]"))
    return errors

"""HTTP API for the LLM gateway. Swagger UI is served at /docs, OpenAPI at /openapi.json.

The tenant comes from the X-Tenant-Id header, set by the platform's edge layer, never from the body.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Literal

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app import mcp_server
from app.agent import GatewayRequest, ModelGateway, build_gateway
from app.config import Settings, get_settings
from app.seed import seed
from app.store import Store, build_store
from app.tools import GatewayError, get_tenant, list_calls, tenant_tokens_used

_state: dict[str, Any] = {}


def configure(settings: Settings, store: Store) -> None:
    """Wire the gateway. Called at startup, and directly by the tests."""
    seed(store)
    gateway = build_gateway(settings, store)
    _state["settings"] = settings
    _state["store"] = store
    _state["gateway"] = gateway
    mcp_server.bind_gateway(gateway)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure(settings, build_store(settings.database_url))
    yield


app = FastAPI(
    title="LLM Gateway (ch12)",
    version="0.1.0",
    description="Routes model calls by data classification, retries transient failures, falls back to a "
                "local offline model, and enforces per-request and per-tenant token budgets.",
    lifespan=lifespan,
)


class CompletionIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    prompt: str = Field(min_length=1, max_length=8000, description="The prompt to send through the gateway.",
                        examples=["Summarise the approved retention policy for customer records."])
    classification: Literal["public", "internal", "confidential"] = Field(
        description="Data classification. Selects the approved model profile.")
    max_output_tokens: int = Field(default=256, ge=1, le=2000, description="Upper bound on the model's output tokens.")
    schema_: dict[str, Any] | None = Field(
        default=None, alias="schema",
        description="Optional JSON Schema. When set, the output must be a JSON value that validates against it.")
    purpose: str = Field(default="general", min_length=1, max_length=40, description="Free-text label for the audit row.")


class UsageOut(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class CompletionOut(BaseModel):
    request_id: str
    text: str = Field(description="Masked answer text. For structured requests, the JSON encoding of the output.")
    structured: Any | None = Field(default=None, description="Validated structured output, when a schema was given.")
    classification: str
    model_profile: str = Field(description="The profile that answered (for example offline-local).")
    provider: str
    model_id: str
    fallback_used: bool = Field(description="True when the offline model answered because the provider failed.")
    attempts: int = Field(description="Provider attempts made before the answer.")
    usage: UsageOut


class TenantUsageOut(BaseModel):
    tenant_id: str
    name: str
    token_budget: int
    tokens_used: int
    tokens_remaining: int


class CallOut(BaseModel):
    request_id: str
    classification: str
    purpose: str
    outcome: str = Field(description="ok, or the refusal or failure code.")
    model_profile: str | None = None
    provider: str | None = None
    model_id: str | None = None
    fallback_used: bool | None = None
    attempts: int | None = None
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class ProfileOut(BaseModel):
    name: str
    provider: str
    model_id: str
    approved_for: list[str]
    enabled: bool


class ReadyOut(BaseModel):
    status: str
    model_provider: str
    store: str
    enabled_profiles: list[str]


class ErrorOut(BaseModel):
    code: str
    message: str


def get_gateway() -> ModelGateway:
    return _state["gateway"]


def get_store() -> Store:
    return _state["store"]


def get_tenant_id(request: Request) -> str:
    """The verified tenant comes from the X-Tenant-Id header set by the edge layer, never from the body."""
    tenant_id = request.headers.get("X-Tenant-Id")
    if not tenant_id:
        raise GatewayError(401, "unauthenticated", "X-Tenant-Id header is required")
    return tenant_id


@app.exception_handler(GatewayError)
async def gateway_error(request: Request, exc: GatewayError) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"code": exc.code, "message": exc.message})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    detail = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors())
    return JSONResponse(status_code=422, content={"code": "validation_error", "message": detail})


@app.get("/health/live", tags=["health"], summary="Liveness probe")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"], summary="Readiness probe", response_model=ReadyOut)
def ready(gateway: ModelGateway = Depends(get_gateway)) -> ReadyOut:
    settings: Settings = _state["settings"]
    return ReadyOut(
        status="ok", model_provider=settings.model_provider,
        store="postgres" if settings.database_url else "memory",
        enabled_profiles=sorted(p.name for p in gateway.profiles.values() if p.enabled),
    )


@app.post("/v1/completions", response_model=CompletionOut, tags=["completions"],
          summary="Send a prompt through the gateway (routing, retries, fallback, budgets)",
          responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 422: {"model": ErrorOut},
                     429: {"model": ErrorOut}, 502: {"model": ErrorOut}, 503: {"model": ErrorOut}})
def create_completion(body: CompletionIn, tenant_id: str = Depends(get_tenant_id),
                      gateway: ModelGateway = Depends(get_gateway)) -> CompletionOut:
    resp = gateway.invoke(tenant_id, GatewayRequest(
        prompt=body.prompt, classification=body.classification, max_output_tokens=body.max_output_tokens,
        schema=body.schema_, purpose=body.purpose,
    ))
    return CompletionOut(
        request_id=resp.request_id, text=resp.text, structured=resp.structured,
        classification=resp.classification, model_profile=resp.model_profile, provider=resp.provider,
        model_id=resp.model_id, fallback_used=resp.fallback_used, attempts=resp.attempts,
        usage=UsageOut(prompt_tokens=resp.prompt_tokens, completion_tokens=resp.completion_tokens,
                       total_tokens=resp.prompt_tokens + resp.completion_tokens),
    )


@app.get("/v1/usage", response_model=TenantUsageOut, tags=["usage"],
         summary="Token budget and usage for the verified tenant (FinOps view)",
         responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
def tenant_usage(tenant_id: str = Depends(get_tenant_id), store: Store = Depends(get_store)) -> TenantUsageOut:
    tenant = get_tenant(store, tenant_id)
    used = tenant_tokens_used(store, tenant_id)
    return TenantUsageOut(tenant_id=tenant_id, name=tenant["name"], token_budget=tenant["token_budget"],
                          tokens_used=used, tokens_remaining=max(0, tenant["token_budget"] - used))


@app.get("/v1/calls", response_model=list[CallOut], tags=["usage"],
         summary="Audit rows for the verified tenant's gateway calls (no prompt text)",
         responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}})
def tenant_calls(tenant_id: str = Depends(get_tenant_id), store: Store = Depends(get_store)) -> list[CallOut]:
    get_tenant(store, tenant_id)
    rows = list_calls(store, tenant_id)
    return [CallOut(**{k: row.get(k) for k in CallOut.model_fields}) for row in rows]


@app.get("/v1/routing/profiles", response_model=list[ProfileOut], tags=["routing"],
         summary="Model profiles and the classifications each one is approved for")
def routing_profiles(gateway: ModelGateway = Depends(get_gateway)) -> list[ProfileOut]:
    return [ProfileOut(name=p.name, provider=p.provider, model_id=p.model_id,
                       approved_for=sorted(p.approved_for), enabled=p.enabled)
            for p in gateway.profiles.values()]

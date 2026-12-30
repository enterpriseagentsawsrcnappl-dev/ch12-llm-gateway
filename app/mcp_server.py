"""MCP server exposing the gateway tools (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
The gateway is injected by the host (bind_gateway). The tenant is always a host-verified
argument (tenant_id), never something the model writes into the prompt.
"""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from mcp.server.fastmcp import FastMCP

from app.agent import GatewayRequest, ModelGateway, build_gateway
from app.config import get_settings
from app.store import build_store
from app.tools import get_tenant, tenant_tokens_used

mcp = FastMCP("llm-gateway")
_gateway: ModelGateway | None = None


def bind_gateway(gateway: ModelGateway) -> None:
    global _gateway
    _gateway = gateway


def _g() -> ModelGateway:
    global _gateway
    if _gateway is None:
        settings = get_settings()
        bind_gateway(build_gateway(settings, build_store(settings.database_url)))
    assert _gateway is not None
    return _gateway


@mcp.tool(name="completion.create")
def completion_create(tenant_id: str, prompt: str, classification: str, max_output_tokens: int = 256) -> dict[str, Any]:
    """Send a prompt through the gateway. Classification (public, internal or confidential) selects the approved model profile."""
    resp = _g().invoke(tenant_id, GatewayRequest(
        prompt=prompt, classification=classification, max_output_tokens=max_output_tokens, purpose="mcp",
    ))
    return asdict(resp)


@mcp.tool(name="usage.summary")
def usage_summary(tenant_id: str) -> dict[str, Any]:
    """Token budget and tokens used so far for a verified tenant."""
    store = _g().store
    tenant = get_tenant(store, tenant_id)
    used = tenant_tokens_used(store, tenant_id)
    return {"tenant_id": tenant_id, "token_budget": tenant["token_budget"], "tokens_used": used,
            "tokens_remaining": max(0, tenant["token_budget"] - used)}


@mcp.tool(name="routing.profiles")
def routing_profiles() -> list[dict[str, Any]]:
    """Model profiles, the classifications each one is approved for, and whether it is enabled."""
    return [
        {"name": p.name, "provider": p.provider, "model_id": p.model_id,
         "approved_for": sorted(p.approved_for), "enabled": p.enabled}
        for p in _g().profiles.values()
    ]


if __name__ == "__main__":
    mcp.run()

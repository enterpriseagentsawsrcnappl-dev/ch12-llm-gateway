"""MCP server: tool list and one call per tool, using the same gateway as the REST routes."""

import asyncio

from app import main, mcp_server
from app.config import Settings
from app.store import MemoryStore


def _tool_names():
    return {t.name for t in asyncio.run(mcp_server.mcp.list_tools())}


def _configure():
    main.configure(Settings(model_provider="offline"), MemoryStore())


def test_mcp_server_exposes_the_three_gateway_tools():
    assert _tool_names() == {"completion.create", "usage.summary", "routing.profiles"}


def test_mcp_completion_tool_uses_the_bound_gateway():
    _configure()
    result = asyncio.run(mcp_server.mcp.call_tool(
        "completion.create",
        {"tenant_id": "TEN-100001", "prompt": "retention policy", "classification": "public"},
    ))
    assert "offline-local" in str(result)
    assert "fallback_used" in str(result)


def test_mcp_usage_tool_reports_budget_for_the_tenant():
    _configure()
    result = asyncio.run(mcp_server.mcp.call_tool("usage.summary", {"tenant_id": "TEN-100002"}))
    assert "1000" in str(result)


def test_mcp_routing_tool_lists_profiles():
    _configure()
    result = asyncio.run(mcp_server.mcp.call_tool("routing.profiles", {}))
    assert "bedrock-confidential" in str(result)

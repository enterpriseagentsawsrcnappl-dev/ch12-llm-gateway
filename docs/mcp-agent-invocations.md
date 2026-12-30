# MCP and agent invocations

Agents and tools reach the gateway in two ways. Both call the same `ModelGateway.invoke`, so the
routing, budgets, retries, fallback flag and audit trail are identical.

```mermaid
sequenceDiagram
  participant Agent as "Agent loop (outside this chapter)"
  participant MCP as "FastMCP server (stdio)"
  participant HTTP as "REST API"
  participant GW as "ModelGateway.invoke"
  Agent->>MCP: tools/call completion.create (tenant_id, prompt, classification)
  MCP->>GW: invoke(tenant_id, GatewayRequest(purpose="mcp"))
  GW-->>MCP: GatewayResponse as dict
  MCP-->>Agent: text, model_profile, fallback_used, usage
  Agent->>HTTP: POST /v1/completions (X-Tenant-Id header)
  HTTP->>GW: invoke(tenant, GatewayRequest(purpose from body))
  GW-->>HTTP: GatewayResponse
  HTTP-->>Agent: 200 CompletionOut
```

## MCP tools

| Tool | Arguments | Returns |
|---|---|---|
| `completion.create` | `tenant_id`, `prompt`, `classification`, `max_output_tokens` | The gateway response, including `model_profile`, `fallback_used`, `attempts`, token counts |
| `usage.summary` | `tenant_id` | Token budget, tokens used, tokens remaining |
| `routing.profiles` | none | Profiles, providers, approved classifications, enabled flag |

The tenant is an argument the host verifies before it calls the tool. The model never supplies it.
Refusals surface as MCP tool errors with the gateway code in the message.

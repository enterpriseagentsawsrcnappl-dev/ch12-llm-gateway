# Architecture

The gateway is the single entry point for model calls in the platform. Application teams call it
instead of a model SDK. It decides which profile may serve a request, from the data classification,
and it enforces the token budgets, the retry bounds, and the fallback rule.

```mermaid
flowchart LR
  Caller["Application team or agent"] -->|"X-Tenant-Id, POST /v1/completions"| API["FastAPI routes (main.py)"]
  MCPClient["MCP client"] -->|"stdio: completion.create"| MCP["FastMCP server (mcp_server.py)"]
  API --> GW["ModelGateway (agent.py)"]
  MCP --> GW
  GW --> Tools["Policy and bookkeeping (tools.py)"]
  GW --> Profiles{"Profile by classification"}
  Profiles -- "public, internal" --> BS["bedrock-standard"]
  Profiles -- "confidential" --> BC["bedrock-confidential"]
  Profiles -- "any, offline mode" --> OL["offline-local"]
  BS --> Bedrock["Amazon Bedrock Converse (llm.py)"]
  BC --> Bedrock
  OL --> Offline["OfflineModel (llm.py)"]
  GW -. "fallback after retries" .-> OL
  GW --> Store[("Store: tenant, tenant_usage, gateway_call")]
  GW --> Metrics["Metrics sink: log or CloudWatch"]
  Config["Settings (config.py)"] -.-> GW
  SSM["Parameter Store"] -.->|"config_source=ssm"| Config
```

## Components

| Module | Role |
|---|---|
| `app/config.py` | Settings from `GATEWAY_*` variables. Optional overrides from Parameter Store. |
| `app/tools.py` | Profiles, classification routing, token budgets, masking, JSON Schema checks, usage records. Plain functions, shared by REST and MCP. |
| `app/llm.py` | Provider adapters behind one `complete()` call: `OfflineModel` and `BedrockModel`. Maps provider errors to `RetryableProviderError` or `ProviderRejected`. |
| `app/agent.py` | The gateway pipeline (`ModelGateway`), the audit trail, and the metrics sinks. |
| `app/store.py` | `MemoryStore` for tests, `PostgresStore` (JSONB, pgvector image) for compose. |
| `app/main.py` | REST API with typed models, tags, summaries, and the error envelope. |
| `app/mcp_server.py` | FastMCP tools that call the same gateway. |
| `app/seed.py` | Two synthetic tenants with budgets. |

## Design decisions

- **Plain pipeline, not LangGraph.** The PRD has no workflow branch and no approval gate, so the
  pipeline is a sequence of function calls. LangGraph would add a dependency without a use.
- **Tenant from the header, never the body.** The edge layer sets `X-Tenant-Id`. Model output and
  prompt text cannot change the tenant.
- **Deny by default.** An unknown tenant, an unknown classification, or no approved profile is a
  refusal, and the refusal is audited.
- **Offline profile approved for all classes.** It runs inside the platform boundary, so a
  confidential request may fall back to it without leaving that boundary.
- **Audit rows hold metadata only.** Prompt text is never stored or logged.

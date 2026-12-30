# Agentic flow (gateway decision path)

The gateway is not an agent. It makes no decisions about content, and it takes no actions beyond
the model call and its bookkeeping. This page shows the decision path an agent loop sees when it
calls the gateway.

```mermaid
flowchart TD
  Start["invoke(tenant, request)"] --> Tenant{"tenant registered?"}
  Tenant -- "no" --> R1["refuse 403 TENANT_UNKNOWN"]
  Tenant -- "yes" --> Req{"request within per-request budget?"}
  Req -- "no" --> R2["refuse 429 REQUEST_TOKEN_BUDGET_EXCEEDED"]
  Req -- "yes" --> Cls{"approved profile for classification?"}
  Cls -- "no" --> R3["refuse 403 CLASSIFICATION_DENIED"]
  Cls -- "yes" --> Ten{"within tenant budget?"}
  Ten -- "no" --> R4["refuse 429 TENANT_TOKEN_BUDGET_EXCEEDED"]
  Ten -- "yes" --> Call["provider call, attempt 1"]
  Call --> Ok{"success?"}
  Ok -- "yes" --> Out["record usage, shape output"]
  Ok -- "non-retryable" --> R5["fail 502 PROVIDER_REJECTED"]
  Ok -- "retryable" --> More{"attempts left?"}
  More -- "yes" --> Back["backoff, next attempt"] --> Call
  More -- "no" --> Cloud{"was it a cloud profile?"}
  Cloud -- "no" --> R6["fail 503 MODEL_PROVIDER_UNAVAILABLE"]
  Cloud -- "yes" --> FB["offline-local answer, fallback_used = true"] --> Out
  Out --> Schema{"schema given?"}
  Schema -- "yes, invalid" --> R7["fail 502 STRUCTURED_OUTPUT_INVALID"]
  Schema -- "no, or valid" --> Done["mask, audit, return"]
```

## Rules an agent can rely on

- Every budget and routing refusal happens before any provider call.
- The fallback is the only extra model call, and it stays on the in-platform offline model.
- Non-retryable errors are never retried and never routed to fallback.
- A fallback answer always says `fallback_used: true` and names `offline-local`.
- Each call makes at most `GATEWAY_MAX_ATTEMPTS` provider attempts.

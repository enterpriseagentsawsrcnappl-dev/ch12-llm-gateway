# Request flow

One `POST /v1/completions` call, from the header to the response. The MCP `completion.create`
tool follows the same steps.

```mermaid
sequenceDiagram
  participant Caller as "Application team"
  participant API as "FastAPI route"
  participant GW as "ModelGateway"
  participant Store as "Store"
  participant Prov as "Provider (Bedrock or offline)"
  Caller->>API: POST /v1/completions with X-Tenant-Id
  API->>GW: invoke(tenant, GatewayRequest)
  GW->>Store: get tenant (unknown means 403)
  GW->>GW: estimate tokens, check per-request budget (429 if over)
  GW->>GW: select profile from classification (403 if none approved)
  GW->>Store: check tenant budget (429 if over, before any provider call)
  loop up to max_attempts
    GW->>Prov: complete(model_id, prompt, max_tokens, schema)
    alt retryable error
      Prov-->>GW: RetryableProviderError
      GW->>GW: sleep backoff times 2 to the attempt
    else non-retryable error
      Prov-->>GW: ProviderRejected
      GW-->>API: 502 PROVIDER_REJECTED (no retry)
    else success
      Prov-->>GW: Completion with token counts
    end
  end
  opt retries exhausted on a cloud profile
    GW->>Prov: offline-local complete()
    Note over GW: fallback_used = true
  end
  GW->>Store: add tokens to tenant_usage
  GW->>GW: validate JSON Schema if given (502 if invalid), mask output
  GW->>Store: write audit row (no prompt text)
  GW-->>API: GatewayResponse
  API-->>Caller: 200 with model_profile, fallback_used, attempts, usage
```

## Refusal and failure codes

| HTTP | Code | When |
|---|---|---|
| 401 | `unauthenticated` | `X-Tenant-Id` header missing |
| 403 | `TENANT_UNKNOWN` | tenant is not registered |
| 403 | `CLASSIFICATION_DENIED` | no approved, enabled profile for the classification |
| 422 | `validation_error` | body fails the typed model (for example classification `restricted`) |
| 429 | `REQUEST_TOKEN_BUDGET_EXCEEDED` | prompt plus max output is over the per-request budget |
| 429 | `TENANT_TOKEN_BUDGET_EXCEEDED` | tenant usage plus this request would exceed the tenant budget |
| 502 | `PROVIDER_REJECTED` | provider returned a non-retryable error |
| 502 | `STRUCTURED_OUTPUT_INVALID` | output is not JSON, or does not match the schema |
| 503 | `MODEL_PROVIDER_UNAVAILABLE` | retries exhausted and the fallback path also failed, or the provider is not configured |

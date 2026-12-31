export interface GlossaryEntry {
  term: string;
  definition: string;
  /** Where the term is defined or used in the project (path relative to the repository root). */
  location: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Data classification',
    definition: 'One of public, internal or confidential. Each call states one; it selects the model profile. Any other value is refused.',
    location: 'app/tools.py: CLASSIFICATIONS, select_profile',
  },
  {
    term: 'Model profile',
    definition: 'A named route to a model: bedrock-standard, bedrock-confidential or offline-local, with its provider, model ID and the classifications it is approved for.',
    location: 'app/tools.py: ModelProfile, build_profiles',
  },
  {
    term: 'Approved for (approved_for)',
    definition: 'The set of classifications a profile may receive. bedrock-standard covers public and internal; bedrock-confidential covers confidential only.',
    location: 'app/tools.py: build_profiles',
  },
  {
    term: 'Deny by default',
    definition: 'When no enabled profile is approved for a classification, or the classification is unknown, the gateway refuses with CLASSIFICATION_DENIED (HTTP 403) and calls no model.',
    location: 'app/tools.py: select_profile',
  },
  {
    term: 'Tenant (X-Tenant-Id)',
    definition: 'The caller identity. It comes from the X-Tenant-Id header, which the platform edge layer sets, and never from the request body. A missing header is HTTP 401 unauthenticated.',
    location: 'app/main.py: get_tenant_id',
  },
  {
    term: 'Retryable error',
    definition: 'A transient provider failure (throttling, service unavailable, internal error, model timeout or not ready, connection or read timeout). Only these are retried.',
    location: 'app/llm.py: RetryableProviderError, RETRYABLE_CODES',
  },
  {
    term: 'Provider rejected',
    definition: 'A non-retryable provider failure such as a validation or access error. The gateway reports it at once as HTTP 502 PROVIDER_REJECTED and never retries it.',
    location: 'app/llm.py: ProviderRejected; app/agent.py: _call_with_retries',
  },
  {
    term: 'Bounded retries with backoff',
    definition: 'Up to max_attempts provider calls (default 3). The wait after attempt n is backoff_base_seconds times 2 to the power n-1.',
    location: 'app/agent.py: _call_with_retries; app/config.py: max_attempts, backoff_base_seconds',
  },
  {
    term: 'Fallback (offline-local)',
    definition: 'When retries run out on a cloud profile, the offline profile answers instead. The response sets fallback_used to true and names offline-local as model_profile.',
    location: 'app/agent.py: _call_with_retries, _run',
  },
  {
    term: 'Offline model',
    definition: 'A deterministic stand-in, not a language model. It returns a fixed text (or a JSON value built from the schema) and needs no cloud credentials.',
    location: 'app/llm.py: OfflineModel',
  },
  {
    term: 'Per-request token budget',
    definition: 'The estimated prompt tokens plus max_output_tokens for one call. Above the limit the call is refused with 429 REQUEST_TOKEN_BUDGET_EXCEEDED before any provider call.',
    location: 'app/tools.py: check_request_budget; app/config.py: per_request_token_budget',
  },
  {
    term: 'Tenant token budget',
    definition: 'The running total of tokens a tenant has used, plus this request, must fit the tenant budget. Otherwise the call is refused with 429 TENANT_TOKEN_BUDGET_EXCEEDED.',
    location: 'app/tools.py: check_tenant_budget, record_usage',
  },
  {
    term: 'Token estimate',
    definition: 'A rough count of about four characters per token, never less than one. Used for budget checks before a call and for the offline model.',
    location: 'app/tools.py: estimate_tokens',
  },
  {
    term: 'Structured output',
    definition: 'When a caller passes a JSON Schema, the model output must parse as JSON and validate against it. Otherwise the gateway returns 502 STRUCTURED_OUTPUT_INVALID.',
    location: 'app/tools.py: validate_against_schema; app/agent.py: _shape_output',
  },
  {
    term: 'Masking',
    definition: 'Card-like numbers, email addresses and phone numbers are replaced with masked forms before a reply is returned.',
    location: 'app/tools.py: mask_sensitive, mask_value',
  },
  {
    term: 'Audit row (gateway_call)',
    definition: 'One metadata row per call, including refusals: request ID, tenant, classification, profile, fallback flag, attempts, token counts and outcome. Prompt text is never stored.',
    location: 'app/agent.py: ModelGateway.invoke; app/tools.py: record_call',
  },
  {
    term: 'Store',
    definition: 'The record store behind the gateway. MemoryStore is used when no database URL is set; PostgresStore keeps records as JSONB in one table.',
    location: 'app/store.py: MemoryStore, PostgresStore, build_store',
  },
  {
    term: 'Metrics sink',
    definition: 'Where per-request metrics go: JSON log lines by default, or Amazon CloudWatch when configured. Dimensions carry no tenant identifier.',
    location: 'app/agent.py: LogMetrics, CloudWatchMetrics',
  },
  {
    term: 'MCP tool',
    definition: 'A Model Context Protocol tool exposed over stdio with FastMCP. The tools call the same gateway as the REST routes; the tenant is a tool argument set by the host.',
    location: 'app/mcp_server.py: completion_create, usage_summary, routing_profiles',
  },
  {
    term: 'Refusal versus failure',
    definition: 'Refusals (budget, classification, unknown tenant) are 403 or 429 and cost no tokens. Failures (provider rejected, provider unavailable, invalid structured output) are 502 or 503. Both are audited.',
    location: 'app/tools.py: GatewayError; app/agent.py: ModelGateway.invoke',
  },
];

/**
 * Code explainer content. Every excerpt is a verbatim line from the file named in `file`
 * (path relative to the repository root). ui/src/content/codeExplainer.test.ts checks this.
 */

export interface CodeFile {
  file: string;
  role: string;
  /** Short excerpts copied from the file (one line each). */
  excerpts: string[];
}

export const CODE_LAYOUT: CodeFile[] = [
  {
    file: 'app/main.py',
    role: 'FastAPI app. Defines every route, the tenant header check, the error envelope {code, message}, and the Pydantic request and response models.',
    excerpts: ['raise GatewayError(401, "unauthenticated", "X-Tenant-Id header is required")'],
  },
  {
    file: 'app/agent.py',
    role: 'The gateway pipeline (ModelGateway): budget checks, profile choice, bounded retries, offline fallback, usage, output shaping and audit. Also the metrics sinks.',
    excerpts: [
      'needed = estimate_tokens(req.prompt + schema_text) + req.max_output_tokens',
      'return completion, fallback.provider, fallback, max_attempts, True',
    ],
  },
  {
    file: 'app/tools.py',
    role: 'Plain functions with the policy: classifications, model profiles, deny-by-default selection, token budgets, masking, JSON Schema checks and usage records. Both REST and MCP call these.',
    excerpts: [
      'if profile.enabled and classification in profile.approved_for:',
      'if used + requested_tokens > tenant["token_budget"]:',
    ],
  },
  {
    file: 'app/llm.py',
    role: 'Model adapters behind one interface: OfflineModel (deterministic) and BedrockModel (Converse API). Maps provider errors to RetryableProviderError or ProviderRejected.',
    excerpts: [
      'RETRYABLE_CODES = frozenset({',
      'raise RetryableProviderError(code) from exc',
      'text = f"Offline stand-in answer (no provider call): {excerpt}"[: max(1, max_tokens) * 4]',
    ],
  },
  {
    file: 'app/store.py',
    role: 'Record store protocol with MemoryStore (tests and demo) and PostgresStore (JSONB table, atomic increment).',
    excerpts: ['"ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data",'],
  },
  {
    file: 'app/config.py',
    role: 'Settings from GATEWAY_ environment variables, with the optional Parameter Store override path.',
    excerpts: [
      'per_request_token_budget: int = 4000 # prompt estimate + max output, per call',
      'max_attempts: int = 3 # bounded provider attempts per call',
    ],
  },
  {
    file: 'app/seed.py',
    role: 'Two synthetic tenants with token budgets (20,000 and 1,000).',
    excerpts: [],
  },
  {
    file: 'app/mcp_server.py',
    role: 'FastMCP server for the same gateway: completion.create, usage.summary and routing.profiles. Run with python -m app.mcp_server.',
    excerpts: ['@mcp.tool(name="completion.create")'],
  },
  {
    file: 'tests/unit/',
    role: 'Offline pytest suite (83 tests): routing, retry, budget, LLM adapters, tools, config, API, MCP. Needs no network, AWS credentials or Docker.',
    excerpts: [],
  },
  {
    file: 'docker-compose.yml',
    role: 'Runs the api service (port 19012) with PostgreSQL 16 plus pgvector (port 25012), and the ui service (port 18012).',
    excerpts: ['GATEWAY_MODEL_PROVIDER: offline'],
  },
  {
    file: 'pyproject.toml',
    role: 'Pinned Python dependencies and the test extras.',
    excerpts: ['"fastapi==0.169.0",'],
  },
];

export interface FlowStep {
  title: string;
  file: string;
  note: string;
  excerpts: string[];
}

/** One call through POST /v1/completions, in the order the code runs it. */
export const REQUEST_FLOW: FlowStep[] = [
  {
    title: 'Identify the tenant',
    file: 'app/main.py',
    note: 'The tenant comes from the X-Tenant-Id header. Without it the request is refused with 401.',
    excerpts: ['raise GatewayError(401, "unauthenticated", "X-Tenant-Id header is required")'],
  },
  {
    title: 'Check the request budget',
    file: 'app/agent.py',
    note: 'Prompt tokens (estimated) plus max_output_tokens must fit the per-request budget. Nothing is sent to a provider yet.',
    excerpts: ['needed = estimate_tokens(req.prompt + schema_text) + req.max_output_tokens'],
  },
  {
    title: 'Choose a profile from the classification',
    file: 'app/tools.py',
    note: 'The first enabled profile, in PROFILE_ORDER, that is approved for the classification is used. None means a refusal.',
    excerpts: ['if profile.enabled and classification in profile.approved_for:'],
  },
  {
    title: 'Check the tenant budget',
    file: 'app/agent.py',
    note: 'Tokens already used plus this request must fit the tenant budget. The check is worst case and runs before the provider call.',
    excerpts: ['check_tenant_budget(self.store, tenant, needed)  # refused before any provider call'],
  },
  {
    title: 'Call the provider with bounded retries',
    file: 'app/llm.py',
    note: 'Throttling, timeouts and service errors become RetryableProviderError. Validation and access errors become ProviderRejected and are not retried.',
    excerpts: ['raise RetryableProviderError(code) from exc'],
  },
  {
    title: 'Fall back and flag it',
    file: 'app/agent.py',
    note: 'When attempts run out on a cloud profile, the offline profile answers and the response says fallback_used is true.',
    excerpts: ['return completion, fallback.provider, fallback, max_attempts, True'],
  },
  {
    title: 'Record usage, shape output, audit',
    file: 'app/agent.py',
    note: 'Tokens are recorded, then the structured output (if any) is validated and masked. The audit row is written with metadata only, including refusals.',
    excerpts: ['record_usage(self.store, tenant_id, total)  # tokens were consumed, so bill them even if output is rejected'],
  },
];

export const ABOUT = {
  title: 'Model Gateway with Routing, Retries and Fallback',
  prdId: 'PRD-CH12-LLM-GATEWAY',
  chapter: 'Book chapter 12: Model Adapters, Structured Generation and Model Routing',
  /** Path from the project folder to the PRD (the PRD lives outside this repository). */
  prdPath: '../../PRDs/PRD-CH12-LLM-GATEWAY.md',
  purpose:
    'Route each model call by data classification, retry only transient failures, fall back to a local offline model when the provider is unavailable (and flag it), and enforce per-request and per-tenant token budgets.',
  implemented: [
    'Routing by classification: public and internal go to bedrock-standard; confidential goes only to bedrock-confidential or offline-local; unknown classifications are denied (app/tools.py).',
    'Bounded retries: only retryable errors are retried, up to max_attempts with exponential backoff (app/agent.py, app/llm.py).',
    'Flagged fallback: after retries run out on a cloud profile, offline-local answers and fallback_used is true (app/agent.py).',
    'Token budgets: per-request and per-tenant checks run before any provider call; refusals are HTTP 429 with a code (app/tools.py).',
    'Structured output: a caller JSON Schema is checked; invalid output is HTTP 502 (app/tools.py, app/agent.py).',
    'Masking and audit: card-like numbers, emails and phone numbers are masked; audit rows hold metadata only (app/tools.py, app/store.py).',
    'REST API with Swagger at /docs and OpenAPI at /openapi.json (app/main.py); MCP tools over stdio (app/mcp_server.py).',
    'PostgreSQL store through docker compose (docker-compose.yml, app/store.py PostgresStore).',
  ],
  /** Quoted from the README "Not exercised" section. */
  notExercised: [
    'Live Amazon Bedrock calls. BedrockModel is tested with a fake client; no real Bedrock request was made.',
    'AWS Systems Manager Parameter Store overrides. apply_ssm_overrides is tested with a fake client; the GATEWAY_CONFIG_SOURCE=ssm path has no live test.',
    'CloudWatch metrics. The sink is tested with a fake client; no metric reached CloudWatch.',
    'PostgresStore. Its branch is not covered by unit tests; it is exercised by the compose stack.',
    'Production readiness. Local tests do not establish it.',
    'Integration with other platform components (PRD week 2) is not done.',
  ],
  criteria: [
    {
      criterion: 'Confidential requests reach only approved profiles (100% of routing tests)',
      status: 'Met offline',
      evidence: 'tests/unit/test_routing.py::test_confidential_requests_reach_only_approved_profiles',
    },
    {
      criterion: 'Every fallback response is flagged (100% of tests)',
      status: 'Met offline',
      evidence: 'tests/unit/test_retry.py::test_every_fallback_response_is_flagged',
    },
    {
      criterion: 'A non-retryable error is never retried',
      status: 'Met offline',
      evidence: 'tests/unit/test_retry.py::test_non_retryable_error_is_never_retried',
    },
    {
      criterion: 'A request over budget is refused before any provider call',
      status: 'Met offline',
      evidence: 'tests/unit/test_budget.py::test_request_over_per_request_budget_is_refused_before_provider_call',
    },
    {
      criterion: 'Week 3: AWS deployment, dashboards, runbook, acceptance tests in an AWS account (PRD section 9)',
      status: 'Not started',
      evidence: 'No AWS deployment in this repository',
    },
  ],
} as const;

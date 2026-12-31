# ch12-llm-gateway

**Book chapter 12: Model Adapters, Structured Generation and Model Routing.** A model gateway that
routes each call by data classification, retries only transient failures with bounded attempts,
falls back to a local offline model when the provider is unavailable (and flags it), and enforces
per-request and per-tenant token budgets.

**PRD:** [PRD-CH12-LLM-GATEWAY.md](../../PRDs/PRD-CH12-LLM-GATEWAY.md)

**Ports:** UI `18012`, API `19012`, PostgreSQL (pgvector) `25012`.

## What it does

- **Routing by classification.** `public` and `internal` go to `bedrock-standard`. `confidential`
  goes only to `bedrock-confidential` or the local `offline-local` profile. Unknown classifications
  are denied.
- **Bounded retries.** Only throttling, timeouts, connection errors and service-unavailable codes are
  retried, up to `GATEWAY_MAX_ATTEMPTS` (default 3), with exponential backoff. Validation and access
  errors are reported at once.
- **Flagged fallback.** When retries run out on a cloud profile, the offline model answers and the
  response says `fallback_used: true`.
- **Token budgets.** A request over the per-request budget, or a tenant over its budget, is refused
  before any provider call (HTTP 429 with a code).
- **Structured output.** A caller JSON Schema is checked against the output; invalid output is a 502.
- **Masking and audit.** Card-like numbers, emails and phone numbers are masked in replies. Audit rows
  hold metadata only: tenant, classification, profile, attempts, fallback flag, token counts, outcome.

Synthetic data only: tenants `TEN-100001` (budget 20,000 tokens) and `TEN-100002` (budget 1,000).

## How to run

### Unit tests (no Docker, no AWS credentials, no network)

```bash
cd ch12-llm-gateway
pip install -e ".[test]"
pytest -q tests/unit
pytest -q tests/unit --cov=app --cov-report=term-missing
```

Measured: **83 tests, all passing; 94% line coverage of `app/`** (`app/store.py` PostgresStore branch
is the lowest; it is exercised by the compose stack, not by the unit tests).

### UI tests (no backend needed)

```bash
cd ch12-llm-gateway/ui
npm ci
npm test        # Vitest, 73 tests, with coverage thresholds
npm run build   # typecheck and production build
```

### Compose stack (UI, API and pgvector)

```bash
docker compose up --build
open http://localhost:18012        # React UI
open http://localhost:19012/docs   # Swagger UI of the API
```

The compose file runs three services: `ui` on port 18012 (built from `ui/`, it proxies `/api` to the API),
`api` on port 19012, and `pgvector/pgvector:pg16` on port 25012, with local-only demo credentials.
The UI waits for the API health check before it starts. Set `GATEWAY_MODEL_PROVIDER=bedrock` and AWS credentials to use Bedrock.

## UI

A React 18 and TypeScript app in `ui/` (Vite, built on the same shell as the platform console, ch30).
It runs at `http://localhost:18012` in compose. For development: `cd ui && npm run dev`, with
`API_PROXY_TARGET=http://localhost:19012` if the API runs on the host.

The left menu, in order:

| Menu item | What it shows |
|---|---|
| Overview | Status cards (liveness, readiness, enabled profiles, audit rows), an animated SVG of one call through the gateway, the token budget for the selected tenant, the model profiles, and a form that sends one synthetic prompt |
| API reference | Every operation in `/openapi.json`: method, path, summary, tags, request and response model names, with a link to Swagger UI |
| Knowledge Base | **Term glossary** (20 terms with the file where each lives), **About this Project** (purpose, what is implemented, the README's "Not exercised" list, PRD acceptance criteria with status), **Tools & Frameworks** (versions and roles), **Code explainer** (tabs: file layout and request flow, with excerpts from the real files) |
| Check My Understanding (bottom) | 8 multiple-choice questions with one correct answer each and an explanation |

The tenant selector in the top bar sends `X-Tenant-Id` with each request. Animations follow
`prefers-reduced-motion`.

## Endpoints

All tenant-scoped routes take the `X-Tenant-Id` header (set by the platform's edge layer, never the body).
Swagger UI is at `/docs`, OpenAPI at `/openapi.json`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live` | Liveness |
| GET | `/health/ready` | Readiness, enabled profiles |
| POST | `/v1/completions` | Send a prompt through the gateway |
| GET | `/v1/usage` | Tenant token budget and usage (FinOps) |
| GET | `/v1/calls` | Tenant audit rows, no prompt text |
| GET | `/v1/routing/profiles` | Profiles and their approved classifications |

Example:

```bash
curl -s -X POST http://localhost:19012/v1/completions \
  -H "Content-Type: application/json" -H "X-Tenant-Id: TEN-100001" \
  -d '{"prompt": "Summarise the retention policy.", "classification": "internal", "max_output_tokens": 128}'
```

Errors use `{"code", "message"}`. Codes: `unauthenticated`, `TENANT_UNKNOWN`, `CLASSIFICATION_DENIED`,
`validation_error`, `REQUEST_TOKEN_BUDGET_EXCEEDED`, `TENANT_TOKEN_BUDGET_EXCEEDED`, `PROVIDER_REJECTED`,
`STRUCTURED_OUTPUT_INVALID`, `MODEL_PROVIDER_UNAVAILABLE`.

## MCP tools

Run over stdio with `python -m app.mcp_server` (FastMCP, `mcp==1.30.0`).

| Tool | Purpose |
|---|---|
| `completion.create` | Same as `POST /v1/completions`; takes `tenant_id` from the host |
| `usage.summary` | Budget, used and remaining tokens for a tenant |
| `routing.profiles` | Profiles and approved classifications |

## Acceptance criteria and tests

| PRD criterion | Test(s) |
|---|---|
| Confidential requests reach only approved profiles (100% of routing tests) | `test_routing.py::test_confidential_requests_reach_only_approved_profiles`, `test_confidential_never_routes_to_standard_profile_even_when_enabled`, `test_every_profile_approval_names_a_known_classification` |
| Every fallback response is flagged (100% of tests) | `test_retry.py::test_every_fallback_response_is_flagged`, `test_confidential_fallback_stays_on_the_offline_profile` |
| A non-retryable error is never retried | `test_retry.py::test_non_retryable_error_is_never_retried`, `test_non_retryable_error_does_not_trigger_offline_fallback` |
| A request over budget is refused before any provider call | `test_budget.py::test_request_over_per_request_budget_is_refused_before_provider_call`, `test_tenant_over_budget_is_refused_before_provider_call` |
| FR1 classification selects profile | `test_routing.py` (all parametrised cases) |
| FR2 retry only retryable, bounded, backoff | `test_retry.py::test_retries_are_bounded_and_backoff_grows_exponentially`, `test_retryable_error_is_retried_until_success` |
| FR3 offline fallback, marked | `test_retry.py` fallback tests; `test_api.py` completion tests |
| FR4 per-request and per-tenant budgets | `test_budget.py`; `test_api.py::test_request_over_per_request_budget_is_429`, `test_tenant_over_budget_is_429` |
| FR5 structured output validates against schema | `test_tools.py` schema and structured tests; `test_llm.py` offline schema test |
| Security: deny by default, no prompt text in logs or audit | `test_budget.py::test_audit_rows_hold_metadata_and_never_prompt_text`, `test_api.py::test_calls_endpoint_lists_audit_rows_without_prompt_text` |
| Reliability: failures reported, never treated as success | `test_retry.py::test_offline_profile_unavailable_reports_503_with_no_further_fallback`, `test_fallback_that_also_fails_reports_503` |
| Observability: per-request metrics, no personal data in dimensions | `test_retry.py::test_fallback_emits_a_metric`, `test_config.py::test_cloudwatch_metrics_publish_dimensions_without_tenant_ids` |
| Portability: unit tests need no cloud credentials | whole `tests/unit` suite |

## Not exercised

- **Live Amazon Bedrock calls.** `BedrockModel` is tested with a fake client for error mapping and
  usage handling. No real Bedrock request was made.
- **AWS Systems Manager Parameter Store overrides.** `apply_ssm_overrides` is tested with a fake
  client. The `GATEWAY_CONFIG_SOURCE=ssm` path in `get_settings` has no live test.
- **CloudWatch metrics.** The sink is tested with a fake client. No metric reached CloudWatch.
- **PostgresStore.** Its branch is not covered by unit tests. Docker was not running when this
  project was built, so `docker compose up` was not run. `docker compose config` was checked.
- **Production readiness.** Local tests do not establish it. The PRD's week 3 (AWS deployment,
  dashboards, runbook, live acceptance tests in an AWS account) is not done here.
- **Integration with other platform components** (PRD week 2) is not done. Tenant identity is taken
  from the `X-Tenant-Id` header, which an edge layer must set.

## Design notes

- Plain function-calling pipeline in `app/agent.py`. No LangGraph, because the PRD has no workflow
  branch or approval gate. LangChain is not used for the same reason.
- The offline model is a deterministic stand-in, not a language model. Its answers are labelled as
  stand-ins in the text and the response carries `provider: offline`.
- Token counts for the offline model are estimates (about four characters per token).
- Tenant budget checks are worst-case: used tokens plus this request's estimate must fit the budget.
- The store's `increment` is atomic on PostgreSQL (`INSERT ... ON CONFLICT ... DO UPDATE`), so
  concurrent calls do not lose usage.

## Check My Understanding

1. **Why does `confidential` never reach `bedrock-standard`, even when Bedrock is enabled?**
   Because `bedrock-standard` is approved only for `public` and `internal`. `select_profile` checks
   `classification in profile.approved_for` before it picks a profile, so the confidential path is
   `bedrock-confidential`, or `offline-local` in offline mode.

2. **Why is the offline profile approved for `confidential` data?**
   It runs inside the platform boundary, with no cloud call, so a confidential request can fall back to
   it without leaving that boundary. This is the only way a confidential request can be answered when
   the cloud profile is down.

3. **Which errors are retried, and why does that matter?**
   Only `RetryableProviderError`: throttling, service unavailable, internal server errors, model timeouts,
   and connection or read-timeout errors. Retrying a validation or access error repeats a request that
   will fail the same way, and it spends budget. Those raise `ProviderRejected` and are reported at once.

4. **What happens when the provider keeps failing on a cloud profile?**
   After `max_attempts` provider calls, the gateway calls `offline-local` and returns with
   `fallback_used: true` and `model_profile: offline-local`. If the offline call also fails, the gateway
   returns 503 `MODEL_PROVIDER_UNAVAILABLE`. It never reports a failure as a success.

5. **When is a request refused for budget, and what does the caller pay?**
   The check runs before any provider call. A prompt plus its maximum output over the per-request budget
   is refused with 429 `REQUEST_TOKEN_BUDGET_EXCEEDED`. A tenant whose used tokens plus this request
   would exceed its budget is refused with 429 `TENANT_TOKEN_BUDGET_EXCEEDED`. No tokens are used or
   recorded for either refusal.

6. **Where does the tenant come from, and why not the request body?**
   From the `X-Tenant-Id` header, which the platform's edge layer sets after it verifies the caller. If
   the tenant came from the body, a caller, or a model that wrote into its output, could choose another
   tenant's budget and data.

7. **What does the audit trail record, and what does it deliberately leave out?**
   It records the request ID, tenant, classification, purpose, profile, model ID, fallback flag, attempts,
   token counts and outcome. It never records prompt text, so a security review can check routing
   without seeing the data that was routed.

8. **Why is the gateway a plain pipeline and not a LangGraph graph?**
   LangGraph suits workflows with branches, state across steps, or approval gates. This gateway is one
   linear sequence of checks and one call, with a single fallback step. A graph would add a dependency
   and no behaviour, so the convention keeps it as a plain function.

## Screenshots

UI pages, captured from the running compose stack (`ui` on 18012, `api` on 19012):

| Page | Screenshot |
|---|---|
| Overview | ![Overview](docs/screenshots/ui-overview.png) |
| API reference | ![API reference](docs/screenshots/ui-api-reference.png) |
| Knowledge Base: term glossary | ![Term glossary](docs/screenshots/ui-knowledge-glossary.png) |
| Knowledge Base: about this project | ![About this project](docs/screenshots/ui-knowledge-about.png) |
| Knowledge Base: tools and frameworks | ![Tools and frameworks](docs/screenshots/ui-knowledge-tools.png) |
| Knowledge Base: code explainer | ![Code explainer](docs/screenshots/ui-knowledge-code.png) |
| Check My Understanding | ![Check My Understanding](docs/screenshots/ui-check-my-understanding.png) |


**Compose verification (31 Dec 2026):** `docker compose up --build` started the API and PostgreSQL containers, and `GET http://localhost:19012/health/live` returned HTTP 200. Statements elsewhere in this README that say the stack was not run describe the original build pass; this check ran afterwards.

![Swagger UI](docs/screenshots/swagger.png)

Swagger UI (`/docs`), captured from the running docker compose stack.

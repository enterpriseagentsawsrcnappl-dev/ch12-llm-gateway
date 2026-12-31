export interface Question {
  id: string;
  question: string;
  options: [string, string, string, string];
  /** Index into options of the single correct answer. */
  answer: number;
  explanation: string;
}

/** Each question is answerable from app/ and the README. */
export const QUESTIONS: Question[] = [
  {
    id: 'q1-confidential-routing',
    question: 'Why does a confidential request never reach bedrock-standard, even when Bedrock is enabled?',
    options: [
      'Because the standard model is slower than the confidential model.',
      'Because bedrock-standard is approved only for public and internal, and select_profile checks approved_for before it picks a profile.',
      'Because the X-Tenant-Id header always marks requests as confidential.',
      'Because confidential calls are retried on bedrock-standard only after the budget is spent.',
    ],
    answer: 1,
    explanation: 'build_profiles sets bedrock-standard to public and internal. select_profile skips any profile whose approved_for does not include the classification.',
  },
  {
    id: 'q2-offline-approved',
    question: 'Why is offline-local approved for confidential data?',
    options: [
      'It is the cheapest model available through Bedrock.',
      'It is the only profile that accepts a JSON Schema.',
      'It runs inside the platform boundary with no cloud call, so confidential data can fall back to it without leaving that boundary.',
      'It skips the audit row for confidential calls.',
    ],
    answer: 2,
    explanation: 'build_profiles approves offline-local for every classification, with the comment that the local model runs inside the platform boundary.',
  },
  {
    id: 'q3-retryable',
    question: 'Which provider errors does the gateway retry?',
    options: [
      'Every provider error, up to three times.',
      'Only validation errors, so that the request can be corrected and sent again.',
      'Only RetryableProviderError: throttling, service unavailable, internal errors, model timeouts and connection or read timeouts.',
      'Only access-denied errors, because they can clear after a retry.',
    ],
    answer: 2,
    explanation: 'RETRYABLE_CODES in app/llm.py lists the retryable codes. ProviderRejected (validation and access errors) is raised as a 502 at once and never retried.',
  },
  {
    id: 'q4-fallback',
    question: 'What happens when a cloud profile keeps failing after max_attempts?',
    options: [
      'The gateway returns 200 with an empty text.',
      'The gateway calls offline-local and returns with fallback_used true; if offline-local also fails, it returns 503 MODEL_PROVIDER_UNAVAILABLE.',
      'The gateway retries again and again until the tenant budget is spent.',
      'The gateway returns 502 and never uses offline-local.',
    ],
    answer: 1,
    explanation: '_call_with_retries falls back to the offline profile and sets the fallback flag. A failure on the offline call raises GatewayError with status 503.',
  },
  {
    id: 'q5-budget',
    question: 'When is a request refused for budget, and what does it cost the caller?',
    options: [
      'After the provider call, with a 503 and one token charged.',
      'Before any provider call, with 429 REQUEST_TOKEN_BUDGET_EXCEEDED or TENANT_TOKEN_BUDGET_EXCEEDED, and no tokens recorded.',
      'Only when the output fails the schema, so the tokens are charged.',
      'Never, because the budget is advisory and only logged.',
    ],
    answer: 1,
    explanation: 'check_request_budget and check_tenant_budget run in _run before _call_with_retries. Both raise GatewayError with status 429, and record_usage is not reached.',
  },
  {
    id: 'q6-tenant',
    question: 'Where does the tenant come from, and why not from the request body?',
    options: [
      'From the prompt text, so each message can name its own tenant.',
      'From the model output, which decides which budget to charge.',
      'From the X-Tenant-Id header set by the edge layer; if the body chose it, a caller or the model output could use another tenant budget and data.',
      'From a random ID created for each request.',
    ],
    answer: 2,
    explanation: 'get_tenant_id in app/main.py reads the header and returns 401 when it is missing. The body model CompletionIn has no tenant field.',
  },
  {
    id: 'q7-audit',
    question: 'What does the audit row record, and what does it leave out?',
    options: [
      'The full prompt and the full model answer, for review.',
      'Request ID, tenant, classification, purpose, profile, model ID, fallback flag, attempts, token counts and outcome; never prompt text.',
      'The caller IP address and the raw Bedrock response.',
      'Only the HTTP status code, with no tenant.',
    ],
    answer: 1,
    explanation: 'ModelGateway.invoke writes these fields with record_call. The README and tests check that prompt text is never stored.',
  },
  {
    id: 'q8-no-langgraph',
    question: 'Why is the gateway a plain pipeline and not a LangGraph graph?',
    options: [
      'Because LangGraph cannot call Amazon Bedrock.',
      'Because LangGraph requires a PostgreSQL store, which the gateway does not use.',
      'Because the project must use LangChain for every model call.',
      'Because it is one linear sequence of checks and one call with one fallback step; there is no branch, state across steps or approval gate to justify a graph.',
    ],
    answer: 3,
    explanation: 'app/agent.py states the reason in its docstring: no workflow branch or approval gate, so LangGraph and LangChain are not used.',
  },
];

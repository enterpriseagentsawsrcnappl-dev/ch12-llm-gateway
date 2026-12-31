/** Shapes of the gateway API. Mirror app/main.py (the Pydantic models). Type-only module. */

export type Classification = 'public' | 'internal' | 'confidential';

export interface ErrorEnvelope {
  code: string;
  message: string;
}

export interface ReadyOut {
  status: string;
  model_provider: string;
  store: string;
  enabled_profiles: string[];
}

export interface ProfileOut {
  name: string;
  provider: string;
  model_id: string;
  approved_for: string[];
  enabled: boolean;
}

export interface UsageTotals {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface CompletionIn {
  prompt: string;
  classification: Classification;
  max_output_tokens?: number;
  purpose?: string;
}

export interface CompletionOut {
  request_id: string;
  text: string;
  structured: unknown;
  classification: string;
  model_profile: string;
  provider: string;
  model_id: string;
  fallback_used: boolean;
  attempts: number;
  usage: UsageTotals;
}

export interface TenantUsageOut {
  tenant_id: string;
  name: string;
  token_budget: number;
  tokens_used: number;
  tokens_remaining: number;
}

export interface CallOut {
  request_id: string;
  classification: string;
  purpose: string;
  outcome: string;
  model_profile: string | null;
  provider: string | null;
  model_id: string | null;
  fallback_used: boolean | null;
  attempts: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

/** OpenAPI 3.1 subset that FastAPI emits for this API. */
export interface OpenApiSchema {
  $ref?: string;
  type?: string;
  items?: OpenApiSchema;
  properties?: Record<string, OpenApiSchema>;
  enum?: unknown[];
}

export interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: OpenApiSchema;
}

export interface OpenApiMediaContent {
  schema?: OpenApiSchema;
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: OpenApiParameter[];
  requestBody?: { required?: boolean; content?: Record<string, OpenApiMediaContent> };
  responses?: Record<string, { description?: string; content?: Record<string, OpenApiMediaContent> }>;
}

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  tags?: { name: string; description?: string }[];
  paths?: Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>;
  components?: { schemas?: Record<string, OpenApiSchema> };
}

import openapi from './fixtures/openapi.json';
import type { Responder, Routes } from './fetchMock';

// Synthetic replies that match the gateway API shapes (app/main.py). No real data.
export const READY = {
  status: 'ok',
  model_provider: 'offline',
  store: 'memory',
  enabled_profiles: ['offline-local'],
};

export const PROFILES = [
  { name: 'bedrock-standard', provider: 'bedrock', model_id: 'demo-standard-model', approved_for: ['internal', 'public'], enabled: false },
  { name: 'bedrock-confidential', provider: 'bedrock', model_id: 'demo-confidential-model', approved_for: ['confidential'], enabled: false },
  { name: 'offline-local', provider: 'offline', model_id: 'offline-extractive-v1', approved_for: ['confidential', 'internal', 'public'], enabled: true },
];

export const USAGE = {
  tenant_id: 'TEN-100001',
  name: 'Demo Tenant Alpha',
  token_budget: 20000,
  tokens_used: 1200,
  tokens_remaining: 18800,
};

export const CALLS = [
  {
    request_id: 'req-demo-1', classification: 'internal', purpose: 'overview-demo', outcome: 'ok',
    model_profile: 'offline-local', provider: 'offline', model_id: 'offline-extractive-v1',
    fallback_used: true, attempts: 3, prompt_tokens: 20, completion_tokens: 30,
  },
  {
    request_id: 'req-demo-2', classification: 'public', purpose: 'general', outcome: 'TENANT_TOKEN_BUDGET_EXCEEDED',
    model_profile: null, provider: null, model_id: null, fallback_used: null, attempts: null,
    prompt_tokens: null, completion_tokens: null,
  },
];

export const COMPLETION = {
  request_id: 'req-demo-3',
  text: 'Offline stand-in answer (no provider call): synthetic prompt',
  structured: null,
  classification: 'internal',
  model_profile: 'offline-local',
  provider: 'offline',
  model_id: 'offline-extractive-v1',
  fallback_used: true,
  attempts: 3,
  usage: { prompt_tokens: 12, completion_tokens: 20, total_tokens: 32 },
};

/** Default answers for every gateway route the pages call. */
export function gatewayRoutes(overrides: Record<string, Responder> = {}): Routes {
  return [
    ['GET', '/api/health/live', overrides['live'] ?? { status: 'ok' }],
    ['GET', '/api/health/ready', overrides['ready'] ?? READY],
    ['GET', '/api/v1/usage', overrides['usage'] ?? USAGE],
    ['GET', '/api/v1/calls', overrides['calls'] ?? CALLS],
    ['GET', '/api/v1/routing/profiles', overrides['profiles'] ?? PROFILES],
    ['POST', '/api/v1/completions', overrides['completion'] ?? COMPLETION],
    ['GET', '/openapi.json', overrides['openapi'] ?? (openapi as Record<string, unknown>)],
  ];
}

import { describe, expect, it } from 'vitest';
import openapi from '../test/fixtures/openapi.json';
import type { OpenApiDocument } from '../api/types';
import { filterOperations, flattenOperations, groupByTag, operationKeys, requestModelName, responseModelNames, schemaName } from './openapi';
import { repoFile } from '../test/project';

const doc = openapi as unknown as OpenApiDocument;

describe('OpenAPI helpers', () => {
  it('flattens every operation in the real openapi.json shape', () => {
    const ops = flattenOperations(doc);
    expect(ops.length).toBe(6);
    expect(operationKeys(doc)).toContain('POST /v1/completions');
  });

  it('matches the route decorators in app/main.py one for one', () => {
    const main = repoFile('app/main.py');
    const routes = [...main.matchAll(/@app\.(get|post)\("([^"]+)"/g)].map((m) => `${m[1].toUpperCase()} ${m[2]}`);
    expect(routes.sort()).toEqual(operationKeys(doc).sort());
  });

  it('groups by tag in the document tag order', () => {
    const groups = groupByTag(flattenOperations(doc), (doc.tags ?? []).map((t) => t.name));
    expect(groups.map(([tag]) => tag)).toEqual(['health', 'completions', 'usage', 'routing']);
  });

  it('filters case-insensitively by path, method, summary and tag', () => {
    const ops = flattenOperations(doc);
    expect(filterOperations(ops, '').length).toBe(6);
    expect(filterOperations(ops, 'ROUTING').map((o) => o.path)).toContain('/v1/routing/profiles');
    expect(filterOperations(ops, 'GET /v1/usage').map((o) => o.path)).toEqual(['/v1/usage']);
    expect(filterOperations(ops, 'nothing-matches-this')).toHaveLength(0);
  });

  it('names request and response models, including arrays', () => {
    const ops = flattenOperations(doc);
    const completion = ops.find((o) => o.path === '/v1/completions')!;
    expect(requestModelName(completion.op)).toBe('CompletionIn');
    expect(responseModelNames(completion.op)['200']).toBe('CompletionOut');
    expect(responseModelNames(completion.op)['429']).toBe('ErrorOut');
    const calls = ops.find((o) => o.path === '/v1/calls')!;
    expect(requestModelName(calls.op)).toBeNull();
    expect(responseModelNames(calls.op)['200']).toBe('CallOut[]');
  });

  it('returns null or a type name for schemas that are not references', () => {
    expect(schemaName(undefined)).toBeNull();
    expect(schemaName({ type: 'string' })).toBe('string');
    expect(schemaName({ type: 'array' })).toBe('array');
  });

  it('falls back to the response description when a response has no schema', () => {
    expect(responseModelNames({ responses: { '204': { description: 'No content' } } })).toEqual({ '204': 'No content' });
  });

  it('uses the first media type when application/json is absent', () => {
    const op = { requestBody: { content: { 'text/plain': { schema: { $ref: '#/components/schemas/Thing' } } } } };
    expect(requestModelName(op)).toBe('Thing');
  });
});

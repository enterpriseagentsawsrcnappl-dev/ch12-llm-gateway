import type { HttpMethod, OpenApiDocument, OpenApiOperation, OpenApiSchema } from '../api/types';

export const HTTP_METHODS: HttpMethod[] = ['get', 'post', 'put', 'patch', 'delete'];

export interface FlatOperation {
  method: string;
  path: string;
  tag: string;
  op: OpenApiOperation;
}

/** Flattens paths x methods into one list. Each operation takes its first tag (or "Other"). */
export function flattenOperations(doc: OpenApiDocument): FlatOperation[] {
  const out: FlatOperation[] = [];
  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = methods[method];
      if (!op) continue;
      out.push({ method: method.toUpperCase(), path, tag: op.tags?.[0] ?? 'Other', op });
    }
  }
  return out;
}

/** Groups operations by tag, keeping the document's tag order first. */
export function groupByTag(items: FlatOperation[], tagOrder: string[] = []): [string, FlatOperation[]][] {
  const map = new Map<string, FlatOperation[]>();
  for (const item of items) map.set(item.tag, [...(map.get(item.tag) ?? []), item]);
  const ordered = [...tagOrder.filter((t) => map.has(t)), ...[...map.keys()].filter((t) => !tagOrder.includes(t))];
  return ordered.map((t) => [t, map.get(t) ?? []]);
}

/** Case-insensitive filter across method, path, summary, description and tag. */
export function filterOperations(items: FlatOperation[], query: string): FlatOperation[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    `${i.method} ${i.path} ${i.op.summary ?? ''} ${i.op.description ?? ''} ${i.tag}`.toLowerCase().includes(q),
  );
}

/** Model name for a schema: a component name ("CompletionIn"), "CallOut[]" for arrays, or the JSON type. */
export function schemaName(schema: OpenApiSchema | undefined): string | null {
  if (!schema) return null;
  if (schema.$ref) return schema.$ref.split('/').pop() ?? null;
  if (schema.type === 'array' && schema.items) {
    const inner = schemaName(schema.items);
    return inner ? `${inner}[]` : 'array';
  }
  return schema.type ?? 'object';
}

/** Request model name for a JSON body, or null when the operation has no body. */
export function requestModelName(op: OpenApiOperation): string | null {
  const content = op.requestBody?.content;
  if (!content) return null;
  const media = content['application/json'] ?? Object.values(content)[0];
  return schemaName(media?.schema);
}

/** Response model name per status code, e.g. { "200": "CompletionOut", "422": "ErrorOut" }. */
export function responseModelNames(op: OpenApiOperation): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [code, resp] of Object.entries(op.responses ?? {})) {
    const media = resp.content?.['application/json'] ?? Object.values(resp.content ?? {})[0];
    out[code] = schemaName(media?.schema) ?? (resp.description ?? '');
  }
  return out;
}

/** Every operation in the document as "METHOD /path", used to check the API reference is complete. */
export function operationKeys(doc: OpenApiDocument): string[] {
  return flattenOperations(doc).map((i) => `${i.method} ${i.path}`);
}

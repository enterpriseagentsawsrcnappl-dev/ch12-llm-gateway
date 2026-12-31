import type { CSSProperties } from 'react';

type Layer = 'client' | 'api' | 'runtime' | 'platform' | 'data';

interface FlowNode {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  layer: Layer;
}

/** Snake layout: row 1 left to right, then row 2 right to left. Order is the request order. */
export const FLOW_NODES: FlowNode[] = [
  { id: 'client', label: 'Caller', sub: 'POST /v1/completions', x: 110, y: 80, layer: 'client' },
  { id: 'tenant', label: 'Tenant check', sub: 'X-Tenant-Id header', x: 340, y: 80, layer: 'api' },
  { id: 'budget', label: 'Budget checks', sub: 'per request, then tenant', x: 570, y: 80, layer: 'api' },
  { id: 'profile', label: 'Profile choice', sub: 'by classification', x: 800, y: 80, layer: 'runtime' },
  { id: 'provider', label: 'Provider call', sub: 'bounded retries and backoff', x: 800, y: 250, layer: 'runtime' },
  { id: 'fallback', label: 'Offline fallback', sub: 'offline-local, flagged', x: 570, y: 250, layer: 'platform' },
  { id: 'shape', label: 'Validate and mask', sub: 'JSON Schema, masking', x: 340, y: 250, layer: 'platform' },
  { id: 'audit', label: 'Usage and audit', sub: 'metadata only', x: 110, y: 250, layer: 'data' },
];

export const FLOW_NODE_W = 170;
export const FLOW_NODE_H = 62;

const LAYER_CLASS: Record<Layer, string> = {
  client: 'node-client',
  api: 'node-api',
  runtime: 'node-runtime',
  platform: 'node-platform',
  data: 'node-data',
};

const byId = Object.fromEntries(FLOW_NODES.map((n) => [n.id, n])) as Record<string, FlowNode>;

/** Consecutive pairs in request order; each dot starts a little after the previous one. */
export const FLOW_SEGMENTS = FLOW_NODES.slice(1).map((node, i) => ({
  from: FLOW_NODES[i].id,
  to: node.id,
  delay: Number((i * 0.5).toFixed(1)),
}));

/** Start and end points on the node edges for a segment between two nodes. */
export function edgePoints(a: FlowNode, b: FlowNode): { x1: number; y1: number; x2: number; y2: number } {
  if (a.y === b.y) {
    const dir = b.x > a.x ? 1 : -1;
    return { x1: a.x + (dir * FLOW_NODE_W) / 2, y1: a.y, x2: b.x - (dir * FLOW_NODE_W) / 2, y2: a.y };
  }
  const dir = b.y > a.y ? 1 : -1;
  return { x1: a.x, y1: a.y + (dir * FLOW_NODE_H) / 2, x2: b.x, y2: b.y - (dir * FLOW_NODE_H) / 2 };
}

/** Animated SVG of one gateway call. Dots travel along each arrow with CSS keyframes (off for reduced motion). */
export function GatewayFlow() {
  return (
    <figure className="arch" aria-labelledby="gateway-flow-caption">
      <svg viewBox="0 0 1000 340" role="img" aria-label="Gateway request flow from caller through tenant check, budgets, profile choice, provider call, fallback, validation and audit" className="arch-svg">
        <defs>
          <linearGradient id="gateway-flow-grad" x1="0" x2="1">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        {FLOW_SEGMENTS.map((s) => {
          const p = edgePoints(byId[s.from], byId[s.to]);
          const dx = p.x2 - p.x1;
          const dy = p.y2 - p.y1;
          return (
            <g key={`${s.from}-${s.to}`} data-testid="flow-segment">
              <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} className="flow-line" stroke="url(#gateway-flow-grad)" />
              <g transform={`translate(${p.x1} ${p.y1})`}>
                <circle r={5} className="flow-dot" style={{ '--dx': `${dx}px`, '--dy': `${dy}px`, animationDelay: `${s.delay}s` } as CSSProperties} />
              </g>
            </g>
          );
        })}
        {FLOW_NODES.map((n) => (
          <g key={n.id} className={`arch-node ${LAYER_CLASS[n.layer]}`} data-testid="flow-node" transform={`translate(${n.x - FLOW_NODE_W / 2} ${n.y - FLOW_NODE_H / 2})`}>
            <rect width={FLOW_NODE_W} height={FLOW_NODE_H} rx={12} />
            <text x={FLOW_NODE_W / 2} y={26} textAnchor="middle" className="node-label">{n.label}</text>
            <text x={FLOW_NODE_W / 2} y={46} textAnchor="middle" className="node-sub">{n.sub}</text>
          </g>
        ))}
        <g transform="translate(40 318)">
          <rect width={920} height={20} rx={10} className="band-rect" />
          <text x={460} y={14} textAnchor="middle" className="band-text">Refusals (401, 403, 429) stop before any provider call and are still audited</text>
        </g>
      </svg>
      <figcaption id="gateway-flow-caption" className="muted small">
        One call, left to right then right to left: tenant, budgets, profile, provider with retries, offline fallback when needed, validation, masking and the audit row.
      </figcaption>
    </figure>
  );
}

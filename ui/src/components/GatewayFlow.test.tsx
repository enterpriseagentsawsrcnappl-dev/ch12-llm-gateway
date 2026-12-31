import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { edgePoints, FLOW_NODES, FLOW_SEGMENTS, GatewayFlow } from './GatewayFlow';

describe('GatewayFlow', () => {
  it('draws one node per step and one animated arrow between consecutive steps', () => {
    render(<GatewayFlow />);
    expect(screen.getAllByTestId('flow-node')).toHaveLength(FLOW_NODES.length);
    expect(screen.getAllByTestId('flow-segment')).toHaveLength(FLOW_NODES.length - 1);
    expect(FLOW_SEGMENTS.every((s, i) => i === 0 || s.delay > FLOW_SEGMENTS[i - 1].delay)).toBe(true);
  });

  it('has an accessible name and caption', () => {
    render(<GatewayFlow />);
    expect(screen.getByRole('img', { name: /Gateway request flow/ })).toBeTruthy();
    expect(screen.getByText(/tenant, budgets, profile/)).toBeTruthy();
  });

  it('computes edge points for horizontal and vertical segments', () => {
    const [a, b] = FLOW_NODES;
    const h = edgePoints(a, b);
    expect(h.y1).toBe(h.y2);
    const down = FLOW_NODES.find((n) => n.id === 'provider')!;
    const v = edgePoints(FLOW_NODES[3], down);
    expect(v.x1).toBe(v.x2);
    expect(v.y2).toBeGreaterThan(v.y1);
    const up = edgePoints(down, FLOW_NODES[3]);
    expect(up.y2).toBeLessThan(up.y1);
  });
});

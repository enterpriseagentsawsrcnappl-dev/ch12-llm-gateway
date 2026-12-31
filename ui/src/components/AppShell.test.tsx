import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { gatewayRoutes, USAGE } from '../test/gateway';
import { renderApp } from '../test/render';
import { LEARN_ITEM, NAV_GROUPS } from './AppShell';

describe('left menu', () => {
  it('lists Overview, API reference, the Knowledge Base items, then Check My Understanding at the bottom', () => {
    mockFetch(gatewayRoutes());
    renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const labels = within(nav).getAllByRole('link').map((a) => a.textContent);
    expect(labels).toEqual([
      'Overview', 'API reference',
      'Term glossary', 'About this Project', 'Tools & Frameworks', 'Code explainer',
    ]);
    const footer = screen.getByRole('link', { name: LEARN_ITEM.label });
    expect(footer.getAttribute('href')).toBe('/learn');
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Gateway', 'Knowledge Base']);
  });

  it('sends the selected tenant in X-Tenant-Id and refreshes the usage card', async () => {
    const mock = mockFetch(gatewayRoutes({ usage: { ...USAGE, tenant_id: 'TEN-100002', name: 'Demo Tenant Beta', token_budget: 1000, tokens_used: 0, tokens_remaining: 1000 } }));
    renderApp('/');
    await screen.findByText(/Demo Tenant Alpha/);
    fireEvent.change(screen.getByLabelText('Tenant'), { target: { value: 'TEN-100002' } });
    await waitFor(() => expect(mock.to('GET', '/api/v1/usage').some((c) => c.headers['x-tenant-id'] === 'TEN-100002')).toBe(true));
    expect(mock.to('GET', '/api/v1/usage').at(-1)?.headers['x-tenant-id']).toBe('TEN-100002');
  });

  it('toggles the navigation for small screens', () => {
    mockFetch(gatewayRoutes());
    renderApp('/');
    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });
});

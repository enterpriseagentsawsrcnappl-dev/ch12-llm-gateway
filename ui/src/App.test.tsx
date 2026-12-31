import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from './test/fetchMock';
import { gatewayRoutes } from './test/gateway';
import { renderApp } from './test/render';

// Each left-menu item (and the page for a missing URL) must render its own page.
const ROUTES: [string, string][] = [
  ['/', 'Overview'],
  ['/reference', 'API reference'],
  ['/knowledge/glossary', 'Term glossary'],
  ['/knowledge/about', 'About this Project'],
  ['/knowledge/tools', 'Tools & Frameworks'],
  ['/knowledge/code', 'Code explainer'],
  ['/learn', 'Check My Understanding'],
  ['/no-such-page', 'Page not found'],
];

describe('routing', () => {
  it.each(ROUTES)('renders the page for %s', async (route, heading) => {
    mockFetch(gatewayRoutes());
    renderApp(route);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy();
  });
});

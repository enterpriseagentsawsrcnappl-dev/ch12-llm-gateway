import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, reply } from '../../test/fetchMock';
import { COMPLETION, gatewayRoutes } from '../../test/gateway';
import { renderAt } from '../../test/render';
import { OverviewPage } from './OverviewPage';

describe('Overview page', () => {
  it('shows liveness, readiness, enabled profiles and audit counts as status cards', async () => {
    mockFetch(gatewayRoutes());
    renderAt(<OverviewPage />, '/');
    expect(await screen.findByText('provider offline')).toBeTruthy();
    expect(screen.getByText('store memory')).toBeTruthy();
    expect(screen.getByText('of 3')).toBeTruthy();
    expect(screen.getByText(/1 refused · 1 fallback/)).toBeTruthy();
    expect(screen.getByText('Liveness')).toBeTruthy();
  });

  it('shows the tenant token budget against its limit', async () => {
    mockFetch(gatewayRoutes());
    renderAt(<OverviewPage />, '/');
    expect(await screen.findByText('1,200 of 20,000')).toBeTruthy();
  });

  it('lists each model profile with its approved classifications and enabled state', async () => {
    mockFetch(gatewayRoutes());
    renderAt(<OverviewPage />, '/');
    expect(await screen.findByText('bedrock-confidential')).toBeTruthy();
    const card = screen.getByText('offline-local').closest('li')!;
    expect(within(card).getByText('enabled')).toBeTruthy();
    expect(within(card).getByText('confidential')).toBeTruthy();
    expect(within(screen.getByText('bedrock-standard').closest('li')!).getByText('disabled')).toBeTruthy();
  });

  it('sends a synthetic prompt with the tenant header and shows the flagged fallback', async () => {
    const mock = mockFetch(gatewayRoutes());
    renderAt(<OverviewPage />, '/');
    fireEvent.click(await screen.findByRole('button', { name: /Send/ }));
    const result = await screen.findByTestId('completion-result');
    expect(result.textContent).toContain('offline-local');
    expect(result.textContent).toContain('yes, flagged');
    expect(result.textContent).toContain(COMPLETION.text);
    const post = mock.to('POST', '/api/v1/completions')[0];
    expect(post.headers['x-tenant-id']).toBe('TEN-100001');
    expect(post.body).toMatchObject({ classification: 'internal', purpose: 'overview-demo' });
  });

  it('shows a gateway refusal code when the send is refused', async () => {
    mockFetch(gatewayRoutes({
      completion: reply({ code: 'REQUEST_TOKEN_BUDGET_EXCEEDED', message: 'over the per-request budget' }, 429),
    }));
    renderAt(<OverviewPage />, '/');
    fireEvent.change(await screen.findByLabelText('Classification'), { target: { value: 'confidential' } });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('REQUEST_TOKEN_BUDGET_EXCEEDED (HTTP 429)');
  });

  it('shows an error banner when the usage call fails', async () => {
    mockFetch(gatewayRoutes({ usage: reply({ code: 'TENANT_UNKNOWN', message: 'tenant is not registered' }, 403) }));
    renderAt(<OverviewPage />, '/');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('TENANT_UNKNOWN'));
  });

  it('shows the empty state when no profiles are configured', async () => {
    mockFetch(gatewayRoutes({ profiles: [] }));
    renderAt(<OverviewPage />, '/');
    expect(await screen.findByText('No profiles')).toBeTruthy();
  });
});

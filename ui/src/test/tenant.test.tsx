import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TENANTS, TenantProvider, useTenant } from '../api/tenant';

describe('tenant context', () => {
  it('defaults to the first synthetic tenant and can switch', () => {
    function Probe() {
      const { tenantId, setTenantId } = useTenant();
      return <button type="button" onClick={() => setTenantId(TENANTS[1].id)}>{tenantId}</button>;
    }
    render(<TenantProvider><Probe /></TenantProvider>);
    fireEvent.click(screen.getByRole('button', { name: TENANTS[0].id }));
    expect(screen.getByRole('button', { name: TENANTS[1].id })).toBeTruthy();
  });

  it('has a default value outside a provider', () => {
    function Probe() {
      const { tenantId } = useTenant();
      return <span>{tenantId}</span>;
    }
    render(<Probe />);
    expect(screen.getByText(TENANTS[0].id)).toBeTruthy();
  });
});

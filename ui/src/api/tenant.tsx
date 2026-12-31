import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

/** Synthetic demo tenants (app/seed.py). The selected tenant is sent as X-Tenant-Id. */
export const TENANTS = [
  { id: 'TEN-100001', name: 'Demo Tenant Alpha', token_budget: 20000 },
  { id: 'TEN-100002', name: 'Demo Tenant Beta', token_budget: 1000 },
] as const;

interface TenantState {
  tenantId: string;
  setTenantId: (id: string) => void;
}

const TenantContext = createContext<TenantState>({ tenantId: TENANTS[0].id, setTenantId: () => undefined });

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenantId, setTenantId] = useState<string>(TENANTS[0].id);
  const value = useMemo(() => ({ tenantId, setTenantId }), [tenantId]);
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantState {
  return useContext(TenantContext);
}

import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import App from '../App';
import { TenantProvider } from '../api/tenant';
import { ToastProvider } from '../components/ui';

/** Renders one element at a URL, inside the same providers the app uses. */
export function renderAt(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <TenantProvider>
        <ToastProvider>
          <Routes>
            <Route path="*" element={ui} />
          </Routes>
        </ToastProvider>
      </TenantProvider>
    </MemoryRouter>,
  );
}

/** Renders the whole application (menu, routes and pages) at a URL. */
export function renderApp(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <TenantProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </TenantProvider>
    </MemoryRouter>,
  );
}

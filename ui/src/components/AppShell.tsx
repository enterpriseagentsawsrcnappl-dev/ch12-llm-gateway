import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { TENANTS, useTenant } from '../api/tenant';
import { Icon, type IconName } from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left navigation. Order matters: it is the order users see on screen. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Gateway',
    items: [
      { to: '/', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/reference', label: 'API reference', icon: 'api' },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    items: [
      { to: '/knowledge/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/knowledge/about', label: 'About this Project', icon: 'about' },
      { to: '/knowledge/tools', label: 'Tools & Frameworks', icon: 'tools' },
      { to: '/knowledge/code', label: 'Code explainer', icon: 'code' },
    ],
  },
];

/** Check My Understanding sits at the bottom of the left menu, below the groups. */
export const LEARN_ITEM: NavItem = { to: '/learn', label: 'Check My Understanding', icon: 'learn' };

export function AppShell() {
  const location = useLocation();
  const { tenantId, setTenantId } = useTenant();
  const [navOpen, setNavOpen] = useState(false);
  const tenant = TENANTS.find((t) => t.id === tenantId) ?? TENANTS[0];

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="agents" size={20} />
          </span>
          <div>
            <strong>LLM Gateway</strong>
            <span className="brand-sub">Routing, retries, budgets</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                      onClick={() => setNavOpen(false)}
                    >
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink to={LEARN_ITEM.to} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} onClick={() => setNavOpen(false)}>
            <Icon name={LEARN_ITEM.icon} />
            <span>{LEARN_ITEM.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            aria-expanded={navOpen}
            aria-controls="primary-nav"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip chip-muted" title="Gateway version from /openapi.json">v0.1.0</span>
            <span className="chip chip-muted" title="Requests go through the /api proxy">API via /api proxy</span>
          </div>
          <div className="topbar-user">
            <label className="small muted" htmlFor="tenant-select">Tenant</label>
            <select id="tenant-select" className="tenant-select" value={tenant.id} onChange={(e) => setTenantId(e.target.value)}>
              {TENANTS.map((t) => (
                <option key={t.id} value={t.id}>{t.id} · {t.name}</option>
              ))}
            </select>
          </div>
        </header>
        <main id="main" className="content" key={location.pathname} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

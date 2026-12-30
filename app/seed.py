"""Demo data: two synthetic tenants with token budgets. No real tenant data."""

from __future__ import annotations

from app.store import Store

TENANTS = [
    {"id": "TEN-100001", "name": "Demo Tenant Alpha", "token_budget": 20000},
    {"id": "TEN-100002", "name": "Demo Tenant Beta", "token_budget": 1000},
]


def seed(store: Store) -> None:
    if store.list("tenant"):
        return
    for tenant in TENANTS:
        store.put("tenant", tenant)

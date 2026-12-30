"""Document store. MemoryStore for tests and demos; PostgresStore for the compose stack.

One table, `records(kind, id, data jsonb)`. Record kinds used by the gateway:
tenant (registry and budget), tenant_usage (running token count), gateway_call (audit rows).
Prompt text is never written to any kind.
"""

from __future__ import annotations

import json
import threading
import uuid
from typing import Any, Protocol


class Store(Protocol):
    def put(self, kind: str, record: dict[str, Any]) -> dict[str, Any]: ...
    def get(self, kind: str, record_id: str) -> dict[str, Any] | None: ...
    def list(self, kind: str) -> list[dict[str, Any]]: ...
    def increment(self, kind: str, record_id: str, field: str, delta: int) -> int: ...


class MemoryStore:
    def __init__(self) -> None:
        self._data: dict[tuple[str, str], dict[str, Any]] = {}
        self._lock = threading.Lock()

    def put(self, kind: str, record: dict[str, Any]) -> dict[str, Any]:
        rec = dict(record)
        rec.setdefault("id", str(uuid.uuid4()))
        with self._lock:
            self._data[(kind, rec["id"])] = rec
        return dict(rec)

    def get(self, kind: str, record_id: str) -> dict[str, Any] | None:
        rec = self._data.get((kind, record_id))
        return dict(rec) if rec else None

    def list(self, kind: str) -> list[dict[str, Any]]:
        return [dict(v) for (k, _), v in self._data.items() if k == kind]

    def increment(self, kind: str, record_id: str, field: str, delta: int) -> int:
        with self._lock:
            rec = self._data.setdefault((kind, record_id), {"id": record_id})
            rec[field] = int(rec.get(field, 0)) + delta
            return rec[field]


class PostgresStore:
    """Stores records as JSONB. Creates its table on first use."""

    def __init__(self, database_url: str) -> None:
        import psycopg

        self._conn = psycopg.connect(database_url, autocommit=True)
        self._conn.execute(
            "CREATE TABLE IF NOT EXISTS records ("
            " kind text NOT NULL, id text NOT NULL, data jsonb NOT NULL,"
            " created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (kind, id))"
        )

    def put(self, kind: str, record: dict[str, Any]) -> dict[str, Any]:
        rec = dict(record)
        rec.setdefault("id", str(uuid.uuid4()))
        self._conn.execute(
            "INSERT INTO records (kind, id, data) VALUES (%s, %s, %s::jsonb) "
            "ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data",
            (kind, rec["id"], json.dumps(rec)),
        )
        return rec

    def get(self, kind: str, record_id: str) -> dict[str, Any] | None:
        row = self._conn.execute(
            "SELECT data FROM records WHERE kind = %s AND id = %s", (kind, record_id)
        ).fetchone()
        return row[0] if row else None

    def list(self, kind: str) -> list[dict[str, Any]]:
        rows = self._conn.execute(
            "SELECT data FROM records WHERE kind = %s ORDER BY created_at", (kind,)
        ).fetchall()
        return [r[0] for r in rows]

    def increment(self, kind: str, record_id: str, field: str, delta: int) -> int:
        """Atomic add on one JSONB field, so concurrent calls do not lose usage."""
        row = self._conn.execute(
            "INSERT INTO records (kind, id, data) VALUES (%s, %s, jsonb_build_object(%s::text, %s::bigint)) "
            "ON CONFLICT (kind, id) DO UPDATE SET data = jsonb_set(records.data, ARRAY[%s::text], "
            "to_jsonb(COALESCE((records.data->>%s::text)::bigint, 0) + %s::bigint)) "
            "RETURNING (data->>%s::text)::bigint",
            (kind, record_id, field, delta, field, field, delta, field),
        ).fetchone()
        return int(row[0])


def build_store(database_url: str | None) -> Store:
    return PostgresStore(database_url) if database_url else MemoryStore()

"""Test doubles and builders shared by the unit tests."""

from __future__ import annotations

from typing import Any

from app.agent import GatewayRequest, ModelGateway
from app.config import Settings
from app.llm import Completion, OfflineModel
from app.seed import seed
from app.store import MemoryStore
from app.tools import build_profiles

ALPHA = "TEN-100001"   # budget 20000 tokens
BETA = "TEN-100002"    # budget 1000 tokens
PROMPT = "What is the retention policy for customer records?"


class ScriptedProvider:
    """Cloud provider stand-in. Each call pops the next scripted step: an exception is raised,
    a Completion is returned; an empty script returns a plain successful answer."""

    name = "bedrock"

    def __init__(self, script: tuple[Any, ...] | list[Any] = ()) -> None:
        self.script = list(script)
        self.calls: list[str] = []

    def complete(self, model_id: str, prompt: str, max_tokens: int, schema: dict[str, Any] | None) -> Completion:
        self.calls.append(model_id)
        step = self.script.pop(0) if self.script else None
        if isinstance(step, Exception):
            raise step
        return step if step is not None else Completion("provider answer", 12, 6)


class AlwaysDown:
    """A provider that is unavailable on every call."""

    name = "down"

    def __init__(self) -> None:
        self.calls = 0

    def complete(self, model_id: str, prompt: str, max_tokens: int, schema: dict[str, Any] | None) -> Completion:
        from app.llm import RetryableProviderError

        self.calls += 1
        raise RetryableProviderError("ServiceUnavailableException")


class RecordingMetrics:
    def __init__(self) -> None:
        self.events: list[tuple[str, float, dict[str, str]]] = []

    def emit(self, name: str, value: float, dims: dict[str, str]) -> None:
        self.events.append((name, value, dims))

    def names(self) -> list[str]:
        return [e[0] for e in self.events]


class Harness:
    """A gateway wired to in-memory store, scripted cloud provider, offline model, and recorders."""

    def __init__(self, provider_script: tuple[Any, ...] = (), model_provider: str = "bedrock", **overrides: Any) -> None:
        self.settings = Settings(model_provider=model_provider, **overrides)
        self.store = MemoryStore()
        seed(self.store)
        self.cloud = ScriptedProvider(provider_script)
        self.sleeps: list[float] = []
        self.metrics = RecordingMetrics()
        self.gateway = ModelGateway(
            self.store,
            build_profiles(model_provider, "std-model-id", "conf-model-id"),
            {"offline": OfflineModel(), "bedrock": self.cloud},
            self.settings,
            self.metrics,
            sleep=self.sleeps.append,
        )

    def invoke(self, tenant: str = ALPHA, classification: str = "internal", prompt: str = PROMPT, **kw: Any):
        return self.gateway.invoke(tenant, GatewayRequest(prompt=prompt, classification=classification, **kw))


def build(provider_script: tuple[Any, ...] = (), model_provider: str = "bedrock", **overrides: Any) -> Harness:
    return Harness(provider_script, model_provider, **overrides)

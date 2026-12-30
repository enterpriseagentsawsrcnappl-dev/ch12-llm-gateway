"""Configuration wiring: Parameter Store overrides, provider wiring, CloudWatch metrics sink."""

from app.agent import CloudWatchMetrics, build_gateway
from app.config import Settings, apply_ssm_overrides
from app.store import MemoryStore


class FakeSSM:
    def __init__(self, values):
        self.values = values
        self.names = []

    def get_parameter(self, Name):
        self.names.append(Name)
        return {"Parameter": {"Name": Name, "Value": self.values[Name.rsplit("/", 1)[-1]]}}


def test_ssm_overrides_read_under_the_configured_prefix_and_cast_types():
    settings = Settings(ssm_parameter_prefix="/platform/gw")
    client = FakeSSM({"per-request-token-budget": "2500", "bedrock-model-id": "model-z"})
    updated = apply_ssm_overrides(settings, client)
    assert updated.per_request_token_budget == 2500
    assert updated.bedrock_model_id == "model-z"
    assert client.names == ["/platform/gw/per-request-token-budget", "/platform/gw/bedrock-model-id"]


def test_offline_mode_wires_only_the_offline_provider():
    gateway = build_gateway(Settings(model_provider="offline"), MemoryStore())
    assert set(gateway.providers) == {"offline"}
    assert not any(p.enabled for p in gateway.profiles.values() if p.provider == "bedrock")


def test_bedrock_mode_wires_the_bedrock_provider_with_an_injected_client():
    gateway = build_gateway(Settings(model_provider="bedrock"), MemoryStore(), bedrock_client=object())
    assert set(gateway.providers) == {"offline", "bedrock"}
    assert gateway.profiles["bedrock-standard"].enabled


def test_cloudwatch_metrics_publish_dimensions_without_tenant_ids():
    calls = []

    class FakeCloudWatch:
        def put_metric_data(self, **kwargs):
            calls.append(kwargs)

    sink = CloudWatchMetrics(Settings(), client=FakeCloudWatch())
    sink.emit("gateway.fallback", 1, {"profile": "offline-local"})
    assert calls[0]["Namespace"] == "AgenticPlatform/LLMGateway"
    dims = calls[0]["MetricData"][0]["Dimensions"]
    assert dims == [{"Name": "profile", "Value": "offline-local"}]

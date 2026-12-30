"""Masking, schema validation and structured-output handling."""

import pytest

from app.llm import Completion
from app.tools import GatewayError, mask_sensitive, mask_value, validate_against_schema
from tests.unit.support import ALPHA, build

OBJECT_SCHEMA = {
    "type": "object",
    "required": ["label", "score"],
    "properties": {
        "label": {"type": "string", "enum": ["low", "high"]},
        "score": {"type": "integer"},
        "tags": {"type": "array", "items": {"type": "string"}},
        "note": {"type": "string"},
    },
}


def test_mask_sensitive_hides_card_email_and_phone_numbers():
    text = "card 4111 1111 1111 1111, mail jane.doe@example.com, phone 555-123-4567"
    masked = mask_sensitive(text)
    assert "4111 1111 1111 1111" not in masked and "1111" in masked
    assert "jane.doe" not in masked and "@example.com" in masked
    assert "555-123-4567" not in masked


def test_mask_sensitive_leaves_plain_text_alone():
    assert mask_sensitive("retention is seven years") == "retention is seven years"


def test_mask_value_applies_to_nested_strings_only():
    value = {"a": ["card 4111 1111 1111 1111"], "n": 4, "ok": True}
    masked = mask_value(value)
    assert "4111 1111 1111 1111" not in masked["a"][0]
    assert masked["n"] == 4 and masked["ok"] is True


def test_schema_accepts_a_matching_value():
    assert validate_against_schema({"label": "low", "score": 3, "tags": ["a"]}, OBJECT_SCHEMA) == []


def test_schema_reports_missing_required_property():
    errors = validate_against_schema({"label": "low"}, OBJECT_SCHEMA)
    assert any("score" in e and "required" in e for e in errors)


def test_schema_reports_wrong_type():
    errors = validate_against_schema({"label": "low", "score": "3"}, OBJECT_SCHEMA)
    assert any("expected integer" in e for e in errors)


def test_schema_rejects_booleans_as_integers():
    errors = validate_against_schema({"label": "low", "score": True}, OBJECT_SCHEMA)
    assert errors


def test_schema_reports_value_outside_enum():
    errors = validate_against_schema({"label": "medium", "score": 1}, OBJECT_SCHEMA)
    assert any("allowed values" in e for e in errors)


def test_schema_checks_array_items():
    errors = validate_against_schema({"label": "low", "score": 1, "tags": [1]}, OBJECT_SCHEMA)
    assert any("$.tags[0]" in e for e in errors)


def test_structured_output_is_returned_when_valid():
    h = build([Completion('{"label": "high", "score": 9}', 10, 8)])
    from app.agent import GatewayRequest

    resp = h.gateway.invoke(ALPHA, GatewayRequest(prompt="rate it", classification="public", schema=OBJECT_SCHEMA))
    assert resp.structured == {"label": "high", "score": 9}


def test_structured_output_that_is_not_json_is_rejected_with_502():
    h = build([Completion("not json at all", 10, 4)])
    from app.agent import GatewayRequest

    with pytest.raises(GatewayError) as exc:
        h.gateway.invoke(ALPHA, GatewayRequest(prompt="rate it", classification="public", schema=OBJECT_SCHEMA))
    assert exc.value.status == 502
    assert exc.value.code == "STRUCTURED_OUTPUT_INVALID"


def test_structured_output_that_breaks_the_schema_is_rejected_with_502():
    h = build([Completion('{"label": "maybe", "score": 1}', 10, 4)])
    from app.agent import GatewayRequest

    with pytest.raises(GatewayError) as exc:
        h.gateway.invoke(ALPHA, GatewayRequest(prompt="rate it", classification="public", schema=OBJECT_SCHEMA))
    assert exc.value.code == "STRUCTURED_OUTPUT_INVALID"


def test_structured_strings_are_masked_after_validation():
    h = build([Completion('{"label": "low", "score": 1, "note": "card 4111 1111 1111 1111"}', 10, 4)])
    from app.agent import GatewayRequest

    resp = h.gateway.invoke(ALPHA, GatewayRequest(prompt="rate it", classification="public", schema=OBJECT_SCHEMA))
    assert "4111 1111 1111 1111" not in resp.text
    assert "4111 1111 1111 1111" not in resp.structured["note"]


def test_plain_text_output_is_masked_before_it_is_returned():
    h = build([Completion("write to jane.doe@example.com", 10, 4)])
    resp = h.invoke(tenant=ALPHA, classification="public")
    assert "jane.doe@" not in resp.text

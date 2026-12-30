"""Routing by data classification. Acceptance: confidential requests reach only approved profiles."""

import pytest

from app.tools import CLASSIFICATIONS, GatewayError, ModelProfile, build_profiles, select_profile

MODES = ("bedrock", "offline")


def profiles(mode: str):
    return build_profiles(mode, "std-model-id", "conf-model-id")


@pytest.mark.parametrize("mode", MODES)
def test_confidential_requests_reach_only_approved_profiles(mode):
    chosen = select_profile(profiles(mode), "confidential")
    assert "confidential" in chosen.approved_for
    assert chosen.enabled
    assert chosen.name != "bedrock-standard"


def test_confidential_never_routes_to_standard_profile_even_when_enabled():
    chosen = select_profile(profiles("bedrock"), "confidential")
    assert chosen.name == "bedrock-confidential"


@pytest.mark.parametrize("classification", ["public", "internal"])
def test_public_and_internal_use_standard_cloud_profile_in_bedrock_mode(classification):
    assert select_profile(profiles("bedrock"), classification).name == "bedrock-standard"


@pytest.mark.parametrize("classification", CLASSIFICATIONS)
def test_offline_mode_routes_every_classification_to_offline_profile(classification):
    assert select_profile(profiles("offline"), classification).name == "offline-local"


def test_disabled_cloud_profiles_are_never_selected_in_offline_mode():
    for classification in CLASSIFICATIONS:
        assert select_profile(profiles("offline"), classification).provider == "offline"


def test_unknown_classification_is_denied_by_default():
    with pytest.raises(GatewayError) as exc:
        select_profile(profiles("bedrock"), "restricted")
    assert exc.value.status == 403
    assert exc.value.code == "CLASSIFICATION_DENIED"


def test_no_approved_profile_means_denial():
    table = profiles("offline")
    table["offline-local"] = ModelProfile("offline-local", "offline", "m", frozenset({"public"}), True)
    with pytest.raises(GatewayError) as exc:
        select_profile(table, "confidential")
    assert exc.value.code == "CLASSIFICATION_DENIED"


@pytest.mark.parametrize("mode", MODES)
def test_every_profile_approval_names_a_known_classification(mode):
    for profile in profiles(mode).values():
        assert profile.approved_for <= set(CLASSIFICATIONS)

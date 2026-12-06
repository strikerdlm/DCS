"""Synthetic applicability checks; no study records or model inference."""

import json
from dataclasses import replace

import pytest

from tinydcs.aggregate_audit_contract import (
    AggregateDescriptor,
    CommonDenominator,
    Membership,
    compare_aggregate_events,
)
from tinydcs.metrics import aggregate_event_audit

MEMBERS = Membership("synthetic-exposure-v1", ("A", "B", "C", "D"))
OBS = AggregateDescriptor(
    endpoint="clinical-dcs-v1",
    unit="exposure",
    origin="chamber-exit",
    horizon_seconds=7200,
    eligibility_revision="synthetic-2026-12-06",
    source_locator="synthetic events, row 1",
    cohort=MEMBERS,
    complete_ascertainment=True,
)
PRED = replace(OBS, source_locator="synthetic predictions, row 1")


def compare(obs=OBS, pred=PRED, *, events=2, n_observed=4, n_predicted=4, probability=0.5):
    result = compare_aggregate_events(
        observed=obs,
        predicted=pred,
        events=events,
        observed_n=n_observed,
        predicted_n=n_predicted,
        mean_probability=probability,
    )
    json.dumps(result, allow_nan=False)
    return result


def test_same_membership_reordered_matches_numeric_audit():
    reordered = replace(PRED, cohort=replace(MEMBERS, keys=("D", "B", "A", "C")))
    result = compare(pred=reordered)
    audit = aggregate_event_audit(2, 4, 0.5)
    assert result["status"] == "comparable"
    assert result["reasons"] == []
    assert result["observed_to_expected"] == audit["observed_to_expected"] == 1.0
    assert result["expected_events"] == audit["expected_events"] == 2.0
    assert result["matched_definition"] == {
        "endpoint": "clinical-dcs-v1",
        "unit": "exposure",
        "origin": "chamber-exit",
        "horizon_seconds": 7200,
        "eligibility_revision": "synthetic-2026-12-06",
        "complete_ascertainment": True,
    }
    assert result["iid_binomial_95"] is None
    assert result["cohort_sha256"] == compare()["cohort_sha256"]


def test_same_size_different_membership_conceals_apparent_double_ratio():
    substituted = replace(PRED, cohort=replace(MEMBERS, keys=("E", "B", "C", "D")))
    assert aggregate_event_audit(2, 4, 0.25)["observed_to_expected"] == 2.0
    result = compare(pred=substituted, probability=0.25)
    assert result["status"] == "blocked"
    assert result["reasons"] == ["cohort_membership_mismatch"]
    assert result["observed_to_expected"] is None
    assert result["expected_events"] is None
    assert result["predicted"] == {
        "n": 4,
        "mean_probability": 0.25,
        "source_locator": PRED.source_locator,
    }


@pytest.mark.parametrize(
    "changes, reason",
    [
        ({"endpoint": "doppler-vge-v1"}, "endpoint_mismatch"),
        ({"endpoint": "unknown"}, "predicted_endpoint_missing"),
        ({"origin": "chamber-entry"}, "origin_mismatch"),
        ({"origin": "  "}, "predicted_origin_missing"),
        ({"horizon_seconds": 3600}, "horizon_mismatch"),
        ({"horizon_seconds": True}, "predicted_horizon_invalid"),
        ({"eligibility_revision": "another-release"}, "eligibility_revision_mismatch"),
        ({"source_locator": None}, "predicted_source_missing"),
        ({"unit": "person"}, "unit_mismatch"),
        ({"unit": "patient-days"}, "predicted_unit_invalid"),
        ({"cohort": None}, "predicted_cohort_unverified"),
        ({"cohort": replace(MEMBERS, namespace="another-frame")}, "cohort_namespace_mismatch"),
        (
            {"cohort": replace(MEMBERS, keys=("A", "B", "C", "A"))},
            "predicted_cohort_duplicate_keys",
        ),
        ({"cohort": replace(MEMBERS, keys=("A", "B", "C"))}, "predicted_cohort_size_mismatch"),
        (
            {"cohort": replace(MEMBERS, keys=("A", "B", "C", "unknown"))},
            "predicted_cohort_invalid_keys",
        ),
    ],
)
def test_incompatible_descriptors_withhold_comparison(changes, reason):
    result = compare(pred=replace(PRED, **changes))
    assert result["status"] == "blocked"
    assert reason in result["reasons"]
    assert result["observed_to_expected"] is None
    assert result["cohort_sha256"] is None


@pytest.mark.parametrize("status", [False, None, 1])
def test_ascertainment_must_extend_through_entire_observation_window(status):
    result = compare(obs=replace(OBS, complete_ascertainment=status))
    assert result["reasons"] == ["observed_ascertainment_unverified"]
    assert result["observed_to_expected"] is None


def test_verified_historical_aggregate_and_independent_summary_provenance():
    design = CommonDenominator("a" * 64, "synthetic table 3, shared analysis set", 4)
    result = compare(obs=replace(OBS, cohort=design), pred=replace(PRED, cohort=design))
    assert result["observed_to_expected"] == 1.0
    assert result["cohort_basis"] == "documented_common_denominator"
    assert result["cohort_sha256"] is None
    assert result["common_denominator"] == {
        "source_sha256": design.source_sha256,
        "source_locator": design.source_locator,
    }
    assert result["observed"]["source_locator"] != result["predicted"]["source_locator"]


@pytest.mark.parametrize(
    "changed, reason",
    [
        ({"source_sha256": "b" * 64}, "common_denominator_mismatch"),
        ({"source_locator": "different cohort in same source"}, "common_denominator_mismatch"),
        ({"source_locator": "unknown"}, "predicted_common_denominator_unverified"),
        ({"source_sha256": "same table as above"}, "predicted_common_denominator_unverified"),
        ({"n": 3}, "predicted_cohort_size_mismatch"),
    ],
)
def test_historical_evidence_must_identify_same_documented_denominator(changed, reason):
    design = CommonDenominator("a" * 64, "synthetic table 3, shared analysis set", 4)
    result = compare(
        obs=replace(OBS, cohort=design), pred=replace(PRED, cohort=replace(design, **changed))
    )
    assert reason in result["reasons"]
    assert result["observed_to_expected"] is None


def test_cannot_compare_different_linkage_bases():
    design = CommonDenominator("a" * 64, "synthetic table 3, shared analysis set", 4)
    result = compare(pred=replace(PRED, cohort=design))
    assert result["reasons"] == ["cohort_basis_mismatch"]
    assert result["observed_to_expected"] is None


@pytest.mark.parametrize(
    "kwargs, reason",
    [
        ({"n_predicted": 3}, "denominator_mismatch"),
        ({"events": True}, "observed_counts_invalid"),
        ({"events": 5}, "observed_counts_invalid"),
        ({"n_observed": 0}, "observed_counts_invalid"),
        ({"probability": float("nan")}, "predicted_probability_invalid"),
        ({"probability": True}, "predicted_probability_invalid"),
    ],
)
def test_invalid_or_mismatched_aggregate_inputs(kwargs, reason):
    result = compare(**kwargs)
    assert reason in result["reasons"]
    assert result["observed_to_expected"] is None


def test_zero_expected_never_becomes_zero_ratio():
    result = compare(events=0, probability=0.0)
    assert result["status"] == "undefined"
    assert result["reasons"] == ["zero_expected_events"]
    assert result["expected_events"] == 0
    assert result["observed_to_expected"] is None


def test_zero_observed_with_positive_expectation_is_valid():
    assert compare(events=0)["observed_to_expected"] == 0


def test_unrepresentable_ratio_does_not_leak_infinity_into_receipt():
    result = compare(probability=5e-324)
    assert result["status"] == "undefined"
    assert result["reasons"] == ["ratio_not_finite"]
    assert result["observed_to_expected"] is None


def test_blocked_contract_does_not_call_numeric_helper(monkeypatch):
    def unexpected(*args, **kwargs):
        pytest.fail("aggregate_event_audit ran on an unmatched endpoint")

    monkeypatch.setattr("tinydcs.aggregate_audit_contract.aggregate_event_audit", unexpected)
    result = compare(pred=replace(PRED, endpoint="doppler-vge-v1"))
    assert result["reasons"] == ["endpoint_mismatch"]
    assert result["expected_events"] is None

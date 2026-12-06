"""Fail-closed comparability receipt for offline observed-to-expected audits."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from math import isfinite
from numbers import Integral, Real

from .metrics import aggregate_event_audit


@dataclass(frozen=True, slots=True)
class Membership:
    """Versioned key namespace and exact, unique opaque analysis-unit keys."""

    namespace: str
    keys: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class CommonDenominator:
    """Reviewed locator explicitly linking both aggregates to one analysis set."""

    source_sha256: str
    source_locator: str
    n: int


@dataclass(frozen=True, slots=True)
class AggregateDescriptor:
    """Versioned outcome and eligibility definitions, and cumulative window."""

    endpoint: str | None
    unit: str | None
    origin: str | None
    horizon_seconds: int | None
    eligibility_revision: str | None
    source_locator: str | None
    cohort: Membership | CommonDenominator | None
    # Applies to observations only. Early events may be known before the horizon;
    # event-free units require documented ascertainment through the horizon.
    complete_ascertainment: bool | None = None


def _known(value):
    return (
        isinstance(value, str)
        and value == value.strip()
        and value.casefold()
        not in {"", "unknown", "unverified", "unspecified", "na", "n/a", "tbd", "-"}
    )


def _count(value):
    return isinstance(value, Integral) and not isinstance(value, bool)


def _validate_cohort(cohort, n, side):
    if isinstance(cohort, Membership):
        if (
            not _known(cohort.namespace)
            or not isinstance(cohort.keys, tuple)
            or not cohort.keys
            or not all(_known(key) for key in cohort.keys)
        ):
            return f"{side}_cohort_invalid_keys"
        if len(set(cohort.keys)) != len(cohort.keys):
            return f"{side}_cohort_duplicate_keys"
        if n is not None and len(cohort.keys) != n:
            return f"{side}_cohort_size_mismatch"
    elif isinstance(cohort, CommonDenominator):
        if (
            not _known(cohort.source_locator)
            or not isinstance(cohort.source_sha256, str)
            or not re.fullmatch(r"[0-9a-f]{64}", cohort.source_sha256)
            or not _count(cohort.n)
            or cohort.n <= 0
        ):
            return f"{side}_common_denominator_unverified"
        if n is not None and cohort.n != n:
            return f"{side}_cohort_size_mismatch"
    else:
        return f"{side}_cohort_unverified"
    return None


def _cohort_mismatch(observed, predicted):
    if isinstance(observed, Membership) and isinstance(predicted, Membership):
        if observed.namespace != predicted.namespace:
            return "cohort_namespace_mismatch"
        if set(observed.keys) != set(predicted.keys):
            return "cohort_membership_mismatch"
    elif isinstance(observed, CommonDenominator) and isinstance(predicted, CommonDenominator):
        if observed != predicted:
            return "common_denominator_mismatch"
    else:
        return "cohort_basis_mismatch"
    return None


def compare_aggregate_events(
    *,
    observed: AggregateDescriptor,
    predicted: AggregateDescriptor,
    events: int,
    observed_n: int,
    predicted_n: int,
    mean_probability: float,
) -> dict:
    """Return separate input summaries and a ratio only if comparability is established.

    Callers resolve ontology IDs and verify source locators and ascertainment before
    constructing the descriptors. The checker performs no data access or linkage
    inference. A compatible receipt supports descriptive comparison only.
    """
    reasons = []
    descriptor_checks = (
        ("endpoint", _known, "missing", "endpoint_mismatch"),
        ("unit", lambda x: x in ("person", "exposure"), "invalid", "unit_mismatch"),
        ("origin", _known, "missing", "origin_mismatch"),
        ("horizon_seconds", lambda x: _count(x) and x > 0, "invalid", "horizon_mismatch"),
        ("eligibility_revision", _known, "missing", "eligibility_revision_mismatch"),
    )
    for field, valid, label, mismatch in descriptor_checks:
        left, right = getattr(observed, field), getattr(predicted, field)
        reason_field = "horizon" if field == "horizon_seconds" else field
        left_valid, right_valid = valid(left), valid(right)
        if not left_valid:
            reasons.append(f"observed_{reason_field}_{label}")
        if not right_valid:
            reasons.append(f"predicted_{reason_field}_{label}")
        if left_valid and right_valid and left != right:
            reasons.append(mismatch)

    obs_source = observed.source_locator if _known(observed.source_locator) else None
    pred_source = predicted.source_locator if _known(predicted.source_locator) else None
    if obs_source is None:
        reasons.append("observed_source_missing")
    if pred_source is None:
        reasons.append("predicted_source_missing")
    if observed.complete_ascertainment is not True:
        reasons.append("observed_ascertainment_unverified")

    observed_n = int(observed_n) if _count(observed_n) and observed_n > 0 else None
    predicted_n = int(predicted_n) if _count(predicted_n) and predicted_n > 0 else None
    events = (
        int(events)
        if _count(events) and observed_n is not None and 0 <= events <= observed_n
        else None
    )
    p = (
        float(mean_probability)
        if isinstance(mean_probability, Real)
        and not isinstance(mean_probability, bool)
        and 0 <= mean_probability <= 1
        and isfinite(mean_probability)
        else None
    )
    if events is None:
        reasons.append("observed_counts_invalid")
    if predicted_n is None:
        reasons.append("predicted_count_invalid")
    if p is None:
        reasons.append("predicted_probability_invalid")
    if observed_n is not None and predicted_n is not None and observed_n != predicted_n:
        reasons.append("denominator_mismatch")

    left, right = observed.cohort, predicted.cohort
    issues = (
        _validate_cohort(left, observed_n, "observed"),
        _validate_cohort(right, predicted_n, "predicted"),
    )
    reasons.extend(issue for issue in issues if issue)
    if not any(issues):
        mismatch = _cohort_mismatch(left, right)
        if mismatch:
            reasons.append(mismatch)

    result = {
        "status": "blocked",
        "reasons": reasons,
        "observed": {"n": observed_n, "events": events, "source_locator": obs_source},
        "predicted": {"n": predicted_n, "mean_probability": p, "source_locator": pred_source},
        "matched_definition": None,
        "cohort_basis": None,
        "cohort_sha256": None,
        "expected_events": None,
        "observed_to_expected": None,
        "iid_binomial_95": None,
        "interpretation": "aggregate descriptive diagnostic; not individual validation",
    }
    if reasons:
        return result

    result["matched_definition"] = {
        "endpoint": observed.endpoint,
        "unit": observed.unit,
        "origin": observed.origin,
        "horizon_seconds": int(observed.horizon_seconds),
        "eligibility_revision": observed.eligibility_revision,
        "complete_ascertainment": True,
    }
    if isinstance(left, Membership):
        material = json.dumps([left.namespace, sorted(left.keys)], separators=(",", ":"))
        result["cohort_basis"] = "exact_membership"
        result["cohort_sha256"] = hashlib.sha256(material.encode("utf-8")).hexdigest()
    else:
        result["cohort_basis"] = "documented_common_denominator"
        result["common_denominator"] = {
            "source_sha256": left.source_sha256,
            "source_locator": left.source_locator,
        }

    try:
        audit = aggregate_event_audit(events, observed_n, p)
    except OverflowError:
        result.update(status="undefined", reasons=["numeric_range_exceeded"])
        return result
    ratio = audit["observed_to_expected"]
    result["expected_events"] = audit["expected_events"]
    if ratio is None:
        result.update(status="undefined", reasons=["zero_expected_events"])
    elif not isfinite(ratio):
        result.update(status="undefined", reasons=["ratio_not_finite"])
    else:
        result.update(status="comparable", observed_to_expected=ratio)
    return result

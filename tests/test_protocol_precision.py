"""Prospective research precision: strict bounds and design abstention."""

import json
import math

import pytest
from scipy.stats import beta

from tinydcs.protocol_precision import (
    assess_zero_event_cohort,
    main,
    minimum_zero_event_exposures,
    zero_event_upper_bound,
)


def test_nasa_reference_and_strict_boundary():
    assert minimum_zero_event_exposures(0.04) == 74
    assert zero_event_upper_bound(73) >= 0.04
    assert zero_event_upper_bound(74) < 0.04
    assert minimum_zero_event_exposures(0.01) == 299
    assert minimum_zero_event_exposures(0.5, 0.5) == 2


@pytest.mark.parametrize("n", [1, 47, 74, 299, 10000])
@pytest.mark.parametrize("confidence", [0.9, 0.95, 0.99])
def test_exact_bound_against_beta_quantile(n, confidence):
    assert zero_event_upper_bound(n, confidence) == pytest.approx(
        beta.ppf(confidence, 1, n), rel=1e-12
    )


@pytest.mark.parametrize("risk", [0.001, 0.005, 0.04, 0.1, 0.5])
def test_minimum_is_minimal(risk):
    n = minimum_zero_event_exposures(risk)
    assert zero_event_upper_bound(n) < risk
    if n > 1:
        assert zero_event_upper_bound(n - 1) >= risk


def test_assessment_requires_design_flags_and_zero_events():
    denied = assess_zero_event_cohort(100, 0, target_risk=0.04)
    assert denied["one_sided_upper_bound"] is None
    assert denied["precision_target_met_under_declared_assumptions"] is None
    assert not denied["operational_safety_certification"]
    flags = dict(iid_common_risk=True, complete_followup=True, fixed_sample=True)
    passed = assess_zero_event_cohort(74, 0, target_risk=0.04, **flags)
    assert passed["precision_target_met_under_declared_assumptions"] is True
    failed = assess_zero_event_cohort(73, 0, target_risk=0.04, **flags)
    assert failed["precision_target_met_under_declared_assumptions"] is False
    observed = assess_zero_event_cohort(100, 1, target_risk=0.04, **flags)
    assert observed["one_sided_upper_bound"] is None


@pytest.mark.parametrize("risk", [0, 1, -0.1, math.nan, math.inf, True])
def test_invalid_risk(risk):
    with pytest.raises(ValueError):
        minimum_zero_event_exposures(risk)


@pytest.mark.parametrize("n", [0, -1, 1.2, True])
def test_invalid_count(n):
    with pytest.raises(ValueError):
        zero_event_upper_bound(n)


def test_cli(capsys):
    assert main(["--target-risk", "0.04"]) == 0
    assert json.loads(capsys.readouterr().out)["minimum_iid_zero_event_exposures"] == 74
    assert main(["--target-risk", "0.04", "--exposures", "74", "--events", "0"]) == 0
    assert json.loads(capsys.readouterr().out)["one_sided_upper_bound"] is None

"""Aggregate diagnostics do not convert model probabilities into clinical outcomes."""

import pytest

from tinydcs.metrics import aggregate_event_audit


def test_schirato_aggregate_recalculation():
    result = aggregate_event_audit(3, 31, 0.0486)
    assert result["observed_fraction"] == pytest.approx(3 / 31)
    assert result["expected_events"] == pytest.approx(1.5066)
    assert result["observed_to_expected"] == pytest.approx(3 / 1.5066)
    assert result["iid_binomial_95"] is None


def test_binomial_interval_explicit_assumption():
    result = aggregate_event_audit(3, 31, 0.0486, independent_exposures=True)
    low, high = result["iid_binomial_95"]
    assert low == pytest.approx(0.02042, abs=0.0001)
    assert high == pytest.approx(0.25754, abs=0.0001)
    assert aggregate_event_audit(0, 10, 0)["observed_to_expected"] is None
    assert aggregate_event_audit(0, 10, 0, independent_exposures=True)["iid_binomial_95"][0] == 0
    assert aggregate_event_audit(10, 10, 1, independent_exposures=True)["iid_binomial_95"][1] == 1


@pytest.mark.parametrize("events,exposures,p", [(3, 2, .1), (0, 0, .1), (1.5, 3, .1), (1, 3, float("nan")), (1, 3, 1.1), (True, 3, .1)])
def test_invalid_aggregate_inputs(events, exposures, p):
    with pytest.raises(ValueError):
        aggregate_event_audit(events, exposures, p)

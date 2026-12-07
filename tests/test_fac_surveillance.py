from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from tinydcs.fac_surveillance import AerobicCapacity, ClinicalSignal, Oxygenation, Surveillance

START = datetime(2026, 1, 1, tzinfo=timezone.utc)


def at(minute):
    return START + timedelta(minutes=minute)


def timing(observed, available):
    return dict(observed_at_utc=at(observed), available_at_utc=at(available), source_reference="synthetic")


def fixture():
    return Surveillance(
        schema_version="fac-surveillance/1",
        aerobic_capacity=AerobicCapacity(vo2peak_ml_kg_min=40, basis="measured", **timing(-30, -10)),
        oxygenation=(Oxygenation(observation_id="o1", spo2_pct=82, quality="usable", **timing(5, 6)),),
        signals=(ClinicalSignal(observation_id="s1", kind="symptom", code="paresthesia",
                                state="present", **timing(5, 9)),),
    )


def test_cutoff_and_late_arrival():
    data = fixture()
    data.validate_window(START, at(10), at(-5))
    baseline = data.available_as_of(START, START, dynamic=False)
    assert baseline.aerobic_capacity and not baseline.oxygenation and not baseline.signals
    assert data.available_as_of(at(-20), START, dynamic=False).aerobic_capacity is None
    assert not data.available_as_of(at(5), START, dynamic=True).oxygenation
    assert len(data.available_as_of(at(6), START, dynamic=True).oxygenation) == 1
    assert not data.available_as_of(at(6), START, dynamic=True).signals
    assert len(data.available_as_of(at(9), START, dynamic=True).signals) == 1
    with pytest.raises(ValueError):
        data.available_as_of(at(1), START, dynamic=False)


@pytest.mark.parametrize("value", [-1, 101, float("nan"), float("inf"), True, "82"])
def test_invalid_oxygenation(value):
    with pytest.raises(ValidationError):
        Oxygenation(observation_id="o1", spo2_pct=value, quality="usable", **timing(1, 2))


def test_missing_and_artifact_distinguished():
    missing = Oxygenation(observation_id="o1", quality="missing", **timing(1, 2))
    artifact = Oxygenation(observation_id="o2", spo2_pct=50, quality="artifact", **timing(1, 2))
    assert missing.spo2_pct is None and artifact.quality == "artifact"
    with pytest.raises(ValidationError):
        Oxygenation(observation_id="o1", quality="usable", **timing(1, 2))
    with pytest.raises(ValidationError):
        Oxygenation(observation_id="o1", spo2_pct=0, quality="missing", **timing(1, 2))


def test_chronology_and_duplicate_ids():
    data = fixture()
    with pytest.raises(ValueError):
        data.validate_window(START, at(8))
    with pytest.raises(ValueError):
        data.validate_window(START, at(10), at(-15))
    with pytest.raises(ValidationError):
        Oxygenation(observation_id="o1", quality="missing", **timing(2, 1))
    with pytest.raises(ValidationError):
        Surveillance(schema_version="fac-surveillance/1", oxygenation=data.oxygenation * 2)
    with pytest.raises(ValueError):
        data.available_as_of(datetime(2026, 1, 1), START, dynamic=True)


def test_signals_are_not_adjudicated_endpoints():
    data = fixture()
    with pytest.raises(ValidationError):
        ClinicalSignal(observation_id="s1", kind="dcs", code="diagnosis", state="present", **timing(1, 2))
    assert "clinical" not in data.model_dump()

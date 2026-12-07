"""Timestamped FAC research observations; no diagnostic or probability output."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

Code = Annotated[str, Field(min_length=1, max_length=120, pattern=r"^[A-Za-z0-9_./:-]+$")]
Reference = Annotated[str, Field(min_length=1, max_length=500, pattern=r"\S")]


class ResearchInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, frozen=True)


class TimedEvidence(ResearchInput):
    observed_at_utc: AwareDatetime
    available_at_utc: AwareDatetime
    source_reference: Reference

    @model_validator(mode="after")
    def check_availability(self):
        if self.available_at_utc < self.observed_at_utc:
            raise ValueError("evidence cannot be available before observation")
        return self


class AerobicCapacity(TimedEvidence):
    vo2peak_ml_kg_min: Annotated[float, Field(gt=0, strict=True)]
    basis: Literal["measured", "documented", "estimated"]


class Oxygenation(TimedEvidence):
    observation_id: Code
    spo2_pct: Annotated[float, Field(ge=0, le=100, strict=True)] | None = None
    quality: Literal["usable", "artifact", "missing", "unknown"]

    @model_validator(mode="after")
    def check_measurement(self):
        if self.quality == "usable" and self.spo2_pct is None:
            raise ValueError("usable oxygenation requires a reading")
        if self.quality == "missing" and self.spo2_pct is not None:
            raise ValueError("missing oxygenation must have a null reading")
        return self


class ClinicalSignal(TimedEvidence):
    observation_id: Code
    kind: Literal["symptom", "neurologic_finding", "oxygen_event", "recompression_event"]
    code: Code
    state: Literal["present", "absent", "unknown"]


class Surveillance(ResearchInput):
    schema_version: Literal["fac-surveillance/1"]
    aerobic_capacity: AerobicCapacity | None = None
    oxygenation: tuple[Oxygenation, ...] = ()
    signals: tuple[ClinicalSignal, ...] = ()

    @model_validator(mode="after")
    def check_ids(self):
        ids = [x.observation_id for x in (*self.oxygenation, *self.signals)]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate surveillance observation identifier")
        return self

    def validate_window(self, start: datetime, recorded: datetime, plan_cutoff=None):
        cutoff = min(start, recorded, plan_cutoff or start)
        if self.aerobic_capacity and self.aerobic_capacity.available_at_utc > cutoff:
            raise ValueError("aerobic capacity must be available by the baseline cutoff")
        for item in (*self.oxygenation, *self.signals):
            if not start <= item.observed_at_utc <= item.available_at_utc <= recorded:
                raise ValueError("dynamic evidence lies outside the recorded exposure window")

    def available_as_of(self, origin: datetime, start: datetime, *, dynamic: bool):
        """Return available evidence only; preserve missingness and quality flags."""
        if any(t.tzinfo is None or t.utcoffset() is None for t in (origin, start)):
            raise ValueError("timezone-aware forecast origin and exposure start required")
        if not dynamic and origin > start:
            raise ValueError("baseline forecast origin must not follow exposure start")
        aerobic = self.aerobic_capacity
        if aerobic and aerobic.available_at_utc > min(origin, start):
            aerobic = None
        return Surveillance(
            schema_version=self.schema_version,
            aerobic_capacity=aerobic,
            oxygenation=tuple(x for x in self.oxygenation if dynamic and x.available_at_utc <= origin),
            signals=tuple(x for x in self.signals if dynamic and x.available_at_utc <= origin),
        )

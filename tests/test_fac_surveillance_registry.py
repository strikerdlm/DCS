"""Integration checks for the optional prospective registry extension."""

import hashlib
import json
import sqlite3

import pytest

from scripts.fac_chamber_registry import Snapshot, append, initialize


def document():
    return {
        "schema_version": "fac-chamber/1",
        "participant_id": "synthetic-p1",
        "exposure_id": "synthetic-e1",
        "chamber_session_id": "s1",
        "protocol_id": "p1",
        "protocol_version": "1",
        "revision": 1,
        "revision_reason": "synthetic",
        "start_utc": "2026-01-01T12:00:00Z",
        "recorded_at_utc": "2026-01-01T12:10:00Z",
        "source_reference": "synthetic",
        "source_version": "1",
        "source_sha256": "0" * 64,
        "extraction_method": "synthetic",
    }


def test_legacy_canonical_payload_and_replay(tmp_path):
    path = tmp_path / "registry.sqlite"
    initialize(path)
    raw = json.dumps(document()).encode()
    legacy = Snapshot.model_validate_json(raw).model_dump(mode="json", exclude={"surveillance"})
    expected = hashlib.sha256(
        json.dumps(legacy, ensure_ascii=False, allow_nan=False, sort_keys=True,
                   separators=(",", ":")).encode()
    ).hexdigest()
    assert append(path, raw) == "recorded"
    assert append(path, raw) == "already_recorded"
    with sqlite3.connect(path) as db:
        digest, payload = db.execute("SELECT payload_sha256, document FROM snapshot").fetchone()
    assert digest == expected
    assert "surveillance" not in json.loads(payload)


def test_revision_keeps_aerobic_baseline_frozen(tmp_path):
    path = tmp_path / "registry.sqlite"
    initialize(path)
    data = document()
    data["surveillance"] = {
        "schema_version": "fac-surveillance/1",
        "aerobic_capacity": {
            "observed_at_utc": "2026-01-01T11:00:00Z",
            "available_at_utc": "2026-01-01T11:30:00Z",
            "source_reference": "synthetic",
            "basis": "measured",
            "vo2peak_ml_kg_min": 40,
        },
    }
    assert append(path, json.dumps(data).encode()) == "recorded"
    data["revision"] = 2
    data["recorded_at_utc"] = "2026-01-01T12:20:00Z"
    data["surveillance"]["oxygenation"] = [
        {
            "observation_id": "o1",
            "observed_at_utc": "2026-01-01T12:05:00Z",
            "available_at_utc": "2026-01-01T12:06:00Z",
            "source_reference": "synthetic",
            "spo2_pct": 82,
            "quality": "usable",
        }
    ]
    assert append(path, json.dumps(data).encode()) == "recorded"
    data["revision"] = 3
    data["surveillance"]["aerobic_capacity"]["vo2peak_ml_kg_min"] = 42
    with pytest.raises(ValueError, match="baseline aerobic capacity is frozen"):
        append(path, json.dumps(data).encode())
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT count(*) FROM snapshot").fetchone() == (2,)

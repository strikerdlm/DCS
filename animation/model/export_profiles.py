"""Freeze four repository presets and one synthetic extreme-pressure comparison."""

import argparse
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from mechanistic import atmosphere
from tinydcs.aviation_models import evaluate
from tinydcs.chamber_outcomes import OutcomeInputs, _profile, predict_outcomes, protocols
from tinydcs.exposure import ExposureProfile
from tinydcs.exposure_physics import Ramp, derive_physiology

OUT = Path(__file__).with_name("profiles.json")
WATER_37_KPA = 6.2823  # NISTIR 5078, Table 1, 37 °C: 0.0062823 MPa
MODEL_FILES = (
    "mechanistic/atmosphere.py", "mechanistic/conkin_nasa.py",
    "tinydcs/chamber_outcomes.py", "tinydcs/aviation_models.py",
    "tinydcs/chamber_equations.py", "tinydcs/hypobaric.py",
    "tinydcs/exposure.py", "tinydcs/exposure_physics.py",
)


def profile_export(preset):
    inputs = OutcomeInputs(**preset["defaults"])
    result = predict_outcomes(inputs)
    rows = [r for r in result["outcomes"] if r["evidence_class"] == "published_reference"]
    clinical = next(r for r in rows if r["id"] == "symptomatic_dcs")
    request = dict(model_id=clinical["model_id"], endpoint=clinical["id"],
                   window="during_plateau", source_protocol=inputs.protocol_id,
                   horizon_minutes=inputs.time_at_altitude_min,
                   reference_population=clinical["population"], prediction_origin="plateau_arrival")
    raw = _profile(inputs)
    profile = ExposureProfile.model_validate(raw | {"prediction_request": request})
    training = inputs.protocol_id == "aviation_training"
    kinetics = "fixed_360" if training else "nasa_2020"
    physics = derive_physiology(profile, kinetics)
    if physics["status"] != "available_under_declared_assumptions":
        raise ValueError(f"Incomplete trajectory for {inputs.protocol_id}")
    segments, checks = [], []
    for entry, segment in zip(physics["trajectory"], profile.segments, strict=True):
        # This lightweight export supports one linear pressure ramp and one fixed
        # breathing mixture per phase. Reject future incompatible preset changes.
        if (segment.end_gas or segment.breathing_overpressure_pa or segment.gas is None
                or len(entry["rate_blocks"]) != 1):
            raise ValueError(f"Unsupported segment {segment.id}")
        fraction = segment.gas.nitrogen_fraction
        a, b = (entry[k] / 1000 for k in ("start_pressure_pa", "end_pressure_pa"))
        duration = (entry["end_seconds"] - entry["start_seconds"]) / 60
        rate = entry["rate_blocks"][0]["rate_per_minute"]
        initial = entry["start_nitrogen_pa"] / 1000
        ramp = Ramp(initial, a, b, a*fraction, b*fraction, duration*60, rate/60)
        if abs(ramp.tissue(1) - entry["end_nitrogen_pa"] / 1000) > 1e-10:
            raise ValueError("Ramp reconstruction differs from the repository trajectory")
        segments.append(dict(phase=segment.phase, startMin=segment.start, endMin=segment.end,
                             startKpa=a, endKpa=b, startTissueKpa=initial,
                             nitrogenFraction=fraction, ratePerMin=rate))
        for u in (0, 0.005, 0.25, 0.5, 0.875, 1):
            pressure = ramp.pressure(u)
            # The repository uses the nominal 14.7 psia surface. The inverse
            # atmosphere accepts up to 1 atm, so display that surface as 0 ft.
            height = atmosphere.pressure_atm_to_altitude_ft(min(1, pressure/101.325))
            checks.append(dict(minute=segment.start + duration*u, pressureKpa=pressure,
                               tissueN2Kpa=ramp.tissue(u), altitudeFt=float(height)))
    unsupported_reason = preset.get("unsupportedReason", "Short air-breathing plateau outside the chamber reference.")
    if preset["id"] == "nasa_2020_table5":
        unsupported_reason = "6.5 psia is outside the repository's supported Doppler pressure protocols."
    endpoints = [
        dict(id=row["id"], label=row["label"], probability=row["probability_fraction"],
             modelId=row["model_id"], digest=row["model_digest"], version=row["coefficient_version"],
             reason=(unsupported_reason if row["applicability"]["reasons"] else ""),
             reasons=row["applicability"]["reasons"], population=row["population"],
             window=row["window"], detail=row["endpoint"], uncertainty=row["uncertainty"]["detail"])
        for row in rows
    ]
    # Use the original 240-min plateau throughout. Evaluate the repo's model
    # at earlier horizons without shortening or otherwise altering that exposure.
    dcs_curve = []
    for horizon in range(120, int(inputs.time_at_altitude_min) + 1):
        dose_request = request | {"horizon_minutes": horizon}
        estimate = evaluate(ExposureProfile.model_validate(raw | {"prediction_request": dose_request}))
        if estimate["applicability"]["status"] != "supported":
            raise ValueError(f"Unexpected unsupported DCS horizon at {horizon} min")
        dcs_curve.append(estimate["probability_fraction"])
    total = profile.segments[-1].end
    return dict(id=preset["id"], label=preset["label"], totalMin=total,
                ascentStartMin=inputs.prebreathing_min, arrivalMin=physics["plateaus"][0]["arrival_seconds"]/60,
                endpointMin=total, referenceUrl=rows[0]["source_url"], inputs=result["inputs"],
                fingerprint=result["input_fingerprint"], kinetics=kinetics, segments=segments,
                endpoints=endpoints, dcsFrom120Min=dcs_curve, referenceChecks=checks,
                assumptions=result["assumptions"] + preset.get("additionalAssumptions", []),
                arterialGas=dict(probability=None,
                                 reason="No repository model estimates arterial gas embolization or shunt passage."))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare to tracked export without writing")
    args = parser.parse_args()
    presets = {p["id"]: p for p in protocols()["protocols"]}
    # The repository's air-mixture adapter supplies a pressure and gas trajectory.
    # Its label is never used to identify this hypothetical scenario as training.
    extreme = dict(
        id="extreme_63000", label="63,000 ft · extreme hypobaria",
        defaults=presets["aviation_training"]["defaults"] | dict(
            altitude_ft=63000, ascent_min=59/60, time_at_altitude_min=1/60),
        unsupportedReason="63,000 ft lies outside the pressure and exposure windows of the chamber models.",
        additionalAssumptions=[
            "Synthetic pressure sweep for physics visualization: 30 minutes of surface oxygen, "
            "59 seconds of decreasing absolute pressure on dry air and a one-second terminal sample.",
            "Body-experienced absolute pressure equals ambient; no suit differential or breathing overpressure.",
            "The fixed 360-minute nitrogen state is a mathematical extrapolation. Local fluid pressure, "
            "body temperature, tissue perfusion and human survival are unmeasured.",
        ])
    export = dict(
        schema=1,
        # Hash normalized LF source so Windows checkout EOL choices do not change the export.
        sourceHashes={path: hashlib.sha256((ROOT/path).read_bytes().replace(b"\r\n", b"\n")).hexdigest()
                      for path in MODEL_FILES},
        atmosphere=dict(g0=atmosphere.G0, rAir=atmosphere.R_AIR, t0=atmosphere.T0,
                        lapse=atmosphere.LAPSE, t11=atmosphere.T11, kpaPerPsia=atmosphere.KPA_PER_PSIA,
                        minPressureKpa=float(101.325 * atmosphere.altitude_ft_to_atm(20000/0.3048))),
        freeWater=dict(temperatureC=37, vaporPressureKpa=WATER_37_KPA,
                       thresholdAltitudeFt=float(atmosphere.pressure_atm_to_altitude_ft(WATER_37_KPA/101.325)),
                       source="https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf",
                       locator="NISTIR 5078 (1998), Table 1, printed page 4, row 37 °C"),
        profiles=[profile_export(p) for p in (presets["nasa_2020_appendix_a_rest"],
                                               presets["aviation_training"], extreme,
                                               presets["nasa_2020_table5"],
                                               presets["nasa_2020_simple_oxygen"])],
    )
    data = (json.dumps(export, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()
    if args.check:
        if OUT.read_bytes().replace(b"\r\n", b"\n") != data:
            raise SystemExit("profiles.json differs from the current repository model")
        print("All five frozen profiles match the repository models.")
    else:
        OUT.write_bytes(data)
        print(f"Wrote {OUT.name} ({len(data)} bytes)")


if __name__ == "__main__":
    main()

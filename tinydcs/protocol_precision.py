"""Research-only zero-event precision calculations for a fixed protocol.

Not a safety certification, prediction model, or clinical risk threshold.
"""

from __future__ import annotations

import argparse
import json
import math
from numbers import Integral, Real

MAX_EXPOSURES = 2**53 - 1


def _fraction(value: Real, name: str) -> float:
    if (
        isinstance(value, bool)
        or not isinstance(value, Real)
        or not math.isfinite(value)
        or not 0 < value < 1
    ):
        raise ValueError(f"{name} must be a finite fraction strictly between 0 and 1")
    return float(value)


def _count(value: Integral, name: str, minimum: int = 1) -> int:
    if (
        isinstance(value, bool)
        or not isinstance(value, Integral)
        or not minimum <= value <= MAX_EXPOSURES
    ):
        raise ValueError(f"{name} must be an integer in [{minimum}, {MAX_EXPOSURES}]")
    return int(value)


def zero_event_upper_bound(exposures: int, confidence: float = 0.95) -> float:
    """One-sided exact binomial bound under IID, fixed-n, complete ascertainment."""
    n = _count(exposures, "exposures")
    c = _fraction(confidence, "confidence")
    return -math.expm1(math.log1p(-c) / n)


def minimum_zero_event_exposures(
    target_risk: float, confidence: float = 0.95
) -> int:
    """Smallest n with the zero-event upper bound strictly below target_risk."""
    target = _fraction(target_risk, "target_risk")
    c = _fraction(confidence, "confidence")
    ratio = math.log1p(-c) / math.log1p(-target)
    if not math.isfinite(ratio) or ratio >= MAX_EXPOSURES:
        raise ValueError("required sample exceeds numerical support")
    n = max(1, math.floor(ratio) + 1)
    # Confirm the strict boundary using the same stable bound as the report.
    while n > 1 and zero_event_upper_bound(n - 1, c) < target:
        n -= 1
    while zero_event_upper_bound(n, c) >= target:
        n += 1
        if n > MAX_EXPOSURES:
            raise ValueError("required sample exceeds numerical support")
    return n


def assess_zero_event_cohort(
    exposures: int,
    events: int,
    *,
    target_risk: float,
    confidence: float = 0.95,
    iid_common_risk: bool = False,
    complete_followup: bool = False,
    fixed_sample: bool = False,
) -> dict:
    """Return no inferential bound unless the required assumptions are declared.

    A declaration is not evidence of independence or complete follow-up.
    Use participant/cluster-aware methods for repeated or heterogeneous exposures.
    """
    n = _count(exposures, "exposures")
    k = _count(events, "events", minimum=0)
    if k > n:
        raise ValueError("events cannot exceed exposures")
    target = _fraction(target_risk, "target_risk")
    c = _fraction(confidence, "confidence")
    flags = {
        "iid_common_risk": iid_common_risk,
        "complete_followup": complete_followup,
        "fixed_sample": fixed_sample,
    }
    if any(type(flag) is not bool for flag in flags.values()):
        raise ValueError("design assumptions must be explicit booleans")
    blockers = [name for name, flag in flags.items() if not flag]
    if k:
        blockers.append("nonzero_events_require_a_different_analysis")
    upper = None if blockers else zero_event_upper_bound(n, c)
    return {
        "scope": "research_precision_only",
        "exposures": n,
        "events": k,
        "target_risk": target,
        "confidence": c,
        "minimum_iid_zero_event_exposures": minimum_zero_event_exposures(target, c),
        "assumptions_declared": flags,
        "blockers": blockers,
        "one_sided_upper_bound": upper,
        "precision_target_met_under_declared_assumptions": (
            upper < target if upper is not None else None
        ),
        "operational_safety_certification": False,
    }


def main(argv: list[str] | None = None) -> int:
    """Print a research sample-size calculation or a guarded cohort assessment."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target-risk", type=float, required=True)
    parser.add_argument("--confidence", type=float, default=0.95)
    parser.add_argument("--exposures", type=int)
    parser.add_argument("--events", type=int)
    parser.add_argument("--assume-iid-common-risk", action="store_true")
    parser.add_argument("--complete-followup", action="store_true")
    parser.add_argument("--fixed-sample", action="store_true")
    args = parser.parse_args(argv)
    if (args.exposures is None) != (args.events is None):
        parser.error("--exposures and --events must be supplied together")
    try:
        if args.exposures is None:
            report = {
                "scope": "research_precision_only",
                "minimum_iid_zero_event_exposures": minimum_zero_event_exposures(
                    args.target_risk, args.confidence
                ),
                "target_risk": args.target_risk,
                "confidence": args.confidence,
                "operational_safety_certification": False,
            }
        else:
            report = assess_zero_event_cohort(
                args.exposures,
                args.events,
                target_risk=args.target_risk,
                confidence=args.confidence,
                iid_common_risk=args.assume_iid_common_risk,
                complete_followup=args.complete_followup,
                fixed_sample=args.fixed_sample,
            )
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2, allow_nan=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

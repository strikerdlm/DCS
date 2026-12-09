"""Young-Laplace relations for a convex free sphere (research physics only)."""

import math


def laplace_overpressure(surface_tension: float, radius: float) -> float:
    """Return P_inside - P_liquid = 2*sigma/r in coherent pressure units.

    SI inputs are N/m and m; the 3RUT scaled inputs are atm and dimensionless
    radius. Zero tension is allowed for the tension-free limiting case.
    """
    if not math.isfinite(surface_tension) or surface_tension < 0:
        raise ValueError("surface tension must be finite and nonnegative")
    if not math.isfinite(radius) or radius <= 0:
        raise ValueError("radius must be finite and positive")
    excess = 2.0 * surface_tension / radius
    if not math.isfinite(excess):
        raise OverflowError("Laplace overpressure is outside the numeric range")
    return excess


def critical_spherical_radius_m(
    *, ambient_pa: float, total_gas_tension_pa: float, surface_tension_n_m: float
) -> float | None:
    """Diffusive/mechanical critical radius in a uniform liquid, in metres.

    Total dissolved gas tension includes all gas and vapor partial pressures
    in the assumed equilibrium. A positive tension and a positive excess
    over absolute liquid pressure are required for a finite convex sphere.
    None denotes no finite positive solution, not zero radius or zero risk.
    In a fixed bath this critical radius need not be a stable equilibrium.
    Protected nuclei and elastic media require different boundary conditions.
    """
    if not math.isfinite(ambient_pa) or ambient_pa <= 0:
        raise ValueError("ambient pressure must be finite, absolute and positive")
    if not math.isfinite(total_gas_tension_pa) or total_gas_tension_pa < 0:
        raise ValueError("total gas tension must be finite and nonnegative")
    if not math.isfinite(surface_tension_n_m) or surface_tension_n_m <= 0:
        raise ValueError("critical radius requires finite positive surface tension")
    delta_pa = total_gas_tension_pa - ambient_pa
    if delta_pa <= 0:
        return None
    radius_m = 2.0 * surface_tension_n_m / delta_pa
    if not math.isfinite(radius_m) or radius_m <= 0:
        raise OverflowError("critical radius is outside the numeric range")
    return radius_m

import math

import pytest

from mechanistic.bubble_physics import critical_spherical_radius_m, laplace_overpressure


@pytest.mark.parametrize("gas_pa", [0, 95000, 100000])
def test_undersaturation_and_saturation_have_no_finite_convex_equilibrium(gas_pa):
    assert critical_spherical_radius_m(
        ambient_pa=100000, total_gas_tension_pa=gas_pa, surface_tension_n_m=0.03
    ) is None


def test_supersaturation_critical_radius_and_signed_diffusion_gradient():
    ambient = 100000.0
    gas = 106000.0
    sigma = 0.03
    r = critical_spherical_radius_m(
        ambient_pa=ambient, total_gas_tension_pa=gas, surface_tension_n_m=sigma
    )
    assert r == pytest.approx(10e-6)
    assert laplace_overpressure(sigma, r) == pytest.approx(6000)
    assert gas - (ambient + laplace_overpressure(sigma, r / 2)) < 0
    assert gas - (ambient + laplace_overpressure(sigma, r)) == pytest.approx(0)
    assert gas - (ambient + laplace_overpressure(sigma, r * 2)) > 0


def test_oxygen_window_counterexample():
    # 40 mmHg of undersaturation and 50 mN/m; taking abs(delta) would
    # incorrectly report a positive radius of about 18.75 micrometres.
    ambient = 101325.0
    gas = ambient - 40 * (101325 / 760)
    assert critical_spherical_radius_m(
        ambient_pa=ambient, total_gas_tension_pa=gas, surface_tension_n_m=0.05
    ) is None


def test_tension_free_limit_and_scaled_units():
    assert laplace_overpressure(0, 1e-5) == 0
    # 30 dyne/cm = 0.03 N/m; scale radius by 100 cm^-1 for 3RUT.
    radius_m = 1e-5
    sigma_hat_atm = (100 * 30) / 1.01325e6
    r_hat = 100 * (100 * radius_m)
    assert laplace_overpressure(sigma_hat_atm, r_hat) * 101325 == pytest.approx(6000)
    assert laplace_overpressure(0.03, radius_m) == pytest.approx(6000)


@pytest.mark.parametrize("sigma,radius", [(-1, 1), (1, 0), (1, -1), (math.nan, 1), (1, math.inf)])
def test_invalid_laplace_inputs(sigma, radius):
    with pytest.raises(ValueError):
        laplace_overpressure(sigma, radius)


@pytest.mark.parametrize("ambient,gas,sigma", [
    (0, 1, .03), (-1, 1, .03), (1, -1, .03), (1, 2, 0), (1, 2, -.03),
    (math.inf, 2, .03), (1, math.nan, .03), (1, 2, math.inf),
])
def test_invalid_critical_radius_inputs(ambient, gas, sigma):
    with pytest.raises(ValueError):
        critical_spherical_radius_m(
            ambient_pa=ambient, total_gas_tension_pa=gas, surface_tension_n_m=sigma
        )


def test_near_saturation_and_numeric_overflow():
    r = critical_spherical_radius_m(
        ambient_pa=1, total_gas_tension_pa=math.nextafter(1, math.inf), surface_tension_n_m=.03
    )
    assert r > 1e12
    with pytest.raises(OverflowError):
        laplace_overpressure(1e308, 1e-308)
    with pytest.raises(OverflowError):
        critical_spherical_radius_m(ambient_pa=1, total_gas_tension_pa=2, surface_tension_n_m=1e308)

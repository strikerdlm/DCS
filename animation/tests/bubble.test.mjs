import assert from "node:assert/strict";
import test from "node:test";
import {
  createSeedTrajectory,
  seedBubbleAt,
  seedParameters,
} from "../model/bubble.ts";
import { profiles, stateAt } from "../model/index.ts";

const near = (v, w, tolerance) =>
  assert.ok(
    Math.abs(v - w) <= tolerance,
    `${v} vs ${w}, tolerance ${tolerance}`,
  );
const leg = (durationSec, startPa, endPa, nitrogen, washoutPerSec = 0) => ({
  durationSec,
  startPa,
  endPa,
  washoutPerSec,
  farFieldN2Pa: () => nitrogen,
});
const R = 8.31446261815324,
  p = seedParameters;
test("curvature barrier and analytic release time in a linear pressure ramp", () => {
  const f = createSeedTrajectory([leg(100, 100000, 50000, 80000)]);
  assert.equal(f(50).phase, "sheltered");
  assert.equal(f(50).releaseMin, null);
  const after = f(60);
  const releaseSec =
    (100000 - (80000 - (2 * p.surfaceTensionNPerM) / p.initialRadiusM)) / 500;
  near(after.releaseMin * 60, releaseSec, 1e-8);
  near(f(releaseSec).laplaceKpa, 6, 1e-9);
  assert.ok(after.diffusionUmPerSec > 0 && after.pressureUmPerSec > 0);
});
test("fixed N₂ inventory under changing pressure with and without Laplace pressure", () => {
  for (const sigma of [0, 0.03]) {
    const f = createSeedTrajectory(
      [leg(60, 100000, 12000, 110000)],
      { diffusivityM2s: 0, surfaceTensionNPerM: sigma },
      0.25,
    );
    const final = f(60),
      initial = f(0);
    near(final.gasMol / initial.gasMol, 1, 2e-8);
    if (sigma === 0)
      near(final.radiusUm / initial.radiusUm, Math.cbrt(100000 / 12000), 2e-8);
    assert.equal(final.diffusionUmPerSec, 0);
  }
});
test("quasi-steady infinite bath has the analytic linear radius-squared solution", () => {
  const f = createSeedTrajectory(
    [leg(37, 70000, 70000, 85000)],
    { exchangeVolumeM3: Infinity, surfaceTensionNPerM: 0 },
    1.25,
  );
  const slope =
    2 *
    R *
    p.temperatureK *
    p.diffusivityM2s *
    p.solubilityMolM3Pa *
    (85000 / 70000 - 1);
  near((f(37).radiusUm * 1e-6) ** 2, p.initialRadiusM ** 2 + slope * 37, 2e-24);
});
test("zero perfusion conserves exchange-volume dissolved gas plus bubble moles", () => {
  const f = createSeedTrajectory([leg(600, 65000, 65000, 85000)]);
  const inventory = (b) =>
    p.solubilityMolM3Pa * p.exchangeVolumeM3 * b.localTensionKpa * 1000 +
    b.gasMol;
  near(inventory(f(600)) / inventory(f(0)), 1, 3e-6);
  assert.ok(f(600).localTensionKpa < 85);
});
test("a released pocket can shrink to extinction and cannot spontaneously reappear", () => {
  const f = createSeedTrajectory(
    [
      leg(20, 50000, 50000, 75000),
      leg(110, 50000, 95000, 40000),
      leg(300, 95000, 95000, 140000),
    ],
    {},
    0.1,
  );
  assert.equal(f(20.5).phase, "shrinking");
  assert.ok(f(20.5).diffusionUmPerSec < 0);
  assert.equal(f(129).phase, "dissolved");
  assert.equal(f(429).radiusUm, 0);
  assert.equal(f(429).laplaceKpa, null);
});
test("actual profiles seek reversibly, respect segment boundaries, and converge on an independent fine time grid", () => {
  for (const profile of profiles) {
    const legs = profile.segments.map((s) => ({
      durationSec: (s.endMin - s.startMin) * 60,
      startPa: s.startKpa * 1000,
      endPa: s.endKpa * 1000,
      washoutPerSec: s.ratePerMin / 60,
      farFieldN2Pa: (t) =>
        1000 *
        stateAt(profile, Math.min(s.endMin, s.startMin + t / 60)).tissueN2Kpa,
    }));
    const fine = createSeedTrajectory(legs, {}, 0.2);
    const queries = [
      profile.ascentStartMin,
      profile.arrivalMin - 0.31,
      profile.arrivalMin,
      profile.totalMin,
    ];
    const forward = queries.map((t) => seedBubbleAt(profile, t));
    queries.forEach((t, i) =>
      near(forward[i].radiusUm, fine(t * 60).radiusUm, 0.013),
    );
    assert.deepEqual(
      [...queries].reverse().map((t) => seedBubbleAt(profile, t)),
      [...forward].reverse(),
    );
    assert.ok(forward.at(-1).gasMol >= 0);
    if (profile.id === "nasa_2020_table5")
      assert.equal(forward.at(-1).phase, "dissolved");
  }
});
test("invalid pressure, times, parameters and undefined tissue data fail explicitly", () => {
  assert.throws(
    () => createSeedTrajectory([leg(20, 100000, 0, 70000)]),
    RangeError,
  );
  assert.throws(
    () =>
      createSeedTrajectory([leg(20, 100000, 50000, 70000)], {
        exchangeVolumeM3: 0,
      }),
    RangeError,
  );
  assert.throws(
    () => createSeedTrajectory([leg(2, 100000, 100000, NaN)])(1),
    RangeError,
  );
  assert.throws(() => seedBubbleAt(profiles[0], -1), RangeError);
});

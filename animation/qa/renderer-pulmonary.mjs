/** Quantify visible gas beyond the common inlet, inside the three named septal channels. */
import assert from "node:assert/strict";
import { profiles, stateAt } from "../model/index.ts";
import { pulmonaryAt } from "../model/pulmonary.ts";
import geometry from "../public/meshes/alveolar.json" with { type: "json" };

const profile = profiles.find((p) => p.id === "extreme_63000");
assert.ok(profile);
const minute = 30.816420733619367;
assert.ok(Math.abs(stateAt(profile, minute).altitudeFt - 36342) < 5);
const neighborhoods = ["upper", "middle", "lower"].map(
  (name) => geometry.routeMetrics[name],
);
for (const scenario of ["none", "fast-capillary", "transpulmonary"]) {
  let maximum = 0,
    allThreeSamples = 0,
    first = null,
    last = 0;
  const intervals = [];
  for (let step = 0; step <= 800; step++) {
    const seconds = step / 100;
    const local = pulmonaryAt(profile, minute, seconds, scenario);
    const inside = local.tracers.filter((t) => {
      if (
        t.path !== "capillary" ||
        !["approaching", "retained", "transiting"].includes(t.status)
      )
        return false;
      const lane = neighborhoods[t.channel];
      return (
        t.progress > lane.afferentEndFraction &&
        t.progress < lane.outflowStartFraction
      );
    });
    maximum = Math.max(maximum, inside.length);
    if (new Set(inside.map((t) => t.channel)).size === 3) {
      first ??= seconds;
      last = seconds;
      allThreeSamples++;
    } else if (first !== null) {
      intervals.push([first, last]);
      first = null;
    }
  }
  if (first !== null) intervals.push([first, last]);
  intervals.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  assert.ok(
    maximum >= 6,
    scenario +
      " must show several distinct solved gas centers within septal lanes",
  );
  assert.ok(
    allThreeSamples >= 100,
    scenario +
      " must perfuse all three lanes with gas for an appreciable local interval",
  );
  console.log(
    JSON.stringify({
      scenario,
      stepSec: 0.01,
      maximum,
      allThreeSamples,
      longestIntervalSec: intervals[0],
    }),
  );
}

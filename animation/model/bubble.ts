import { stateAt, type Profile } from "./index.ts";

/** SI parameters for one pre-existing N₂ nucleus and its surrounding exchange volume. */
export interface SeedParameters {
  initialRadiusM: number;
  temperatureK: number;
  surfaceTensionNPerM: number;
  diffusivityM2s: number;
  solubilityMolM3Pa: number;
  exchangeVolumeM3: number;
}
export const seedParameters: Readonly<SeedParameters> = Object.freeze({
  initialRadiusM: 10e-6,
  temperatureK: 310.15,
  surfaceTensionNPerM: 30 * 1e-3,
  diffusivityM2s: (0.9091 * 1.414e-3 * 1e-4) / 60,
  solubilityMolM3Pa: (0.5985 * 4.536e-2) / (0.02241397 * 101325),
  exchangeVolumeM3: 1e-9,
});
const gasConstant = 8.31446261815324;

/** A linear ambient-pressure segment. Tissue N₂ is the gas tension outside the exchange volume. */
export interface BubbleLeg {
  durationSec: number;
  startPa: number;
  endPa: number;
  washoutPerSec: number;
  farFieldN2Pa(localSec: number): number;
}
export interface SeedBubbleState {
  phase: "sheltered" | "growing" | "shrinking" | "balanced" | "dissolved";
  radiusUm: number;
  releaseMin: number | null;
  /** Dissolved N₂ tension in the finite exchange volume minus the free bubble's N₂ pressure. */
  gradientKpa: number | null;
  laplaceKpa: number | null;
  diffusionUmPerSec: number | null;
  pressureUmPerSec: number | null;
  /** Free gas only. A sheltered nucleus has unspecified gas inventory. */
  gasMol: number | null;
  localTensionKpa: number;
}
interface MassState {
  area: number;
  deficit: number;
  releaseSec: number | null;
}
interface Sample {
  sec: number;
  leg: number;
  value: MassState;
}

/**
 * Quasi-steady spherical Fick flux + isothermal ideal gas + Young–Laplace pressure.
 * Integrate radius squared and the local dissolved-N₂ deficit in physical seconds.
 * The two mass inventories exchange equal and opposite molar fluxes.
 */
export function createSeedTrajectory(
  legs: readonly BubbleLeg[],
  options: Partial<SeedParameters> = {},
  stepSec = 1,
): (elapsedSec: number) => SeedBubbleState {
  const p = { ...seedParameters, ...options };
  if (!Number.isFinite(stepSec) || stepSec <= 0 || !legs.length)
    throw new RangeError(
      "Positive integration step and at least one leg are required.",
    );
  if (
    ![p.initialRadiusM, p.temperatureK, p.solubilityMolM3Pa].every(
      (x) => Number.isFinite(x) && x > 0,
    ) ||
    ![p.surfaceTensionNPerM, p.diffusivityM2s].every(
      (x) => Number.isFinite(x) && x >= 0,
    ) ||
    !(p.exchangeVolumeM3 > 0)
  )
    throw new RangeError("Invalid single-nucleus physical parameters.");
  const starts: number[] = [];
  let total = 0;
  for (const [i, leg] of legs.entries()) {
    if (
      ![leg.durationSec, leg.startPa, leg.endPa].every(
        (x) => Number.isFinite(x) && x > 0,
      ) ||
      !Number.isFinite(leg.washoutPerSec) ||
      leg.washoutPerSec < 0 ||
      (i > 0 && Math.abs(legs[i - 1]!.endPa - leg.startPa) > 1e-5)
    )
      throw new RangeError("Pressure legs must be positive and continuous.");
    starts.push(total);
    total += leg.durationSec;
  }
  const seedArea = p.initialRadiusM ** 2,
    tension = p.surfaceTensionNPerM,
    rt = gasConstant * p.temperatureK;
  const permeability = p.diffusivityM2s * p.solubilityMolM3Pa;
  const trialLaplace = (2 * tension) / p.initialRadiusM;
  const ambient = (l: BubbleLeg, t: number) =>
    l.startPa + ((l.endPa - l.startPa) * t) / l.durationSec;
  const tissue = (l: BubbleLeg, t: number) => {
    const n = l.farFieldN2Pa(Math.max(0, Math.min(l.durationSec, t)));
    if (!Number.isFinite(n) || n < 0)
      throw new RangeError(
        "Tissue nitrogen tension must be finite and non-negative.",
      );
    return n;
  };
  function slopes(l: BubbleLeg, t: number, u: number, deficit: number) {
    const r = Math.sqrt(Math.max(0, u)),
      pressure = ambient(l, t),
      far = tissue(l, t);
    const pressureSlope = (l.endPa - l.startPa) / l.durationSec;
    const numerator = (far - deficit - pressure) * r - 2 * tension;
    const denominator = pressure * r + (4 * tension) / 3;
    const diffusionArea =
      denominator > 0
        ? (2 * rt * permeability * numerator) / denominator
        : (2 * rt * permeability * (far - deficit - pressure)) / pressure;
    const pressureArea =
      denominator > 0 ? (-(2 / 3) * r ** 3 * pressureSlope) / denominator : 0;
    const fluxMolSec = 4 * Math.PI * permeability * numerator;
    return {
      area: diffusionArea + pressureArea,
      diffusionArea,
      pressureArea,
      deficit:
        fluxMolSec / (p.solubilityMolM3Pa * p.exchangeVolumeM3) -
        l.washoutPerSec * deficit,
    };
  }
  function advance(
    s: MassState,
    index: number,
    start: number,
    end: number,
  ): MassState {
    const l = legs[index]!,
      base = starts[index]!;
    let releaseSec = s.releaseSec,
      t = start - base;
    if (releaseSec === null) {
      const driving = (at: number) =>
        tissue(l, at) - ambient(l, at) - trialLaplace;
      if (driving(t) < 0) {
        if (driving(end - base) < 0) return s;
        let lo = t,
          hi = end - base;
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2;
          if (driving(mid) >= 0) hi = mid;
          else lo = mid;
        }
        t = hi;
      }
      releaseSec = base + t;
    }
    const h = end - base - t;
    if (s.area === 0)
      return {
        area: 0,
        deficit: s.deficit * Math.exp(-l.washoutPerSec * h),
        releaseSec,
      };
    const k1 = slopes(l, t, s.area, s.deficit);
    const k2 = slopes(
      l,
      t + h / 2,
      s.area + (h / 2) * k1.area,
      s.deficit + (h / 2) * k1.deficit,
    );
    const k3 = slopes(
      l,
      t + h / 2,
      s.area + (h / 2) * k2.area,
      s.deficit + (h / 2) * k2.deficit,
    );
    const k4 = slopes(
      l,
      t + h,
      s.area + h * k3.area,
      s.deficit + h * k3.deficit,
    );
    const area =
      s.area + (h / 6) * (k1.area + 2 * k2.area + 2 * k3.area + k4.area);
    if (area <= 0) {
      // Release only the gas remaining at the start of the terminal step.
      const r = Math.sqrt(s.area),
        n =
          ((4 * Math.PI) / (3 * rt)) *
          (ambient(l, t) * r ** 3 + 2 * tension * s.area);
      return {
        area: 0,
        deficit:
          s.deficit * Math.exp(-l.washoutPerSec * h) -
          n / (p.solubilityMolM3Pa * p.exchangeVolumeM3),
        releaseSec,
      };
    }
    return {
      area,
      deficit:
        s.deficit +
        (h / 6) * (k1.deficit + 2 * k2.deficit + 2 * k3.deficit + k4.deficit),
      releaseSec,
    };
  }
  // The fixed checkpoint grid is independent of seek order and browser frame rate.
  const checkpoints: Sample[] = [
    { sec: 0, leg: 0, value: { area: seedArea, deficit: 0, releaseSec: null } },
  ];
  function extend(until: number) {
    let last = checkpoints[checkpoints.length - 1]!;
    while (last.sec < until) {
      let index = last.leg;
      if (
        last.sec >= starts[index]! + legs[index]!.durationSec &&
        index < legs.length - 1
      )
        index++;
      const end = Math.min(
        last.sec + stepSec,
        starts[index]! + legs[index]!.durationSec,
      );
      last = {
        sec: end,
        leg: index,
        value: advance(last.value, index, last.sec, end),
      };
      checkpoints.push(last);
    }
  }
  return (seconds: number): SeedBubbleState => {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > total + 1e-8)
      throw new RangeError("Bubble time is outside the exposure.");
    const sec = Math.min(seconds, total);
    extend(sec);
    let low = 0,
      high = checkpoints.length;
    while (low + 1 < high) {
      const mid = (low + high) >>> 1;
      if (checkpoints[mid]!.sec <= sec) low = mid;
      else high = mid;
    }
    const cp = checkpoints[low]!;
    let index = cp.leg;
    if (
      index < legs.length - 1 &&
      sec >= starts[index]! + legs[index]!.durationSec
    )
      index++;
    const l = legs[index]!,
      t = sec - starts[index]!;
    const value = advance(cp.value, index, cp.sec, sec);
    const r = Math.sqrt(value.area),
      releaseMin = value.releaseSec === null ? null : value.releaseSec / 60;
    const local = tissue(l, t) - value.deficit;
    if (releaseMin === null || r === 0)
      return {
        phase: releaseMin === null ? "sheltered" : "dissolved",
        radiusUm: r * 1e6,
        releaseMin,
        gradientKpa: null,
        laplaceKpa: null,
        diffusionUmPerSec: null,
        pressureUmPerSec: null,
        gasMol: r === 0 ? 0 : null,
        localTensionKpa: local / 1000,
      };
    const rate = slopes(l, t, value.area, value.deficit),
      pa = ambient(l, t),
      laplace = (2 * tension) / r;
    const dr = (rate.area / (2 * r)) * 1e6;
    return {
      phase:
        Math.abs(dr) < 1e-7 ? "balanced" : dr > 0 ? "growing" : "shrinking",
      radiusUm: r * 1e6,
      releaseMin,
      gradientKpa: (local - pa - laplace) / 1000,
      laplaceKpa: laplace / 1000,
      diffusionUmPerSec: (rate.diffusionArea / (2 * r)) * 1e6,
      pressureUmPerSec: (rate.pressureArea / (2 * r)) * 1e6,
      gasMol: ((4 * Math.PI) / (3 * rt)) * (pa + laplace) * r ** 3,
      localTensionKpa: local / 1000,
    };
  };
}

const cache = new WeakMap<Profile, ReturnType<typeof createSeedTrajectory>>();
export function seedBubbleAt(
  profile: Profile,
  elapsedMin: number,
): SeedBubbleState {
  let evaluate = cache.get(profile);
  if (!evaluate) {
    evaluate = createSeedTrajectory(
      profile.segments.map((s) => ({
        durationSec: (s.endMin - s.startMin) * 60,
        startPa: s.startKpa * 1000,
        endPa: s.endKpa * 1000,
        washoutPerSec: s.ratePerMin / 60,
        farFieldN2Pa: (t: number) =>
          stateAt(
            profile,
            Math.max(s.startMin, Math.min(s.endMin, s.startMin + t / 60)),
          ).tissueN2Kpa * 1000,
      })),
    );
    cache.set(profile, evaluate);
  }
  return evaluate(elapsedMin * 60);
}

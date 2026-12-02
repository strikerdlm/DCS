import { extremeAscentMinute, stateAt, type Profile } from "../model/index";
import { seedBubbleAt } from "../model/bubble";
import { bloodThermalForExposure } from "../model/armstrong";
import { pulmonaryAt, pulmonaryTransitSeconds, type PulmonaryRoute } from "../model/pulmonary";
import { chapters } from "./chapters";
import type { JourneyFrame } from "./scene";

export const chapterSeconds = 24;
export const tourSeconds = chapterSeconds * chapters.length;
export function partAt(time: number) {
  const position = Math.min(tourSeconds, Math.max(0, time)) / chapterSeconds;
  const index = Math.min(chapters.length - 1, Math.floor(position));
  return {index, progress: position - index};
}

export { extremeAscentMinute };

const timelines = new WeakMap<Profile, number[]>();
function marks(profile: Profile) {
  let times = timelines.get(profile);
  if (!times) {
    const a = profile.ascentStartMin, b = profile.arrivalMin;
    const plateau = profile.totalMin - b;
    times = profile.id === "extreme_63000"
      ? [0, a, ...[13000, 22000, 27000, 34500, 44000, 53000, 61000].map(h => extremeAscentMinute(profile, h)), profile.totalMin]
      : [0, a, a + 0.78 * (b-a), b, ...[0.2, 0.4, 0.6, 0.8, 1].map(f => b + f * plateau), profile.totalMin];
    timelines.set(profile, times);
  }
  return times;
}
export function linkedMinute(profile: Profile, time: number) {
  const {index,progress} = partAt(time);
  const t = marks(profile);
  // Give the final pressure crossing its own camera time. The terminal second
  // of the numerical trace remains one exposure second at every playback speed.
  if (profile.id === "extreme_63000" && index === chapters.length-1) {
    if (progress <= 0.5) return t[index] + 2 * progress * (profile.arrivalMin-t[index]);
    return profile.arrivalMin + (2*progress-1) * (profile.totalMin-profile.arrivalMin);
  }
  return t[index] + progress * (t[index+1]-t[index]);
}

// A complete perfusion pass uses the pressure and mixture at one exposure instant.
// A manually pinned exposure overrides the guided inlet at the start of the zoom.
export const lungChapter = 5;
export const lungZoomStart = 0.23;
export function guidedLungMinute(profile: Profile) {
  return linkedMinute(profile, (lungChapter + lungZoomStart) * chapterSeconds);
}
export function teachingFrame(profile: Profile, time: number, elapsedMin = linkedMinute(profile,time),
  route: PulmonaryRoute = "none", lungMinute = guidedLungMinute(profile)): JourneyFrame {
  const {index, progress} = partAt(time);
  const state = stateAt(profile,elapsedMin);
  // These profiles have one monotone pressure-loss leg followed by a plateau.
  // Permit hypothetical venous gas after a positive driving pressure has
  // occurred. This flag never estimates nucleation, persistence or clearance.
  const arrivalExcess = elapsedMin >= profile.arrivalMin
    ? stateAt(profile,profile.arrivalMin).excessKpa : 0;
  return {
    stage:index, progress, time, boyleRatio:state.boyleVolumeRatio,
    dissolvedFraction:state.henryFraction, tissueRatio:state.tissueRatio,
    ambientKpa:state.pressureKpa, ebullismPossible:state.ebullismPossible,
    bloodThermal: index === chapters.length-1 ? bloodThermalForExposure(profile,state) : undefined,
    bubble: seedBubbleAt(profile, elapsedMin),
    pulmonary: index === lungChapter ? pulmonaryAt(profile, lungMinute,
      pulmonaryTransitSeconds * Math.max(0, Math.min(1, (progress-lungZoomStart)/0.68)), route) : undefined,
    vgeIllustrationPossible: Math.max(state.excessKpa,arrivalExcess)>0,
  };
}

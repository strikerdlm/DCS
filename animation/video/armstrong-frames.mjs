import {pathToFileURL} from 'node:url'
import {extremeAscentMinute, profiles, stateAt} from '../model/index.ts'
import {bloodThermalForExposure} from '../model/armstrong.ts'

// The comparison uses the same frozen 59 s ascent and 1 s plateau as the atlas.
// At native frame 0 the chamber is at 61,000 ft; frame 144 is plateau arrival.
export const fps = 24
export const frameCount = 288
export const profile = profiles.find(p => p.id === 'extreme_63000')
export const chapterStartMin = extremeAscentMinute(profile,61000)
export function sample(minute) {
  const state = stateAt(profile, minute)
  return {minute, altitudeFt:state.altitudeFt, pressureKpa:state.pressureKpa,
    ...bloodThermalForExposure(profile,state)}
}
export const frames = Array.from({length:frameCount}, (_,frame) => {
  const mid = frameCount / 2
  const minute = frame < mid
    ? chapterStartMin + (profile.arrivalMin - chapterStartMin) * frame / mid
    : profile.arrivalMin + (profile.totalMin - profile.arrivalMin) * (frame - mid) / (mid - 1)
  return {frame, ...sample(minute)}
})
// The film adds a six-second lead-in to show both specimens throughout ascent.
export const overview = Array.from({length:fps*6}, (_,frame) =>
  sample(profile.ascentStartMin + (chapterStartMin-profile.ascentStartMin)*frame/(fps*6)))
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify({fps,frames,overview}))

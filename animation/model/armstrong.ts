import { freeWaterAt, profiles, type ModelState, type Profile } from './index.ts'

/** Isothermal flat-interface comparison. Both values are teaching assumptions. */
export const bloodWaterActivity = 0.995
export const vesselGaugeKpa = 1.000

export function bloodAtPressure(ambientKpa: number) {
  const { waterVaporKpa } = freeWaterAt(ambientKpa)
  const bloodVaporKpa = bloodWaterActivity * waterVaporKpa
  const sampleKpa = ambientKpa
  const vesselKpa = ambientKpa + vesselGaugeKpa
  const sampleMarginKpa = bloodVaporKpa - sampleKpa
  const vesselMarginKpa = bloodVaporKpa - vesselKpa
  return {
    sampleKpa, vesselKpa, bloodVaporKpa, sampleMarginKpa, vesselMarginKpa,
    samplePossible: sampleMarginKpa >= 0,
    vesselPossible: vesselMarginKpa >= 0,
  }
}

// Local quadratic through the NISTIR 5078 table 1 rows at 36, 37 and
// 38 °C (5.9479, 6.2823, 6.6328 kPa). Restrict use to the tabulated interval.
export function waterSaturationKpa(temperatureC: number) {
  if (!Number.isFinite(temperatureC) || temperatureC < 36 || temperatureC > 38)
    throw new RangeError('Surface temperature must be in the 36–38 °C interpolation interval.')
  const deltaC = temperatureC - 37
  return 6.2823 + deltaC * (0.34245 + 0.00805 * deltaC)
}

const extreme = profiles.find(profile => profile.id === 'extreme_63000')!
const peakDisplayMarginKpa = bloodAtPressure(extreme.segments.at(-1)!.endKpa).sampleMarginKpa

/** Prescribed sensitivity experiment. Negative seconds mean ascent, zero is arrival.
 * The deformation fraction drives the authored Blender shape and has no kinetic units. */
export function bloodThermalAt(ambientKpa: number, secondsSinceArrival: number) {
  if (!Number.isFinite(secondsSinceArrival)) throw new RangeError('A finite exposure clock is required.')
  const {sampleKpa, vesselKpa, vesselMarginKpa} = bloodAtPressure(ambientKpa)
  const coolingFraction = Math.min(1, Math.max(0, secondsSinceArrival))
  function surface(temperatureC: number) {
    const referenceKpa = bloodWaterActivity * waterSaturationKpa(temperatureC)
    const marginKpa = referenceKpa - sampleKpa
    return {
      temperatureC, referenceKpa, marginKpa, possible: marginKpa >= 0,
      relief: Math.min(1, Math.max(0, marginKpa / peakDisplayMarginKpa)),
    }
  }
  return {warm: surface(37), cool: surface(37 - 0.25 * coolingFraction),
    secondsSinceArrival, sampleKpa, vesselKpa, vesselMarginKpa}
}

export function bloodThermalForExposure(profile: Profile, state: Pick<ModelState,'elapsedMin'|'pressureKpa'>) {
  const seconds = profile.id === 'extreme_63000' ? (state.elapsedMin - profile.arrivalMin) * 60 : 0
  return bloodThermalAt(state.pressureKpa, seconds)
}

/** Fixed terminal teaching comparison, separate from the playback state. */
export function terminalBloodPressureSensitivity() {
  const nominalKpa = extreme.segments.at(-1)!.endKpa
  const nominal = bloodThermalAt(nominalKpa, 1)
  return {
    nominalKpa,
    lowerKpa: nominal.cool.referenceKpa,
    upperKpa: nominal.warm.referenceKpa,
    rows: [-50, 0, 50].map(shiftPa => {
      const {warm, cool} = bloodThermalAt(nominalKpa + shiftPa / 1000, 1)
      return {shiftPa, warmPa: warm.marginKpa * 1000, coolPa: cool.marginKpa * 1000}
    }),
  }
}

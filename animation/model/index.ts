import reference from './profiles.json' with { type: 'json' }

export interface Endpoint {
  id: string
  label: string
  probability: number | null
  modelId: string
  version: string
  digest: string
  reason: string
  reasons: string[]
  window: string
  detail: string
  uncertainty: string
  population: string
}

type ExportedProfile = (typeof reference.profiles)[number]
export type Profile = Omit<ExportedProfile, 'endpoints'> & { endpoints: Endpoint[] }
export const profiles: readonly Profile[] = reference.profiles

function requireTime(profile: Profile, minute: number) {
  if (!Number.isFinite(minute) || minute < 0 || minute > profile.totalMin) {
    throw new RangeError('Exposure time must lie within the selected profile.')
  }
}

// Geopotential pressure altitude, matching mechanistic.atmosphere (0–20 km).
// The repository's rounded 14.7 psia reference surface is displayed as 0 ft.
export function altitudeFeet(kpa: number) {
  const { g0, rAir, lapse, t0, t11, minPressureKpa, kpaPerPsia } = reference.atmosphere
  // Independent evaluations of the 20 km pressure differ by a few floating-point ulps.
  const roundingKpa = 1e-12
  if (!Number.isFinite(kpa) || kpa < minPressureKpa - roundingKpa || kpa > 14.7 * kpaPerPsia + roundingKpa) {
    throw new RangeError('Pressure is outside the 0–20 km atmosphere reference.')
  }
  const relativePressure = Math.min(1, Math.max(minPressureKpa, kpa) / 101.325)
  const tropopausePressure = (t11 / t0) ** (g0 / (rAir * lapse))
  const heightM = relativePressure >= tropopausePressure
    ? t0 / lapse * (1 - relativePressure ** (rAir * lapse / g0))
    : 11000 - (rAir * t11 / g0) * Math.log(relativePressure / tropopausePressure)
  return heightM / 0.3048
}

/** Flat exposed surface of pure liquid water held at 37 °C, in pressure equilibrium. */
export function freeWaterAt(pressureKpa: number) {
  if (!Number.isFinite(pressureKpa) || pressureKpa <= 0) throw new RangeError('Absolute pressure must be positive.')
  const { vaporPressureKpa: waterVaporKpa, thresholdAltitudeFt: waterThresholdAltitudeFt } = reference.freeWater
  const waterVaporExcessKpa = waterVaporKpa - pressureKpa
  return { waterVaporKpa, waterVaporExcessKpa, waterThresholdAltitudeFt, ebullismPossible: waterVaporExcessKpa >= 0 }
}

/** Evaluate the exact, continuous tissue and chamber state at the exposure clock. */
export function stateAt(profile: Profile, elapsedMin: number) {
  requireTime(profile, elapsedMin)
  const last = profile.segments.length - 1
  const leg = profile.segments.find((s, i) => elapsedMin < s.endMin || i === last)!
  const minutes = elapsedMin - leg.startMin
  const duration = leg.endMin - leg.startMin
  const pressureChange = (leg.endKpa - leg.startKpa) * minutes / duration
  const pressureKpa = leg.startKpa + pressureChange
  const inspiredN2Kpa = pressureKpa * leg.nitrogenFraction
  const x = leg.ratePerMin * minutes
  const wash = -Math.expm1(-x)
  // Exact one-compartment solution to a linearly varying target. Series form
  // avoids cancellation near t=0, including when moving the scrubber backwards.
  const lag = x < 1e-4 ? x * (0.5 - x / 6 + x * x / 24) : 1 - wash / x
  const targetStart = leg.startKpa * leg.nitrogenFraction
  const tissueN2Kpa = leg.startTissueKpa * Math.exp(-x) + targetStart * wash
    + pressureChange * leg.nitrogenFraction * lag
  const initial = profile.segments[0]
  const boyleVolumeRatio = initial.startKpa / pressureKpa
  return {
    elapsedMin, phase: leg.phase, pressureKpa, pressurePsia: pressureKpa / reference.atmosphere.kpaPerPsia,
    altitudeFt: altitudeFeet(pressureKpa), inspiredN2Kpa, tissueN2Kpa,
    plateauMin: Math.max(0, elapsedMin - profile.arrivalMin),
    tissueRatio: tissueN2Kpa / pressureKpa, excessKpa: tissueN2Kpa - pressureKpa,
    henryFraction: tissueN2Kpa / initial.startTissueKpa,
    henryEquilibriumFraction: inspiredN2Kpa / initial.startTissueKpa,
    boyleVolumeRatio, boyleRadiusRatio: Math.cbrt(boyleVolumeRatio),
    halfTimeMin: Math.LN2 / leg.ratePerMin,
    ...freeWaterAt(pressureKpa),
  }
}

export function extremeAscentMinute(profile: Profile, altitudeFt: number) {
  if (altitudeFt <= 0) return profile.ascentStartMin;
  if (altitudeFt >= 63000) return profile.arrivalMin;
  let low = profile.ascentStartMin;
  let high = profile.arrivalMin;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    if (stateAt(profile, mid).altitudeFt < altitudeFt) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export type ModelState = ReturnType<typeof stateAt>

/** Cumulative outcomes at completed reference minutes. Preserve nulls and their reasons. */
export function endpointsAt(profile: Profile, elapsedMin: number): Endpoint[] {
  requireTime(profile, elapsedMin)
  if (elapsedMin === profile.endpointMin) return profile.endpoints
  const minuteAtPlateau = Math.floor(elapsedMin - profile.arrivalMin)
  return profile.endpoints.map((endpoint) => {
    if (endpoint.probability === null) return endpoint
    if (endpoint.id === 'symptomatic_dcs' && minuteAtPlateau >= 120) {
      return {
        ...endpoint,
        probability: profile.dcsFrom120Min[minuteAtPlateau - 120],
        window: `From plateau arrival through ${minuteAtPlateau} completed minutes`,
      }
    }
    return {
      ...endpoint,
      probability: null,
      window: 'Current exposure time',
      reasons: ['NO_EXPORTED_HORIZON'],
      reason: endpoint.id === 'symptomatic_dcs' ? 'Available from 120 plateau minutes.'
        : 'Doppler reference available at 240 plateau minutes.',
    }
  })
}

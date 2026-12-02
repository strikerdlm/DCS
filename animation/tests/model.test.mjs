import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import { altitudeFeet, endpointsAt, freeWaterAt, profiles, stateAt } from '../model/index.ts'
import { dopplerObservationAt, dopplerSeries, dopplerStudy } from '../model/doppler.ts'
import { groupContextFor } from '../model/groups.ts'

const [nasa, training, extreme] = profiles
function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected} (±${tolerance})`)
}

test('90 repository pressure, tissue and ISA reference checks match on replay', () => {
  assert.equal(profiles.reduce((n,p)=>n+p.referenceChecks.length,0),90)
  for (const profile of profiles) {
    assert.equal(profile.referenceChecks.length, 18)
    for (const check of [...profile.referenceChecks].reverse()) {
      const state = stateAt(profile, check.minute)
      near(state.pressureKpa, check.pressureKpa, 1e-11)
      near(state.tissueN2Kpa, check.tissueN2Kpa, 1e-10)
      near(state.altitudeFt, check.altitudeFt, 1e-7)
      near(state.boyleVolumeRatio * state.pressureKpa, stateAt(profile, 0).pressureKpa, 1e-11)
      near(state.boyleRadiusRatio ** 3, state.boyleVolumeRatio, 1e-11)
      near(state.henryFraction, state.tissueN2Kpa / stateAt(profile, 0).tissueN2Kpa, 1e-12)
    }
  }
})

test('two ISA layers round-trip at the surface, tropopause, 63,000 ft and 20 km', () => {
  // Independent hydrostatic forward calculation from US Standard Atmosphere constants.
  const g = 9.80665, gasR = 287.05287, tSea = 288.15, lapse = 0.0065
  const t11 = tSea - 11000 * lapse
  const p11 = 101.325 * (t11 / tSea) ** (g / (gasR * lapse))
  for (const metres of [0, 7620, 10999.999, 11000, 11000.001, 18000, 63000 * 0.3048, 20000]) {
    const p = metres < 11000 ? 101.325 * (1 - lapse * metres / tSea) ** (g / (gasR * lapse))
      : p11 * Math.exp(-g * (metres - 11000) / (gasR * t11))
    near(altitudeFeet(p) * 0.3048, metres, 1e-7)
  }
  for (const p of [NaN, 0, -1, 1, Infinity, 110]) assert.throws(() => altitudeFeet(p), RangeError)
})

test('fixed-temperature exposed-water boundary uses body pressure and does not assign clinical events', () => {
  const threshold = 6.2823 // NISTIR 5078, Table 1, printed p. 4, 37 °C, in kPa
  assert.equal(freeWaterAt(threshold + 1e-6).ebullismPossible, false)
  assert.equal(freeWaterAt(threshold).ebullismPossible, true)
  assert.equal(freeWaterAt(threshold - 1e-6).ebullismPossible, true)
  near(freeWaterAt(threshold).waterThresholdAltitudeFt, altitudeFeet(threshold), 1e-7)
  for (const profile of [nasa, training]) {
    assert.ok(profile.referenceChecks.every(c => !stateAt(profile, c.minute).ebullismPossible))
  }
  assert.equal(extreme.id, 'extreme_63000')
  const arrival = stateAt(extreme, extreme.arrivalMin)
  near(arrival.altitudeFt, 63000, 1e-6)
  near(arrival.pressureKpa, 6.20864238, 1e-8)
  near(arrival.waterVaporExcessKpa, 0.07365762, 1e-8)
  assert.ok(arrival.ebullismPossible)
  assert.ok(arrival.waterThresholdAltitudeFt > 62700 && arrival.waterThresholdAltitudeFt < 62800)
  for (const t of [0, extreme.ascentStartMin, extreme.arrivalMin, extreme.totalMin]) {
    const rows = endpointsAt(extreme, t)
    assert.equal(rows.length, 3)
    assert.ok(rows.every(e => e.probability === null && e.reasons.includes('SOURCE_HORIZON_MISMATCH')))
    assert.ok(rows[0].reasons.includes('PRESSURE_BRANCH_MISMATCH'))
    assert.ok(rows.slice(1).every(e => e.reasons.includes('VGE_PRESSURE_PROTOCOL_OUTSIDE_SUPPORT')))
  }
  assert.equal(extreme.arterialGas.probability, null)
  assert.match(extreme.arterialGas.reason, /shunt passage/)
  for (const p of [NaN, Infinity, 0, -6]) assert.throws(() => freeWaterAt(p), RangeError)
})

test('independent RK4 integration on each gas/pressure leg matches the analytic solution', () => {
  for (const profile of profiles) {
    let tissue = profile.segments[0].startTissueKpa
    for (const leg of profile.segments) {
      const duration = leg.endMin - leg.startMin
      const count = Math.ceil(duration / 0.125)
      const dt = duration / count
      const rate = (t, value) => {
        const pressure = leg.startKpa + (leg.endKpa - leg.startKpa) * t / duration
        return leg.ratePerMin * (leg.nitrogenFraction * pressure - value)
      }
      for (let i = 0; i < count; i++) {
        const t = i * dt
        const k1 = rate(t, tissue)
        const k2 = rate(t + dt / 2, tissue + dt * k1 / 2)
        const k3 = rate(t + dt / 2, tissue + dt * k2 / 2)
        const k4 = rate(t + dt, tissue + dt * k3)
        tissue += dt * (k1 + 2*k2 + 2*k3 + k4) / 6
        near(stateAt(profile, leg.startMin + (i + 1) * dt).tissueN2Kpa, tissue, 1e-9)
      }
    }
  }
})

test('NASA Appendix A, source gas switch, and absolute pressure conventions', () => {
  const start = stateAt(nasa, 0)
  const arrival = stateAt(nasa, nasa.arrivalMin)
  assert.equal(start.phase, 'prebreathe')
  assert.equal(start.altitudeFt, 0)
  assert.equal(start.henryEquilibriumFraction, 0)
  assert.equal(start.henryFraction, 1)
  assert.ok(start.excessKpa < 0 && arrival.excessKpa > 0)
  assert.equal(arrival.phase, 'plateau')
  near(arrival.tissueRatio, 1.675, 0.001)
  near(arrival.boyleVolumeRatio, 14.7 / 6, 1e-14)
  const justBefore = stateAt(training, training.ascentStartMin - 1e-7)
  const switchGas = stateAt(training, training.ascentStartMin)
  assert.equal(justBefore.inspiredN2Kpa, 0)
  assert.ok(switchGas.inspiredN2Kpa > 0)
  near(justBefore.tissueN2Kpa, switchGas.tissueN2Kpa, 1e-7)
  near(stateAt(training, training.arrivalMin).altitudeFt, 25_000, 1e-6)
})

test('horizon-specific estimates are preserved; aviation training stays unscored', () => {
  const before = endpointsAt(nasa, nasa.arrivalMin + 119.99)
  assert.ok(before.every(e => e.probability === null && e.reason))
  const twoHours = endpointsAt(nasa, nasa.arrivalMin + 120)
  assert.ok(twoHours[0].probability > 0 && twoHours[0].probability < 0.19133)
  assert.equal(twoHours[1].probability, null)
  assert.equal(twoHours[2].probability, null)
  assert.deepEqual(twoHours, endpointsAt(nasa, nasa.arrivalMin + 120.5))
  const full = endpointsAt(nasa, nasa.totalMin)
  near(full[0].probability, 0.19132994, 1e-8)
  near(full[1].probability, 0.588, 0.001)
  near(full[2].probability, 0.335, 0.001)
  for (const t of [0, training.arrivalMin, training.totalMin]) {
    assert.ok(endpointsAt(training, t).every(e => e.probability === null && e.reasons.length > 0))
  }
})

test('non-finite and out-of-timeline inputs fail before calculating', () => {
  for (const value of [NaN, Infinity, -1, nasa.totalMin + 1]) {
    assert.throws(() => stateAt(nasa, value), RangeError)
    assert.throws(() => endpointsAt(nasa, value), RangeError)
  }
})

test('Table III complete crossover arms preserve first detections, reported grades and distinct observation times', () => {
  const cumulative = [[1,1,4,5,5,5,6,6],[2,3,5,5,7,8,8,8],[3,7,8,9,9,10,10,10]]
  const csv=readFileSync(new URL('../evidence/doppler-v1.128/dervay_doppler_visits.csv',import.meta.url),'utf8')
  const visits=csv.trim().split(/\r?\n/).slice(1).map(line=>line.split(',').slice(0,9)).filter(row=>row[5]==='1')
  assert.equal(visits.length,60)
  assert.equal(new Set(visits.map(row=>row[1])).size,20)
  assert.match(dopplerStudy.acquisition,/flexions/)
  for(const [index,arm] of dopplerSeries.entries()) {
    assert.equal(arm.denominator,20)
    const matches=visits.filter(row=>Number(row[3])===arm.restMin)
    assert.equal(matches.length,20)
    assert.deepEqual(arm.points.map(p=>p.cumulative),cumulative[index])
    assert.deepEqual(arm.peakGradeCounts,[0,1,2,3,4].map(g=>matches.filter(row=>Number(row[8])===g).length))
    assert.equal(dopplerObservationAt(arm,14.999),null)
    for(const [i,p] of arm.points.entries()) {
      assert.equal(p.minute,15*(i+1))
      assert.equal(p.denominator,20)
      const first=matches.filter(row=>row[6]===String(p.minute))
      assert.equal(p.firstDetections,first.length)
      assert.deepEqual(p.firstGradeCounts,[1,2,3,4].map(g=>first.filter(row=>Number(row[7])===g).length))
      assert.equal(dopplerObservationAt(arm,p.minute),p)
      if(p.minute<120) assert.equal(dopplerObservationAt(arm,p.minute+14.999),p)
    }
    for(const n of [-1,120.001,NaN,Infinity]) assert.throws(()=>dopplerObservationAt(arm,n),RangeError)
  }
})

test('five scopes preserve unsupported endpoints, additional published reference estimates and observed cohort attribution', () => {
  const table=profiles.find(p=>p.id==='nasa_2020_table5'),oxygen=profiles.find(p=>p.id==='nasa_2020_simple_oxygen')
  const result=(p,min)=>endpointsAt(p,p.arrivalMin+min).map(e=>e.probability)
  near(result(table,240)[0],0.03101097509945641,1e-12)
  assert.deepEqual(result(table,240).slice(1),[null,null])
  assert.ok(endpointsAt(table,table.totalMin)[1].reasons.includes('VGE_PRESSURE_PROTOCOL_OUTSIDE_SUPPORT'))
  for(const [i,value] of [0.2272426665709422,0.6118294081120256,0.3597882922412313].entries())near(result(oxygen,240)[i],value,1e-12)
  assert.equal(endpointsAt(oxygen,oxygen.totalMin)[0].modelId,'nasa_2020_eq4')
  for(const profile of [table,oxygen]){
    assert.deepEqual(result(profile,119),[null,null,null])
    assert.ok(result(profile,120)[0]>0)
    assert.ok(result(profile,120)[0]<result(profile,240)[0])
    assert.deepEqual(result(profile,239).slice(1),[null,null])
    assert.equal(groupContextFor(profile.id).forecast,'published-reference')
  }
  const ref=groupContextFor(training.id).observations[0]
  assert.deepEqual([ref.numerator,ref.denominator,ref.unit],[1,148,'student-exposures'])
  const jsc=readFileSync(new URL('../../data/chamber/v1.4/observations.csv',import.meta.url),'utf8')
  const cells=jsc.split(/\r?\n/).find(row=>row.startsWith('conkin18,student-type-iii,')).split(',')
  assert.deepEqual([ref.numerator,ref.denominator],[Number(cells[6]),Number(cells[7])])
  assert.match(ref.window,/after training/)
  assert.match(ref.protocol,/8,000/)
  for(const p of [training,extreme]){
    assert.equal(groupContextFor(p.id).forecast,'outside-domain')
    assert.deepEqual(endpointsAt(p,p.totalMin).map(e=>e.probability),[null,null,null])
  }
  assert.deepEqual(groupContextFor(extreme.id).observations,[])
  assert.throws(()=>groupContextFor('unrecognized'),RangeError)
})

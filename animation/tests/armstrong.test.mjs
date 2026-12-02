import assert from 'node:assert/strict'
import test from 'node:test'
import { bloodAtPressure, bloodThermalAt, bloodThermalForExposure, waterSaturationKpa } from '../model/armstrong.ts'
import { altitudeFeet, freeWaterAt, profiles, stateAt } from '../model/index.ts'
import { frames, overview, profile as nativeProfile } from '../video/armstrong-frames.mjs'

test('whole blood and pure water cross their flat-interface references at different pressures', () => {
  const saturation = 6.2823 * .995
  assert.equal(bloodAtPressure(saturation).sampleMarginKpa, 0)
  assert.equal(bloodAtPressure(saturation).samplePossible, true)
  const between = (saturation + 6.2823) / 2
  assert.equal(freeWaterAt(between).ebullismPossible, true)
  assert.equal(bloodAtPressure(between).samplePossible, false)
  assert.ok(altitudeFeet(saturation) > altitudeFeet(6.2823))
})

test('local saturation interpolation reproduces the NIST table and the cooling crossover', () => {
  for (const [t,p] of [[36,5.9479],[37,6.2823],[38,6.6328]])
    assert.ok(Math.abs(waterSaturationKpa(t)-p)<1e-12)
  for (const t of [35.999,38.001,NaN,Infinity]) assert.throws(()=>waterSaturationKpa(t),RangeError)
  const profile = profiles.find(p=>p.id==='extreme_63000')
  const pressure = stateAt(profile,profile.totalMin).pressureKpa
  const at = s=>bloodThermalAt(pressure,s)
  assert.deepEqual(at(0).warm,at(0).cool)
  assert.equal(at(0).warm.relief,1)
  assert.equal(at(.49).cool.possible,true)
  assert.equal(at(.51).cool.possible,false)
  assert.equal(at(.51).cool.relief,0)
  assert.deepEqual(at(1).warm,at(0).warm)
  assert.equal(at(1).cool.temperatureC,36.75)
  assert.ok(Math.abs(at(1).cool.marginKpa-(-.042438))<1e-6)
  assert.deepEqual(at(2).cool,at(1).cool)
  assert.deepEqual(at(-10).cool,at(0).cool)
  for (const invalid of [NaN,Infinity]) assert.throws(()=>at(invalid),RangeError)
  assert.equal(bloodThermalAt(waterSaturationKpa(37)*.995,0).warm.relief,0)
})

test('prescribed cooling follows the extreme exposure clock independently of presentation order', () => {
  for(const p of profiles) {
    const read = m=>bloodThermalForExposure(p,stateAt(p,m))
    const end=read(p.totalMin),middle=read((p.totalMin+p.arrivalMin)/2)
    assert.deepEqual(read(p.arrivalMin).warm,read(p.arrivalMin).cool)
    if(p.id==='extreme_63000'){
      assert.ok(Math.abs(middle.cool.temperatureC-36.875)<1e-10)
      assert.equal(end.sampleKpa,middle.sampleKpa)
      assert.equal(end.warm.relief,1)
      assert.equal(end.cool.relief,0)
    }else assert.deepEqual(end.warm,end.cool)
    assert.deepEqual(read(p.totalMin),end)
  }
})

test('native camera timeline covers the prescribed 59 s pressure ramp and the full one-second hold', () => {
  const ramp = nativeProfile.segments.find(leg => leg.phase==='ascent')
  assert.ok(ramp)
  const all = [...overview,...frames]
  assert.equal(all.length,432)
  assert.equal(all[0].altitudeFt,0)
  assert.ok(Math.abs(frames[0].altitudeFt-61000)<1e-6)
  assert.equal(frames[144].secondsSinceArrival,0)
  assert.equal(frames.at(-1).altitudeFt,63000)
  assert.ok(Math.abs(frames.at(-1).secondsSinceArrival-1)<1e-10)
  for (const [index,row] of all.entries()) {
    const elapsed=(row.minute-ramp.startMin)*60
    const expected=ramp.startKpa+Math.min(1,elapsed/59)*(ramp.endKpa-ramp.startKpa)
    assert.ok(Math.abs(expected-row.pressureKpa)<1e-9)
    if(index>0)assert.ok(row.minute>all[index-1].minute)
    if(elapsed<=59)assert.deepEqual(row.warm,row.cool)
  }
})

test('same ambient pressure gives different equilibrium margins in the open and perfused specimens', () => {
  for (const profile of profiles) {
    const end = stateAt(profile,profile.totalMin)
    const b = bloodAtPressure(end.pressureKpa)
    assert.equal(b.vesselPossible,false)
    assert.equal(b.samplePossible,profile.id==='extreme_63000')
    assert.ok(Math.abs(b.sampleMarginKpa-b.vesselMarginKpa-1)<1e-12)
    if (profile.id==='extreme_63000') {
      assert.ok(b.sampleMarginKpa>0.040 && b.sampleMarginKpa<0.043)
      assert.ok(b.vesselKpa>7.20)
    }
  }
  for(const invalid of [0,-1,NaN,Infinity]) assert.throws(()=>bloodAtPressure(invalid),RangeError)
})

test('terminal pressure sensitivity uses shared perturbations and exact equilibrium endpoints', async () => {
  const { terminalBloodPressureSensitivity } = await import('../model/armstrong.ts')
  const result = terminalBloodPressureSensitivity()
  const near = (a, b) => assert.ok(Math.abs(a - b) < .01, `${a} vs ${b}`)
  near((result.upperKpa - result.lowerKpa) * 1000, 84.6838)
  assert.deepEqual(result.rows.map(row => row.shiftPa), [-50, 0, 50])
  assert.deepEqual(result.rows.map(row => [Math.sign(row.warmPa), Math.sign(row.coolPa)]), [[1,1], [1,-1], [-1,-1]])
  const nominal = bloodThermalAt(result.nominalKpa, 1)
  assert.equal(result.rows[1].warmPa, nominal.warm.marginKpa * 1000)
  assert.equal(result.rows[1].coolPa, nominal.cool.marginKpa * 1000)
  assert.equal(bloodThermalAt(result.lowerKpa, 1).cool.marginKpa, 0)
  assert.equal(bloodThermalAt(result.upperKpa, 1).warm.marginKpa, 0)
})

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {profiles,stateAt} from '../model/index.ts'
import {pulmonaryAt,pulmonaryGasPmol,pulmonaryLumenRadiusUm,pulmonaryParameters as p,pulmonaryPass} from '../model/pulmonary.ts'

const profile=profiles.find(x=>x.id==='extreme_63000')
const snapshot=30.816420733619367
const training=profiles.find(x=>x.id==='aviation_training')
const moment=pulmonaryAt(profile,snapshot,0)
const supplied={ambientKpa:moment.ambientKpa,inletN2Kpa:moment.inletN2Kpa,dryNitrogenFraction:.79,allowTracers:true}
const near=(a,b,err)=>assert.ok(Math.abs(a-b)<=err,`${a} vs ${b} (±${err})`)
const active=t=>['approaching','transiting','retained'].includes(t.status)
const count=(q,f)=>q.tracers.filter(t=>t.status===f).length

test('capillary lumen uses the actual arc positions, extrema and units of the three mesh routes',()=>{
  const ref=JSON.parse(readFileSync(new URL('../public/meshes/alveolar.json',import.meta.url),'utf8'))
  for(const [c,key] of ['upper','middle','lower'].entries()){
    const xyz=ref.routes[key],length=[0]
    for(let i=1;i<xyz.length;i++)length.push(length.at(-1)+Math.hypot(...xyz[i].map((v,j)=>v-xyz[i-1][j])))
    for(let i=0;i<xyz.length;i++)near(pulmonaryLumenRadiusUm(c,length[i]/length.at(-1)),ref.radiusUm[key][i],.015)
    const meta=ref.routeMetrics[key]
    near(pulmonaryLumenRadiusUm(c,meta.bottleneckArcFraction),meta.minimumRadiusUm,.001)
    near(length.at(-1)*1e6,meta.lengthUm,.002)
  }
  near(ref.conditionalAVRadiusUm,p.alternativeConduitRadiusUm,1e-8)
})

test('wet gas history preserves the reservoir through a gas switch and allows nitrogen uptake and efflux',()=>{
  const noN2=pulmonaryAt(training,29.999999,1.5),air=pulmonaryAt(training,30,1.5)
  assert.equal(noN2.alveolarN2Kpa,0)
  near(noN2.inletN2Kpa,air.inletN2Kpa,1e-5)
  near(air.alveolarN2Kpa,.79*(air.ambientKpa-6.2823),1e-11)
  assert.ok(noN2.bloodToAlveolusPmolPerSec>0)
  assert.ok(air.bloodToAlveolusPmolPerSec<0)
  assert.equal(air.tracers.length,0)
  near(moment.ambientKpa,22.358588921422253,1e-10)
  near(stateAt(profile,snapshot).altitudeFt,36342.15584330379,1e-5)
  near(moment.alveolarN2Kpa,12.700268247923583,1e-10)
})

test('with no bubbles the open blood pool reproduces the analytical Henry/Fick/perfusion solution',()=>{
  const b={...supplied,allowTracers:false},t=.18
  const q=pulmonaryPass(b,t)
  const ha=p.henryPmolPerNlKpa,capacity=ha*p.exchangeVolumeNl
  const g=p.aqueousDiffusivityM2s*p.membraneAreaUm2*1e-12*(ha/1000)/(p.membraneThicknessUm*1e-6)*1e15
  const k=1/p.capillaryTransitSec+g/capacity,eq=(b.inletN2Kpa/p.capillaryTransitSec+q.alveolarN2Kpa*g/capacity)/k
  near(q.bloodN2Kpa,eq+(b.inletN2Kpa-eq)*Math.exp(-k*t),2e-11)
  near(q.bloodToAlveolusPmolPerSec,3*g*(q.bloodN2Kpa-q.alveolarN2Kpa),1e-13)
  near(q.ledger.balanceErrorPmol,0,1e-12)
  assert.equal(q.ledger.injectedGasPmol,0)
  const equilibrium=pulmonaryPass({...b,inletN2Kpa:q.alveolarN2Kpa},8)
  near(equilibrium.bloodToAlveolusPmolPerSec,0,1e-14)
})

test('every pass accounts for gas, dissolved blood, signed membrane flux and exported free gas',()=>{
  for(const route of ['none','fast-capillary','transpulmonary','pfo']){
    for(const sec of [0,.38,1.14,2.61,4.51,6.87,8]){
      const q=pulmonaryAt(profile,snapshot,sec,route),l=q.ledger
      assert.equal(q.tracers.length,24)
      assert.equal(q.route,route)
      near(l.balanceErrorPmol,0,1e-10)
      near(l.injectedGasPmol+l.bloodToGasPmol-l.gasToBloodPmol,l.mobileOrRetainedGasPmol+l.passedGasPmol,2e-11)
      for(const t of q.tracers){
        assert.ok(t.progress>=0&&t.progress<=1&&t.gasPmol>=0&&t.radiusUm>=0)
        if(t.status==='waiting'||t.status==='dissolved')assert.equal(t.gasPmol,0)
        if(t.status==='passed')assert.equal(t.progress,1)
        if(t.status==='retained')assert.ok(t.retainedSinceSec<=sec&&['queue','lumen'].includes(t.retentionCause))
        const liquid=q.ambientKpa+p.inletGaugeKpa+(p.outletGaugeKpa-p.inletGaugeKpa)*t.progress
        near(pulmonaryGasPmol(t.radiusUm,liquid),t.gasPmol,1e-12)
      }
      for(let c=0;c<3;c++){
        const inLane=q.tracers.filter(t=>active(t)&&t.channel===c&&t.path==='capillary')
        for(let j=1;j<inLane.length;j++)assert.ok(inLane[j].progress<=inLane[j-1].progress+1e-10)
      }
    }
  }
})

test('normal, faster ordinary capillary flow and separate open bypass have distinct reconstructible outlets',()=>{
  for(const [route,ends,cleared,held] of [['none',0,21,3],['fast-capillary',20,1,3],['transpulmonary',4,18,2],['pfo',4,18,2]]){
    const q=pulmonaryAt(profile,snapshot,8,route),fine=pulmonaryPass(supplied,8,route,.00125)
    for(const state of [q,fine]){
      assert.deepEqual([count(state,'passed'),count(state,'dissolved'),count(state,'retained')],[ends,cleared,held])
      const out=state.tracers.filter(t=>t.status==='passed')
      assert.ok(out.every(t=>t.path===(route==='fast-capillary'?'capillary':route)))
      if(route==='fast-capillary')assert.ok(out.every(t=>t.radiusUm>0.4&&t.radiusUm<3.1))
      if(route==='transpulmonary')assert.ok(out.every(t=>t.radiusUm>8.5&&t.radiusUm<14.5))
    }
    near(q.bloodN2Kpa,fine.bloodN2Kpa,.12)
    for(const t of q.tracers.filter(x=>x.status==='passed'))near(t.radiusUm,fine.tracers[t.id].radiusUm,.11)
  }
})

test('size-ordered loading maintains resolved intraseptal interfaces across all lanes before the upstream tail',()=>{
  const atlas=JSON.parse(readFileSync(new URL('../public/meshes/alveolar.json',import.meta.url),'utf8'))
  const geometry=['upper','middle','lower'].map(k=>atlas.routeMetrics[k])
  for(const route of ['none','fast-capillary','transpulmonary']){
    let occupiedBins=0,peak=0
    for(let bin=0;bin<160;bin++){
      const q=pulmonaryAt(profile,snapshot,bin/20,route)
      const septal=q.tracers.filter(t=>t.path==='capillary'&&active(t)&&t.radiusUm>0&&
        t.progress>geometry[t.channel].afferentEndFraction&&t.progress<geometry[t.channel].outflowStartFraction)
      peak=Math.max(peak,septal.length)
      if(new Set(septal.map(t=>t.channel)).size===3)occupiedBins++
    }
    assert.ok(peak>=6)
    assert.ok(occupiedBins/20>=4)
  }
  const terminal=pulmonaryAt(profile,snapshot,8)
  const queue=terminal.tracers.filter(t=>active(t)&&t.upstreamDistanceUm>0).sort((a,b)=>a.upstreamDistanceUm-b.upstreamDistanceUm)
  assert.equal(queue.length,2)
  assert.ok(queue[1].upstreamDistanceUm-queue[0].upstreamDistanceUm>=queue[0].radiusUm+queue[1].radiusUm-1e-8)
})

test('the terminal water-pressure reference withholds gas exchange and keeps unavailable values explicit',()=>{
  for(const pressure of [p.waterVaporKpa,p.waterVaporKpa-.001]){
    const q=pulmonaryPass({...supplied,ambientKpa:pressure},8,'fast-capillary')
    assert.equal(q.available,false);assert.equal(q.ledger,null);assert.deepEqual(q.tracers,[])
    assert.equal(q.alveolarN2Kpa,null);assert.equal(q.inletN2Kpa,null);assert.equal(q.bloodToAlveolusPmolPerSec,null)
    assert.equal(q.capillaryTransitSec,.46)
  }
  assert.equal(pulmonaryAt(profile,31,2).available,false)
  assert.equal(pulmonaryPass({...supplied,ambientKpa:p.waterVaporKpa+.001},0).available,true)
})

test('arbitrary seeks, independent perfusion clocks and caller mutation preserve deterministic states',()=>{
  const q=pulmonaryAt(profile,snapshot,2.314159,'transpulmonary'),copy=structuredClone(q)
  q.tracers[0].radiusUm=999
  pulmonaryAt(profile,snapshot,7.3,'transpulmonary')
  assert.deepEqual(pulmonaryAt(profile,snapshot,2.314159,'transpulmonary'),copy)
  assert.equal(pulmonaryAt(profile,snapshot,0).inletN2Kpa,pulmonaryAt(profile,snapshot,8).inletN2Kpa)
  for(const sec of [-1,8.1,NaN,Infinity])assert.throws(()=>pulmonaryAt(profile,snapshot,sec),RangeError)
  assert.throws(()=>pulmonaryPass(supplied,1,'invalid'),RangeError)
  assert.throws(()=>pulmonaryPass(supplied,1,'none',0),RangeError)
})

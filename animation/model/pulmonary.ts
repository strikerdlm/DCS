import {stateAt, type Profile} from './index.ts'
import {lumenSections} from './pulmonary-geometry.ts'

export type PulmonaryRoute = 'none' | 'pfo' | 'transpulmonary' | 'fast-capillary'
type Path = 'capillary' | 'pfo' | 'transpulmonary'
type Fate = 'waiting' | 'approaching' | 'retained' | 'transiting' | 'passed' | 'dissolved'
export const pulmonaryTransitSeconds = 8
export const pulmonaryParameters = Object.freeze({
  waterVaporKpa:6.2823, temperatureK:310.15, interfacialTensionNPerM:0.030,
  // Farhi et al., blood Bunsen coefficient 0.01277 (37.3 °C), STPD molar volume.
  henryPmolPerNlKpa:0.01277 / (0.02241397 * 101.325),
  aqueousDiffusivityM2s:2.1e-9, membraneAreaUm2:180, membraneThicknessUm:1.0,
  exchangeVolumeNl:0.040, afferentVolumeNl:0.10, bypassVolumeNl:0.40, capillaryTransitSec:0.8, fastCapillaryTransitSec:0.46, bypassTransitSec:0.65,
  inletGaugeKpa:1.6, outletGaugeKpa:0.8, alternativeConduitRadiusUm:27,
})
const p = pulmonaryParameters
const laneLengthsUm=[384.1351484,378.8080170,405.3747180]
const commonInletLengthUm=60.221763
const defaultStepSec=.0025
// Solubility in mol m⁻³ Pa⁻¹; numerically pmol nL⁻¹ kPa⁻¹ / 1000.
const henrySI=p.henryPmolPerNlKpa/1000
const membraneConductance=p.aqueousDiffusivityM2s*henrySI*p.membraneAreaUm2*1e-12/(p.membraneThicknessUm*1e-6)*1e15
const laplaceFactor=2000*p.interfacialTensionNPerM  // kPa µm
const gasScale=4*Math.PI*1e-3/(3*8.31446261815324*p.temperatureK)
// A size-ordered challenge distinguishes motion in perfused branches from late obstruction.
// Its 21 early radii fit the 7.1 µm inlet junction; the three larger tail seeds challenge it.
const inputBandUm=[6.0,5.8,6.2,6.0,6.15,5.7]
const seeds=Array.from({length:24},(_,i)=>({
  at:i<21?.2+i*.25:[6.10,6.60,7.10][i-21],
  r:i<21?inputBandUm[i%inputBandUm.length]:[9,12,14][i-21],
  lane:i%3,bypass:[2,7,14,22].includes(i),
}))
export interface PulmonaryTracer {
  id:number; channel:number; path:Path; progress:number; radiusUm:number; initialRadiusUm:number
  status:Fate; gasPmol:number; lumenRadiusUm:number | null; injectionSec:number; exitSec:number | null
  /** Center-to-inlet distance along the proximal continuation, positive upstream of the cut plane. */
  upstreamDistanceUm:number
  retainedSinceSec:number|null
  retentionCause:'lumen'|'queue'|null
  /** Positive when gas leaves the bubble. */
  bubbleToBloodPmolPerSec:number
}
export interface PulmonaryLedger {
  initialBloodPmol:number; inletPmol:number; outletPmol:number; injectedGasPmol:number
  bloodToAlveolusPmol:number; gasToBloodPmol:number; bloodToGasPmol:number
  bloodPmol:number; mobileOrRetainedGasPmol:number; passedGasPmol:number; balanceErrorPmol:number
}
export interface PulmonaryState {
  available:boolean; reason:string; perfusionSec:number; ambientKpa:number; gasChallengeEnabled:boolean
  route:PulmonaryRoute; capillaryTransitSec:number
  alveolarN2Kpa:number|null; inletN2Kpa:number|null; bloodN2Kpa:number|null
  bloodToAlveolusPmolPerSec:number|null; tracers:PulmonaryTracer[]; ledger:PulmonaryLedger|null
}
export interface PulmonaryBoundary {
  ambientKpa:number; dryNitrogenFraction:number; inletN2Kpa:number; allowTracers:boolean
}

/** Pressure-volume relation for a pure N₂ sphere in liquid at the given absolute pressure. */
export function pulmonaryGasPmol(radiusUm:number,liquidKpa:number) {
  return gasScale*radiusUm*radiusUm*(liquidKpa*radiusUm+laplaceFactor)
}
function radiusFor(n:number,pressure:number) {
  if(n<=0)return 0
  const amount=n/gasScale
  let r=Math.min(Math.cbrt(amount/pressure),Math.sqrt(amount/laplaceFactor))
  for(let i=0;i<6;i++)r-=(r*r*(pressure*r+laplaceFactor)-amount)/(r*(3*pressure*r+2*laplaceFactor))
  return r
}
/** Linear interpolation of measured arc-length/radius samples from the authored mesh. */
export function pulmonaryLumenRadiusUm(channel:number,s:number) {
  const knots=lumenSections[channel]
  if(!knots||!Number.isFinite(s)||s<0||s>1)throw new RangeError('Invalid capillary lane or arc position.')
  let lo=0,hi=knots.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(knots[mid][0]<=s)lo=mid;else hi=mid}
  const [a,ra]=knots[lo],[b,rb]=knots[hi]
  return ra+(rb-ra)*(s-a)/(b-a)
}
function liquidPressure(ambient:number,s:number){
  return ambient+p.inletGaugeKpa+(p.outletGaugeKpa-p.inletGaugeKpa)*s
}
function active(t:PulmonaryTracer){return t.status!=='waiting'&&t.status!=='passed'&&t.status!=='dissolved'}
function poolFor(t:PulmonaryTracer){return t.path!=='capillary'?4:t.upstreamDistanceUm>0?3:t.channel}
function spaceAfferentQueue(tracers:PulmonaryTracer[]){
  // Only gas near the shared inlet can force a second center upstream of its cut plane.
  // An arriving seed waiting outside exchanges with an afferent blood reservoir.
  const entrance=tracers.filter(t=>active(t)&&t.path==='capillary'&&t.progress*laneLengthsUm[t.channel]<=35)
    .sort((a,b)=>b.progress*laneLengthsUm[b.channel]-a.progress*laneLengthsUm[a.channel]||a.id-b.id)
  let trailingEdge=Infinity
  for(const t of entrance){
    let center=t.progress*laneLengthsUm[t.channel]
    if(center<1e-8){
      center=Math.min(0,trailingEdge-t.radiusUm)
      if(t.radiusUm>pulmonaryLumenRadiusUm(t.channel,0))center=Math.min(center,-t.radiusUm)
    }
    t.upstreamDistanceUm=Math.max(0,-center)
    trailingEdge=center-t.radiusUm
  }
}
function transport(t:PulmonaryTracer,ambient:number,dt:number,clock:number,capillaryTransitSec:number,leading:PulmonaryTracer|undefined,sharedInlet:PulmonaryTracer[]){
  const freeEnd=Math.min(1,t.progress+dt/(t.path==='capillary'?capillaryTransitSec:p.bypassTransitSec))
  // A following intraluminal tracer cannot overtake an upstream obstruction.
  // If a queue reaches the inlet, progress=0 represents gas still at its afferent boundary.
  const gap=leading?(t.radiusUm+leading.radiusUm)/laneLengthsUm[t.channel]:0
  let end=leading?Math.max(t.progress,Math.min(freeEnd,leading.progress-gap)):freeEnd
  const length=laneLengthsUm[t.channel]
  if(t.path==='capillary'&&t.progress*length<commonInletLengthUm){
    for(const front of sharedInlet){
      const frontUm=front.progress*laneLengthsUm[front.channel]
      end=Math.max(t.progress,Math.min(end,(frontUm-front.radiusUm-t.radiusUm)/length))
    }
  }
  // A PFO is a separate assumed open macroscopic route. It has no alveolar lumen.
  const clearance=(s:number)=>t.path==='pfo'?Infinity:
    (t.path==='transpulmonary'?p.alternativeConduitRadiusUm:pulmonaryLumenRadiusUm(t.channel,s))
      -radiusFor(t.gasPmol,liquidPressure(ambient,s))
  let from=t.progress,blocked=false
  function extend(to:number){
    if(blocked||to<=from)return
    if(clearance(to)>=0&&clearance(from)>=-1e-8){from=to;return}
    let lo=from,hi=to
    if(clearance(from)>=0){
      for(let j=0;j<22;j++){const mid=(lo+hi)/2;if(clearance(mid)>=0)lo=mid;else hi=mid}
    }
    from=lo;blocked=true
  }
  if(t.path==='capillary'){
    for(const [s] of lumenSections[t.channel])if(s>from&&s<end)extend(s)
  }
  extend(end)
  t.retentionCause=blocked?'lumen':end<freeEnd-1e-10?'queue':null
  blocked=t.retentionCause!==null
  t.progress=from
  if(from>0)t.upstreamDistanceUm=0
  t.radiusUm=radiusFor(t.gasPmol,liquidPressure(ambient,from))
  t.lumenRadiusUm=t.path==='capillary'?pulmonaryLumenRadiusUm(t.channel,from):t.path==='transpulmonary'?p.alternativeConduitRadiusUm:null
  t.retainedSinceSec=blocked?t.retainedSinceSec??clock:null
  t.status=blocked?'retained':from>=1?'passed':from<.20?'approaching':'transiting'
  if(t.status==='passed')t.exitSec=clock
}

/** Local control-volume pass under frozen exposure boundary conditions. */
interface Checkpoint {blood:number[]; ledger:PulmonaryLedger; tracers:PulmonaryTracer[]}
const replay = new Map<string,Map<number,Checkpoint>>()
const checkpointsPerSec=20
export function pulmonaryPass(b:PulmonaryBoundary,seconds:number,route:PulmonaryRoute='none',stepSec=defaultStepSec):PulmonaryState {
  if(!Number.isFinite(seconds)||seconds<0||seconds>pulmonaryTransitSeconds||!Number.isFinite(stepSec)||stepSec<.00025||stepSec>.05
      ||!Number.isFinite(b.ambientKpa)||b.ambientKpa<=0||!Number.isFinite(b.dryNitrogenFraction)||b.dryNitrogenFraction<0||b.dryNitrogenFraction>1
      ||!Number.isFinite(b.inletN2Kpa)||b.inletN2Kpa<0||!['none','pfo','transpulmonary','fast-capillary'].includes(route))throw new RangeError('Invalid pulmonary boundary, route or transit clock.')
  const capillaryTransitSec=route==='fast-capillary'?p.fastCapillaryTransitSec:p.capillaryTransitSec
  const state:PulmonaryState={available:false,reason:'',ambientKpa:b.ambientKpa,perfusionSec:seconds,gasChallengeEnabled:false,route,capillaryTransitSec,
    alveolarN2Kpa:null,inletN2Kpa:null,bloodN2Kpa:null,bloodToAlveolusPmolPerSec:null,tracers:[],ledger:null}
  if(b.ambientKpa<=p.waterVaporKpa){
    state.reason='Body pressure is at or below the 37 °C water saturation reference. A humidified, ventilated alveolar gas boundary is unavailable.'
    return state
  }
  state.available=true;state.gasChallengeEnabled=b.allowTracers
  const alveolar=b.dryNitrogenFraction*(b.ambientKpa-p.waterVaporKpa)
  state.alveolarN2Kpa=alveolar;state.inletN2Kpa=b.inletN2Kpa
  const shunt=route==='pfo'||route==='transpulmonary'
  const tracers=state.tracers=b.allowTracers?seeds.map((seed,id):PulmonaryTracer=>({
    id,channel:seed.lane,path:seed.bypass&&shunt?route:'capillary',initialRadiusUm:seed.r,
    progress:0,radiusUm:0,injectionSec:seed.at,exitSec:null,retainedSinceSec:null,retentionCause:null,upstreamDistanceUm:0,status:'waiting',gasPmol:0,lumenRadiusUm:null,bubbleToBloodPmolPerSec:0,
  })):[]
  const capacities=[0,1,2].map(()=>p.exchangeVolumeNl*p.henryPmolPerNlKpa)
  capacities.push(p.afferentVolumeNl*p.henryPmolPerNlKpa)
  if(shunt)capacities.push(p.bypassVolumeNl*p.henryPmolPerNlKpa)
  const blood=capacities.map(c=>c*b.inletN2Kpa)
  const ledger:PulmonaryLedger={initialBloodPmol:blood.reduce((a,v)=>a+v,0),inletPmol:0,outletPmol:0,injectedGasPmol:0,
    bloodToAlveolusPmol:0,gasToBloodPmol:0,bloodToGasPmol:0,bloodPmol:0,mobileOrRetainedGasPmol:0,passedGasPmol:0,balanceErrorPmol:0}
  state.ledger=ledger
  // A bounded cache of independent, exactly timed numerical states makes scrubbing the
  // same exposure practical. Its lattice is independent of the requested video frame.
  const key=[b.ambientKpa,b.inletN2Kpa,b.dryNitrogenFraction,b.allowTracers,route,stepSec].join('|')
  let history=replay.get(key)
  if(!history){
    if(replay.size>=6)replay.delete(replay.keys().next().value!)
    history=new Map();replay.set(key,history)
  }
  function inject(clock:number){
    for(const t of tracers)if(t.status==='waiting'&&t.injectionSec<=clock+1e-10){
      t.radiusUm=t.initialRadiusUm;t.gasPmol=pulmonaryGasPmol(t.radiusUm,liquidPressure(b.ambientKpa,0))
      t.lumenRadiusUm=t.path==='capillary'?pulmonaryLumenRadiusUm(t.channel,0):t.path==='transpulmonary'?p.alternativeConduitRadiusUm:null
      t.status='approaching';ledger.injectedGasPmol+=t.gasPmol
    }
  }
  inject(0)
  const transfer=new Float64Array(tracers.length)
  let clock=0
  for(let index=Math.floor(seconds*checkpointsPerSec+1e-10);index>0;index--){
    const saved=history.get(index)
    if(!saved)continue
    clock=index/checkpointsPerSec
    for(let i=0;i<blood.length;i++)blood[i]=saved.blood[i]
    for(let i=0;i<tracers.length;i++)Object.assign(tracers[i],saved.tracers[i])
    Object.assign(ledger,saved.ledger)
    break
  }
  while(seconds-clock>1e-12){
    const nextCheckpoint=Math.floor(clock*checkpointsPerSec+1e-9)+1
    let end=Math.min(seconds,(Math.floor(clock/stepSec+1e-9)+1)*stepSec,nextCheckpoint/checkpointsPerSec)
    for(const t of tracers)if(t.status==='waiting'&&t.injectionSec>clock+1e-10)end=Math.min(end,t.injectionSec)
    const dt=end-clock
    // Integrate advection plus linear Henry/Fick membrane exchange exactly for this substep.
    for(let c=0;c<blood.length;c++){
      const capacity=capacities[c],flowRate=1/(c===4?p.bypassTransitSec:capillaryTransitSec)
      const g=c>=3?0:membraneConductance,rate=flowRate+g/capacity
      const eq=(flowRate*b.inletN2Kpa+g/capacity*alveolar)/rate
      const integral=eq*dt+(blood[c]/capacity-eq)*(-Math.expm1(-rate*dt))/rate
      const input=capacity*flowRate*b.inletN2Kpa*dt,output=capacity*flowRate*integral,air=g*(integral-alveolar*dt)
      blood[c]+=input-output-air;ledger.inletPmol+=input;ledger.outletPmol+=output;ledger.bloodToAlveolusPmol+=air
    }
    const released=[0,0,0,0,0],requested=[0,0,0,0,0]
    for(const t of tracers)if(active(t)){
      const c=poolFor(t)
      const inside=liquidPressure(b.ambientKpa,t.progress)+laplaceFactor/t.radiusUm
      const g=4*Math.PI*p.aqueousDiffusivityM2s*t.radiusUm*1e-6*henrySI*1e15
      const delta=Math.max(-t.gasPmol,g*(blood[c]/capacities[c]-inside)*dt)
      transfer[t.id]=delta
      if(delta>0)requested[c]+=delta;else released[c]-=delta
    }
    const scales=blood.map((v,c)=>requested[c]===0?1:Math.min(1,(v+released[c])/requested[c]))
    const leaders:(PulmonaryTracer|undefined)[]=[]
    const sharedInlet:PulmonaryTracer[]=[]
    for(const t of tracers)if(active(t)){
      const c=poolFor(t),raw=transfer[t.id],delta=raw>0?raw*scales[c]:raw
      t.gasPmol+=delta;blood[c]-=delta;t.bubbleToBloodPmolPerSec=-delta/dt
      if(delta>0)ledger.bloodToGasPmol+=delta;else ledger.gasToBloodPmol-=delta
      if(t.gasPmol<=0){t.gasPmol=0;t.radiusUm=0;t.status='dissolved';t.retainedSinceSec=null;t.retentionCause=null;t.exitSec=end;t.bubbleToBloodPmolPerSec=0}
      else{
        transport(t,b.ambientKpa,dt,end,capillaryTransitSec,t.path==='capillary'?leaders[t.channel]:undefined,sharedInlet)
        if(t.status==='passed'){ledger.passedGasPmol+=t.gasPmol;t.bubbleToBloodPmolPerSec=0}
        else{
          if(t.path==='capillary'){
            leaders[t.channel]=t
            if(t.progress*laneLengthsUm[t.channel]<=commonInletLengthUm+t.radiusUm)sharedInlet.push(t)
          }
        }
      }
    }
    clock=end;inject(clock);spaceAfferentQueue(tracers)
    if(clock===nextCheckpoint/checkpointsPerSec)history.set(nextCheckpoint,{
      blood:[...blood],ledger:{...ledger},tracers:tracers.map(t=>({...t})),
    })
  }
  state.bloodN2Kpa=(blood[0]+blood[1]+blood[2])/(3*capacities[0])
  state.bloodToAlveolusPmolPerSec=3*membraneConductance*(state.bloodN2Kpa-alveolar)
  ledger.bloodPmol=blood.reduce((a,v)=>a+v,0)
  ledger.mobileOrRetainedGasPmol=tracers.reduce((a,t)=>a+(active(t)?t.gasPmol:0),0)
  ledger.balanceErrorPmol=ledger.initialBloodPmol+ledger.inletPmol+ledger.injectedGasPmol-ledger.outletPmol-ledger.bloodToAlveolusPmol
      -ledger.bloodPmol-ledger.mobileOrRetainedGasPmol-ledger.passedGasPmol
  return state
}

/** Carry the profile kinetics through its actual gas changes using a humidified inspired boundary. */
function wetInlet(profile:Profile,minute:number){
  const start=profile.segments[0]
  let tension=start.startTissueKpa*(start.startKpa-p.waterVaporKpa)/start.startKpa
  for(const leg of profile.segments){
    if(minute<=leg.startMin)break
    const dt=Math.min(minute,leg.endMin)-leg.startMin,x=dt*leg.ratePerMin
    const interval=leg.endMin-leg.startMin,delta=(leg.endKpa-leg.startKpa)*dt/interval
    const target=(leg.startKpa-p.waterVaporKpa)*leg.nitrogenFraction,wash=-Math.expm1(-x)
    const lag=x<1e-4?x*(.5-x/6+x*x/24):1-wash/x
    tension+=wash*(target-tension)+delta*leg.nitrogenFraction*lag
  }
  return tension
}
export function pulmonaryAt(profile:Profile,exposureMin:number,perfusionSec:number,route:PulmonaryRoute='none'):PulmonaryState {
  const s=stateAt(profile,exposureMin)
  const previous=exposureMin>=profile.arrivalMin?stateAt(profile,profile.arrivalMin).excessKpa:0
  return pulmonaryPass({ambientKpa:s.pressureKpa,dryNitrogenFraction:s.inspiredN2Kpa/s.pressureKpa,
    inletN2Kpa:s.ebullismPossible?0:wetInlet(profile,exposureMin),allowTracers:Math.max(previous,s.excessKpa)>0},perfusionSec,route)
}

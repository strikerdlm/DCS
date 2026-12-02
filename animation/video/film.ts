import "@fontsource-variable/dm-sans";
import { profiles, stateAt } from "../model/index";
import { bloodThermalForExposure, type bloodThermalAt } from "../model/armstrong";
import { seedBubbleAt, type SeedBubbleState } from "../model/bubble";
import { dopplerSeries, dopplerStudy } from "../model/doppler";
import { pulmonaryAt, pulmonaryTransitSeconds, type PulmonaryState } from "../model/pulmonary";
import { createJourneyScene } from "../src/scene";
import { paintAlveolarWindow } from "../src/alveolar-window";
import { chapterSeconds, guidedLungMinute, linkedMinute, lungChapter, partAt, teachingFrame, tourSeconds } from "../src/tour";
import script from "./script.json";
import lungScript from "./pulmonary-script.json";
import timing from "./timing.json";

const profile = profiles.find(p => p.id === "extreme_63000")!;
const holdProfile=profiles.find(p=>p.id==="nasa_2020_table5")!;
const holdMinutes=holdProfile.totalMin-holdProfile.arrivalMin;
const holdCurve=Array.from({length:Math.ceil(holdMinutes)+1},(_,minute)=>
  seedBubbleAt(holdProfile,holdProfile.arrivalMin+Math.min(minute,holdMinutes)).radiusUm);
const host = document.querySelector<HTMLElement>("#stage")!;
const output = document.querySelector<HTMLCanvasElement>("#output")!;
const ctx = output.getContext("2d", {alpha:false})!;
const scene = createJourneyScene(host);
scene.setLabelsVisible(false);
const plates = script.map(ch => {
  const image = new Image();
  image.src = "/plates/" + ch.plate + ".webp";
  return image;
});
const septumPlate = new Image();
septumPlate.src = "/plates/alveolar-interface.webp";
const ready = Promise.all([...plates.map(image => image.decode()), septumPlate.decode(), document.fonts.load("500 28px 'DM Sans Variable'")]);
const teal = "#7be2cc", ink = "#ecf2ed", dim = "#9db2b3", amber = "#ffb878", lilac = "#c7b2ff";
const smooth = (x:number) => { const u=Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };
const shape = (x:number,y:number,w:number,h:number,c:string) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
function type(value:string,x:number,y:number,size:number,color=ink,weight=500,mono=false) {
  ctx.font=weight+" "+size+"px "+(mono?'"Consolas", monospace':'"DM Sans Variable", Arial, sans-serif');
  ctx.fillStyle=color;ctx.fillText(value,x,y);
}
function wrap(value:string,x:number,y:number,w:number) {
  ctx.font='500 24px "DM Sans Variable", Arial, sans-serif';
  const words=value.split(" ");let line="";
  for (const word of words) {
    const next=line?line+" "+word:word;
    if(ctx.measureText(next).width>w&&line){type(line,x,y,24);y+=30;line=word;}else line=next;
  }
  type(line,x,y,24);
}
function imageCover(img:HTMLImageElement,x:number,y:number,w:number,h:number,zoom:number) {
  const scale=Math.max(w/img.width,h/img.height)*zoom;
  const sw=w/scale,sh=h/scale;
  ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
}
function imageContain(img:HTMLImageElement,x:number,y:number,w:number,h:number) {
  const scale=Math.min(w/img.width,h/img.height);
  shape(x,y,w,h,"#0a1922");
  ctx.drawImage(img,x+(w-img.width*scale)/2,y+(h-img.height*scale)/2,img.width*scale,img.height*scale);
}
function studyPanel(progress:number) {
  const visit=Math.min(7,Math.floor(progress*8));
  const groups=["rest0","rest60","rest120"].map(id=>dopplerSeries.find(s=>s.id===id)!);
  type("INDEPENDENT CHAMBER STUDY",958,151,14,teal,600,true);
  type("First Doppler detection",958,183,24,ink,650);
  type("20 crossover participants  ·  6.2 psia",958,209,16,dim);
  type("Study visit",958,244,16,dim);
  type(groups[0].points[visit].minute+" min",1084,244,24,ink,650,true);
  shape(958,260,272,1,"#36505a");
  type("Ever positive / 20 after knee bends",958,285,16,ink,550);
  for(const [row,g] of groups.entries()){
    const y=311+row*55;
    type(g.restMin===0?"Immediate ascent":g.restMin+" min rest",958,y,15,dim,550);
    for(const [i,p] of g.points.entries()){
      const xx=972+i*34;
      if(i===visit)shape(xx-13,y+6,27,22,"#26554f");
      ctx.save();ctx.textAlign="center";type(String(p.cumulative),xx,y+23,16,i===visit?ink:i<visit?teal:dim,600,true);ctx.restore();
    }
  }
  type("Study minute",958,475,13,dim,500,true);
  for(const [i,p] of groups[0].points.entries()){
    ctx.save();ctx.textAlign="center";type(String(p.minute),972+i*34,497,13,i===visit?ink:dim,500,true);ctx.restore();
  }
  type("Precordial Doppler after leg flexion",958,531,15,dim);
}
function nucleusPanel(b:SeedBubbleState,ambient:number) {
  type("SINGLE-SEED MODEL",958,151,15,teal,600,true);
  type("One nitrogen nucleus",958,183,24,ink,600);
  type("Assumed seed radius   10 µm",958,214,17,dim);
  type("Modelled radius",958,250,15,dim);
  type(b.radiusUm.toFixed(2)+" µm",958,289,35,ink,650,true);
  type(b.phase.toUpperCase(),958,316,15,teal,550,true);
  shape(958,334,272,1,"#36505a");
  const values=[
    ["Ambient",ambient.toFixed(2)+" kPa"],
    ["Local N₂ tension",b.localTensionKpa.toFixed(2)+" kPa"],
    ["Laplace pressure",b.laplaceKpa===null?"—":b.laplaceKpa.toFixed(2)+" kPa"],
    ["N₂ gradient",b.gradientKpa===null?"—":b.gradientKpa.toFixed(2)+" kPa"],
  ];
  values.forEach(([label,val],i)=>{
    type(label,958,362+i*35,15,dim);
    ctx.save();ctx.textAlign="right";type(val,1230,362+i*35,17,ink,550,true);ctx.restore();
  });
  type("Free-bubble terms begin at release.",958,526,15,dim);
}
function shrinkagePanel(progress:number) {
  const minute=progress*holdMinutes;
  const b=seedBubbleAt(holdProfile,holdProfile.arrivalMin+minute);
  type("SEPARATE MODELLED EXPOSURE",958,151,14,teal,600,true);
  type("Shrinkage on oxygen",958,183,24,ink,600);
  type("NASA Table 5  ·  240-minute hold",958,210,16,dim);
  type("Modelled seed radius",958,246,15,dim);
  type(b.radiusUm.toFixed(2)+" µm",958,281,32,ink,600,true);
  type(b.phase.toUpperCase(),958,307,15,teal,600,true);
  const x=965,y=332,w=257,h=77,max=150;
  const px=(m:number)=>x+w*m/holdMinutes;
  const py=(r:number)=>y+h*(1-r/max);
  shape(x,y+h,w,1,"#42646b");
  for(const [end,color] of [[holdMinutes,"#45646a"],[minute,teal]] as const){
    ctx.lineWidth=2;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(px(0),py(holdCurve[0]));
    for(let m=1;m<=end;m++)ctx.lineTo(px(m),py(holdCurve[m]));
    if(end===minute)ctx.lineTo(px(minute),py(b.radiusUm));
    ctx.stroke();
  }
  ctx.fillStyle=teal;ctx.beginPath();ctx.arc(px(minute),py(b.radiusUm),4,0,Math.PI*2);ctx.fill();
  type("150 µm",x,y-5,13,dim);type("0 min",x,y+h+18,13,dim);type("240 min",x+w-46,y+h+18,13,dim);
  type("Hold clock",958,467,15,dim);type(minute.toFixed(1)+" min",1081,467,17,ink,550,true);
  type("N₂ gradient",958,497,15,dim);
  type(b.gradientKpa===null?"—":b.gradientKpa.toFixed(2)+" kPa",1081,497,17,ink,550,true);
  type("One assumed 10 µm initial nucleus",958,530,15,dim);
}
function seedDetail(b:SeedBubbleState) {
  const x=818,y=330,housing=53,pixelsPerUm=1.35,r=b.radiusUm*pixelsPerUm;
  ctx.save();
  ctx.fillStyle="#102a32";ctx.strokeStyle="#48656a";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(x,y,housing,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="#6a999d";
  for(let dx=-36;dx<=36;dx+=12)for(let dy=-36;dy<=36;dy+=12){
    if(dx*dx+dy*dy<(housing-6)**2)ctx.fillRect(x+dx,y+dy,1,1);
  }
  if(r>0){
    const g=ctx.createRadialGradient(x-r*.35,y-r*.4,r*.05,x,y,r);
    g.addColorStop(0,"#ddf8f0");g.addColorStop(.22,"#88c9c0");g.addColorStop(.5,"#376969");g.addColorStop(.86,"#1e454d");g.addColorStop(1,"#a6e1d4");
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  ctx.textAlign="center";type("ASCENT SEED",x,y-housing-11,13,teal,600,true);
  type("r = "+b.radiusUm.toFixed(1)+" µm",x,y+housing+22,16,ink,600,true);
  const length=20*pixelsPerUm;
  shape(x-36,y+housing+41,length,2,dim);
  type("20 µm",x+20,y+housing+46,13,dim,500,true);
  ctx.restore();
}
function pressureGraph(t:number) {
  const x=958,y=441,w=263,h=46;
  const px=(s:number)=>x+w*s/tourSeconds;
  const py=(s:number)=>y+h-h*stateAt(profile,linkedMinute(profile,s)).pressureKpa/105;
  ctx.lineWidth=1.8;ctx.strokeStyle="#345057";ctx.beginPath();
  for(let s=0;s<=tourSeconds;s+=2){if(!s)ctx.moveTo(px(s),py(s));else ctx.lineTo(px(s),py(s));}ctx.stroke();
  ctx.strokeStyle=teal;ctx.beginPath();ctx.moveTo(px(0),py(0));
  for(let s=2;s<t;s+=2)ctx.lineTo(px(s),py(s));ctx.lineTo(px(t),py(t));ctx.stroke();
  ctx.fillStyle=teal;ctx.beginPath();ctx.arc(px(t),py(t),4,0,Math.PI*2);ctx.fill();
}
function pulmonaryPanel(p: PulmonaryState, route: string) {
  type("LOCAL NITROGEN EXCHANGE",958,151,14,teal,600,true);
  type("Alveolar capillary bed",958,183,23,ink,650);
  const local = stateAt(profile,guidedLungMinute(profile));
  type("Fixed pass at "+Math.round(local.altitudeFt).toLocaleString("en-US")+" ft",958,208,16,dim);
  if (!p.available) { type("Outside model domain",958,254,19,amber); return; }
  const pressure=(v:number|null)=>v===null?"—":v.toFixed(2)+" kPa";
  const signed=p.bloodToAlveolusPmolPerSec;
  const gas=p.tracers.filter(b=>b.radiusUm>0 && b.status!=="passed");
  const radii=gas.map(b=>b.radiusUm);
  const fields=[
    ["Capillary N₂",pressure(p.bloodN2Kpa)],["Alveolar N₂",pressure(p.alveolarN2Kpa)],
    ["Net transfer",signed===null?"—":signed>1e-9?"Blood → air":signed< -1e-9?"Air → blood":"At equilibrium"],
    ["Local flux",signed===null?"—":Number(Math.abs(signed).toPrecision(3))+" pmol/s"],
    ["Seed radii in view",radii.length?Math.min(...radii).toFixed(1)+"–"+Math.max(...radii).toFixed(1)+" µm":"—"],
    ["Local perfusion",p.perfusionSec.toFixed(2)+" s"],
  ];
  fields.forEach(([name,value],row)=>{
    const y=247+row*39;
    type(name,958,y,15,dim);
    ctx.save();ctx.textAlign="right";type(value,1230,y,16,ink,550);ctx.restore();
  });
  shape(958,465,272,1,"#36505a");
  type(route==="transpulmonary"?"Wider connection open":route==="fast-capillary"?"Faster capillary flow":"Ordinary capillary bed",958,498,18,route==="transpulmonary"?amber:teal,600);
  type("Seeds past outlet  ·  "+p.tracers.filter(b=>b.status==="passed").length+"  (simulated)",958,525,15,dim);
}
function bloodPressurePanel(b:ReturnType<typeof bloodThermalAt>, altitudeFt:number) {
  type("SHARED CHAMBER PRESSURE",958,151,14,teal,600,true);
  type(Math.round(altitudeFt).toLocaleString("en-US")+" ft",958,191,31,ink,650);
  type(b.sampleKpa.toFixed(3)+" kPa absolute",958,220,19,ink);
  const signed=(n:number)=>(n>0?"+":"")+n.toFixed(3)+" kPa";
  for(const [i,surface] of [b.warm,b.cool].entries()){
    const y=253+i*112,color=i===0?amber:teal;
    shape(958,y,272,1,"#36505a");
    type(i===0?"LEFT · TEMPERATURE HELD":"RIGHT · PRESCRIBED COOLING",958,y+25,14,color,650,true);
    type(surface.temperatureC.toFixed(2)+" °C",958,y+58,25,ink,650);
    ctx.save();ctx.textAlign="right";type(signed(surface.marginKpa),1230,y+57,19,color,600);ctx.restore();
    type("Vapor equilibrium   "+surface.referenceKpa.toFixed(3)+" kPa",958,y+83,15,dim);
  }
  type("Margin = equilibrium − chamber pressure",958,495,14,dim);
  type(b.secondsSinceArrival<0?"Ascent · both samples at 37 °C":"Time at 63,000 ft    "+b.secondsSinceArrival.toFixed(2)+" s",958,529,16,ink,550);
}
let lastRoute="";
async function frame(playbackSeconds:number, lungFocus=false) {
  await ready;
  const shot=Math.min(lungScript.length-1,Math.floor(playbackSeconds/timing.chapterSeconds));
  const shotProgress=(playbackSeconds-shot*timing.chapterSeconds)/timing.chapterSeconds;
  const t=lungFocus ? (lungChapter+(shot===0?.52*shotProgress:.40+.44*shotProgress))*chapterSeconds : playbackSeconds*timing.presentationRate;
  const {index,progress}=partAt(t),ch=script[index],local=chapterSeconds*progress;
  const route=lungFocus?(shot===3?"transpulmonary":shot===2?"fast-capillary":"none"):index===5?"fast-capillary":index===6?(local<3?"none":local<12?"pfo":"transpulmonary"):
    index===7&&local<12?"transpulmonary":"none";
  const minute=linkedMinute(profile,t),state=stateAt(profile,minute),teaching=teachingFrame(profile,t,minute,route);
  if(lungFocus && shot>0)teaching.pulmonary=pulmonaryAt(profile,guidedLungMinute(profile),shotProgress*pulmonaryTransitSeconds,route);
  if(lastRoute!==route){scene.setArterialRoute(route==="fast-capillary"?"none":route);lastRoute=route;}
  scene.setFrame(teaching);
  await scene.whenReady();

  shape(0,0,1280,720,"#08171f");
  shape(28,23,7,18,teal);shape(39,19,7,22,"#99aeb2");shape(50,25,7,16,"#55747f");
  type("STRATA",69,41,24,ink,750);
  type("AEROSPACE PHYSIOLOGY",184,39,14,dim,550,true);
  type(lungFocus?"PULMONARY TRANSIT   /   A FILMED ATLAS":"THE ARMSTRONG LINE   /   A FILMED ATLAS",732,38,15,dim,550,true);
  const outputFrame=Math.round(playbackSeconds*timing.framesPerSecond);
  const digits=(n:number)=>String(n).padStart(2,"0");
  const clock=[Math.floor(playbackSeconds/60),Math.floor(playbackSeconds)%60,outputFrame%timing.framesPerSecond].map(digits).join(":");
  type(clock,1150,38,18,ink,550,true);
  shape(28,57,1224,1,"#35484d");
  type(lungFocus?"0"+(shot+1)+" / 04":String(index+1).padStart(2,"0")+" / 09",29,98,19,teal,500,true);
  type(lungFocus?lungScript[shot].title:ch.title,151,100,37,ink,600);
  type(lungFocus?"ALVEOLAR MICROSCOPY":ch.scale.toUpperCase(),953,95,17,dim,550,true);
  const x=28,y=122,w=888,h=434;
  const gradient=ctx.createRadialGradient(x+w*.54,y+h*.43,2,x+w*.54,y+h*.43,525);
  gradient.addColorStop(0,"#183b41");gradient.addColorStop(.6,"#0a222d");gradient.addColorStop(1,"#06131c");
  ctx.fillStyle=gradient;ctx.fillRect(x,y,w,h);
  for(const canvas of host.querySelectorAll("canvas")){
    ctx.globalAlpha=Number(canvas.style.opacity||1);ctx.drawImage(canvas,x,y,w,h);
  }
  ctx.globalAlpha=1;
  const thermal=index===8?bloodThermalForExposure(profile,state):undefined;
  const microPlate=index===5 && (lungFocus?shot===0&&shotProgress>.30:progress>.2);
  const plateAlpha=lungFocus?(shot===0?smooth((shotProgress-.30)/.07)*(1-smooth((shotProgress-.67)/.10)):0)
      : index===5 ? (microPlate?smooth((progress-.20)/.045)*(1-smooth((progress-.32)/.06)):1-smooth((progress-.035)/.12))
      : index===8 ? 0
      : 1-smooth((local-4.3)/2.6);
  if(plateAlpha){
    ctx.globalAlpha=plateAlpha;
    if(index===7)imageContain(plates[index],x,y,w,h);
    else imageCover(microPlate?septumPlate:plates[index],x,y,w,h,1+local*.0017);
    ctx.globalAlpha=1;
  }
  const topFade=ctx.createLinearGradient(0,y,0,y+65);
  topFade.addColorStop(0,"rgba(4,16,22,.72)");topFade.addColorStop(1,"rgba(4,16,22,0)");
  if(index!==8){ctx.fillStyle=topFade;ctx.fillRect(x,y,w,65);}
  if(index!==8)type(plateAlpha>.6?"ILLUSTRATED PLATE":"THREE-DIMENSIONAL VIEW",x+19,y+28,14,"#e5efed",550,true);
  if(index===2&&teaching.bubble&&plateAlpha<.5&&progress<.92)seedDetail(teaching.bubble);
  if(index===5&&progress>=.36&&plateAlpha<.1&&teaching.pulmonary){
    const w=208,h=117,ix=x+888-w-10,iy=y+10;
    shape(ix-1,iy-1,w+2,h+2,"#517179");
    paintAlveolarWindow(ctx,septumPlate,teaching.pulmonary,ix,iy,w,h);
  }
  const botFade=ctx.createLinearGradient(0,y+h-77,0,y+h);
  botFade.addColorStop(0,"rgba(4,16,22,0)");botFade.addColorStop(1,"rgba(4,16,22,.92)");
  ctx.fillStyle=botFade;ctx.fillRect(x,y+h-77,w,77);
  let landmark=ch.landmark;
  if(index===3&&progress>.85)landmark="From systemic venous return to the knee";
  if(index===4&&plateAlpha<.5)landmark="Possible site of Type I joint pain";
  if(index===5)landmark=progress<.20?"Pulmonary arterial inflow":microPlate&&plateAlpha>.5?"Cut surface of the alveolar septum":
    progress<.35?"From pulmonary arteriole to septal vessels":route==="transpulmonary"?"Wider connection to pulmonary venous outflow":route==="fast-capillary"?"Shorter transit through the same capillary bed":"Filtration in the septal capillary bed";
  if(index===6&&plateAlpha<.5)landmark=route==="none"?"Pulmonary filtration":route==="pfo"?"Possible interatrial shunt":"Possible transpulmonary transit";
  if(index===7)landmark=plateAlpha>=.5?"Sagittal brain and spinal cord at separate scales":
    route==="none"?"Possible local spinal involvement":"Conditional cerebral arterial route";
  if(thermal)landmark=thermal.cool.temperatureC<37?"Same pressure · right surface cooling":"Matched samples · both held at 37 °C";
  if(index!==8||local<20)type(landmark,x+19,y+h-20,21,ink,600);
  if(index===8&&local>=20){
    shape(x,y+h-39,w,39,"rgba(4,16,22,.92)");
    type("BodyParts3D © The Database Center for Life Science · CC BY 4.0 / CC BY-SA 2.1 Japan",x+19,y+h-14,15,dim);
  }
  shape(936,122,316,434,"#10242d");
  if(index===5&&teaching.pulmonary)pulmonaryPanel(teaching.pulmonary,route);
  else if(thermal)bloodPressurePanel(thermal,state.altitudeFt);
  else if(index===3)studyPanel(progress);
  else if(index===2){
    if(!teaching.bubble)throw new Error("The tissue chapter requires a single-seed model state.");
    if(progress<.5)nucleusPanel(teaching.bubble,state.pressureKpa);
    else shrinkagePanel((progress-.5)*2);
  }
  else {
  type("EXPOSURE MODEL",958,152,15,teal,650,true);
  type("Direct body exposure",958,181,22,ink,600);
  type("Pressure altitude",958,222,15,dim,500);
  type(Math.round(state.altitudeFt).toLocaleString("en-US")+" ft",958,259,34,ink,650);
  type("Ambient absolute pressure",958,288,15,dim);
  type(state.pressureKpa.toFixed(3)+" kPa",958,314,24,ink,550,true);
  const label=index===0?"Fixed-gas volume / initial":"Tissue nitrogen tension";
  const value=index===0?state.boyleVolumeRatio.toFixed(3)+" ×":state.tissueN2Kpa.toFixed(3)+" kPa";
  type(label,958,347,15,dim);type(value,958,373,24,ink,550,true);
  shape(958,393,272,1,"#36505a");type("AMBIENT PRESSURE",958,422,14,dim,500,true);pressureGraph(t);
  type("Exposure clock",958,516,15,dim);
  type((minute*60).toFixed(1)+" s",958,540,19,ink,550,true);
  type("Fixed gas V/V₀",1092,516,15,dim);
  type(state.boyleVolumeRatio.toFixed(2)+" ×",1092,540,18,ink,550,true);
  }
  const colors=index===5?["#dc7171",teal,lilac,amber]:index===8?[amber,teal]:[teal,amber,lilac];
  const names=index===5?["Red cell","Free gas","Molecular N₂","Outflow gas"]:index===8?["37 °C reference","Cooling sensitivity"]:["Venous / nitrogen gas","Gas on arterial side","Water vapor"];
  const positions=index===5?[30,183,340,555]:[30,298,547];
  for(let i=0;i<names.length;i++){ctx.strokeStyle=colors[i];ctx.lineWidth=2;ctx.beginPath();ctx.arc(positions[i]+6,582,5,0,Math.PI*2);ctx.stroke();type(names[i],positions[i]+20,588,16,dim);}
  const scope=index===2&&progress>=.5?"ASCENT AT LEFT  /  OXYGEN HOLD AT RIGHT":index===3?"SIMULATED FLOW  /  OBSERVED STUDY AT RIGHT":
    index===4||index===5?"TYPE I AND II CAN PRESENT INDEPENDENTLY":"HYPOTHETICAL CASE  /  CLINICAL ODDS UNSCORED";
  type(index===5?"SCHEMATIC SEEDS   /   FIXED LOCAL EXPOSURE":index===8?"EXPOSED WHOLE BLOOD   /   SHARED TRACE":scope,823,587,14,dim,500,true);
  shape(28,603,1224,1,"#35484d");
  const cueChapter=lungFocus?lungScript[shot]:ch;
  wrap(cueChapter.cues[Math.min(cueChapter.cues.length-1,Math.floor((lungFocus?shotProgress:progress)*cueChapter.cues.length))],30,637,1220);
  const refs=["IUPAC Gold Book · NASA Glenn · NASA/TP-2020-220529","NASA/TP-2020-220529 · theoretical 360-minute nitrogen compartment","Spherical nitrogen nucleus · Fick diffusion, ideal gas and Young–Laplace pressure · assumed exchange volume",dopplerStudy.citation+"  Independent study clock; first detection at a scheduled check.","Thomas & Williams, Radiology (1945) · DOI 10.1148/44.3.259","Balldin et al. (2002) · NASA NTRS 20040088016","Pilmanis et al. (1996) · PMID 8908349 · route inferred conditionally","Jersey et al. (2011) · PMID 21748904 · altitude neurological DCS","NISTIR 5078, table 1 · Grollman (1928) · NASA-CR-114382, appendix B"];
  type(index===5?"Rößler et al. · adult lung, Fig. 6 · CC BY 4.0    /    Pilmanis et al. · altitude echocardiography    /    assumed local flow":refs[index],30,682,13,dim,450);
  const bars=lungFocus?lungScript.length:9,active=lungFocus?shot:index,step=1233/bars;
  for(let i=0;i<bars;i++){const sx=28+i*step;shape(sx,691,step-11,3,"#29424b");shape(sx,691,(step-11)*(i<active?1:i===active?(lungFocus?shotProgress:progress):0),3,i<active?"#4e827c":teal);}
  type("Author: Dr Diego Malpica - Aerospace Medicine",28,713,14,"#c3d2cf",550);
  return output.toDataURL("image/jpeg",.9).split(",")[1];
}
function diagnostics(){
  const canvas=host.querySelector("canvas")!;
  const gl=canvas.getContext("webgl2")!,info=gl.getExtension("WEBGL_debug_renderer_info");
  return {gpu:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),width:output.width,height:output.height};
}
Object.assign(window,{film:{frame,diagnostics}});

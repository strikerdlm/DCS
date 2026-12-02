import type { PulmonaryState } from "../model/pulmonary";

// Registered to alveolar-interface.webp. Points on each path traverse plasma,
// endothelium, septum, epithelium and finally the air above the cut surface.
const sections = [
  { x: .46, plasma: .690, air: .420 },
  { x: .54, plasma: .625, air: .405 },
  { x: .65, plasma: .575, air: .370 },
];
export function paintAlveolarWindow(ctx: CanvasRenderingContext2D, plate: HTMLImageElement,
  state: PulmonaryState, x: number, y: number, width: number, height: number) {
  if (!plate.complete || !plate.naturalWidth) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath(); ctx.rect(0,0,width,height); ctx.clip();
  ctx.drawImage(plate,0,0,width,height);
  const flux=state.bloodToAlveolusPmolPerSec;
  if (flux !== null && Math.abs(flux)>1e-9) {
    const sign=Math.sign(flux);
    for (const [lane,section] of sections.entries()) {
      for(let particle=0;particle<2;particle++){
        const phase=(state.perfusionSec*.75+lane*.31+particle*.5)%1;
        const progress=sign>0?phase:1-phase;
        const jitter=Math.sin(phase*16+lane*4+particle)*.008;
        const px=(section.x+jitter)*width;
        const py=(section.plasma+(section.air-section.plasma)*progress)*height;
        const size=Math.max(1.8,width*.007);
        const angle=phase*5+lane;
        ctx.globalAlpha=Math.min(1,.22+6*Math.min(phase,1-phase));
        for(let atom=0;atom<2;atom++){
          ctx.fillStyle=atom?"#f4dcff":"#aa7cde";
          ctx.beginPath();ctx.arc(px+Math.cos(angle)*size*atom*1.38,py+Math.sin(angle)*size*atom*1.38,size,0,2*Math.PI);ctx.fill();
        }
      }
    }
  }
  ctx.globalAlpha=1;
  const grad=ctx.createLinearGradient(0,height*.70,0,height);
  grad.addColorStop(0,"rgba(8,19,26,0)");grad.addColorStop(1,"rgba(8,19,26,.92)");
  ctx.fillStyle=grad;ctx.fillRect(0,height*.7,width,height*.3);
  const font=Math.max(11,Math.round(width*.046));
  ctx.font="600 "+font+"px 'DM Sans Variable', sans-serif";ctx.fillStyle="#f1f3f3";
  ctx.fillText("Alveolar air",width*.042,height*.15);
  ctx.fillText("Plasma",width*.042,height*.92);
  ctx.textAlign="right";ctx.fillStyle="#ecd7ff";
  ctx.fillText(flux===null?"Exchange unavailable":Math.abs(flux)<1e-9?"Net N₂ flux ≈ 0":flux>0?"N₂  ·  blood → air":"N₂  ·  air → blood",width*.96,height*.92);
  ctx.restore();
}

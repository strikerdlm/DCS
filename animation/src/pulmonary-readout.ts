import type { PulmonaryState } from "../model/pulmonary";
import { paintAlveolarWindow } from "./alveolar-window";

export const pulmonaryReadout = `
  <section class="pulmonary-readout" id="lung-panel" aria-labelledby="lung-heading" hidden>
    <div class="lung-intro"><h2 id="lung-heading">Across the alveolar wall</h2>
      <p id="lung-context"></p><button class="text-btn" id="inspect-lung">Inspect the capillary bed →</button></div>
    <canvas class="lung-window" id="lung-window" width="480" height="270" aria-label="Alveolar wall cutaway with molecular tracers following net nitrogen exchange"></canvas><dl class="lung-values">
      <div><dt>Mean capillary N₂ tension</dt><dd id="lung-blood"></dd></div>
      <div><dt>Alveolar N₂ pressure</dt><dd id="lung-air"></dd></div>
      <div><dt>Net N₂ transfer</dt><dd id="lung-flux"></dd></div>
      <div><dt>Local perfusion clock</dt><dd id="lung-clock"></dd></div>
    </dl><div class="lung-fates"><div><strong>Illustrative seeds</strong><span id="lung-fates"></span></div>
      <div><strong>Current intravascular radii</strong><span id="lung-radii"></span></div></div>
    <div class="lung-key"><span><i class="lg-cell"></i>Red cell</span>
      <span><i class="lg-bubble"></i>Intravascular gas</span><span><i class="lg-molecule"></i>Dissolved N₂ tracer</span>
      <span><i class="lg-out"></i>Gas in pulmonary venous outflow</span></div>
  </section>`;

let plate: HTMLImageElement | undefined;
let mostRecent: PulmonaryState | undefined;
function drawWall() {
  const ctx=document.querySelector<HTMLCanvasElement>("#lung-window")?.getContext("2d");
  if(ctx&&plate&&mostRecent)paintAlveolarWindow(ctx,plate,mostRecent,0,0,ctx.canvas.width,ctx.canvas.height);
}
export function updatePulmonaryReadout(state: PulmonaryState | undefined, altitude: number) {
  const el = (id: string) => document.getElementById(id)!;
  el("lung-panel").hidden = !state;
  if (!state) return;
  mostRecent=state;
  if (!plate) {
    plate=new Image();plate.onload=drawWall;
    plate.src=import.meta.env.BASE_URL+"plates/alveolar-interface.webp";
  }
  drawWall();
  const pressure = (value: number | null) => value === null ? "—" : value.toFixed(2) + " kPa";
  const flux = state.bloodToAlveolusPmolPerSec;
  const direction = flux === null || Math.abs(flux) < 1e-9 ? "At equilibrium" : flux > 0 ? "Blood → air" : "Air → blood";
  el("lung-context").textContent = state.available ?
    `Local pass at ${Math.round(altitude).toLocaleString("en-US")} ft and ${state.ambientKpa.toFixed(2)} kPa. Ordinary-channel transit is set to ${state.capillaryTransitSec.toFixed(2)} s.` :
    (state.reason ?? "Pulmonary exchange is unavailable at this pressure.");
  el("lung-blood").textContent = pressure(state.bloodN2Kpa);
  el("lung-air").textContent = pressure(state.alveolarN2Kpa);
  el("lung-flux").textContent = flux === null ? "—" : direction + " · " + Number(Math.abs(flux).toPrecision(3)) + " pmol/s";
  el("lung-clock").textContent = state.available ? state.perfusionSec.toFixed(2) + " s" : "—";
  const active=state.tracers.filter(t=>t.status==="approaching"||t.status==="transiting"||t.status==="retained");
  const radii=active.map(t=>t.radiusUm);
  const total=state.tracers.filter(t=>t.status!=="waiting").length;
  const count=(status:string)=>state.tracers.filter(t=>t.status===status).length;
  el("lung-fates").textContent=state.available ?
    `${total} entered · ${count("retained")} held · ${count("dissolved")} dissolved · ${count("passed")} passed` : "—";
  el("lung-radii").textContent=radii.length ? `${Math.min(...radii).toFixed(1)}–${Math.max(...radii).toFixed(1)} μm` : "—";
}

import "@fontsource-variable/dm-sans/wght.css";
import "./style.css";
import { chapters, sources, type SourceKey } from "./chapters";
import { chapterSeconds as perChapter, tourSeconds as tourLength, partAt, linkedMinute, extremeAscentMinute, teachingFrame, guidedLungMinute, lungChapter, lungZoomStart } from "./tour";
import { pulmonaryReadout, updatePulmonaryReadout } from "./pulmonary-readout";
import type { PulmonaryRoute } from "../model/pulmonary";
import { createStudyReplay } from "./study-replay";
import { createDataExplorer, authorCredit } from "./data-explorer";
import { bloodThermalForExposure, bloodWaterActivity, vesselGaugeKpa, terminalBloodPressureSensitivity } from "../model/armstrong";
import { groupContextFor } from "../model/groups";
import { seedBubbleAt } from "../model/bubble";
import { icon, logo } from "./icons";
import {
  profiles,
  stateAt,
  endpointsAt,
  type ModelState,
} from "../model/index";
import type { JourneyScene, ArterialRoute } from "./scene";

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const base = import.meta.env.BASE_URL;
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const clock = (s: number) =>
  Math.floor(s / 60)
    .toString()
    .padStart(2, "0") +
  ":" +
  Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
const num = (n: number) => String(n).padStart(2, "0");
const picture = (id: string) => base + "plates/" + id + ".webp";
const phaseNames: Record<string, string> = {
  prebreathe: "Oxygen prebreathe",
  ascent: "Ascent",
  plateau: "At altitude",
};
const assetCredit = base + "meshes/CREDITS.txt";
const thermalPlate = "armstrong-thermal-";
const conditions = ["warm","cool"] as const;
const conditionTitle = {warm:"Warm reference",cool:"Cooling sample"};
const marginText = (kpa:number) => (kpa >= 0 ? "+" : "−") + Math.abs(kpa).toFixed(4) + " kPa";
const crossSections = conditions.map(id => `<div class="thermal-section" data-condition="${id}"><span>${conditionTitle[id]}</span>
  <svg viewBox="0 0 240 110" role="img" aria-label="${conditionTitle[id]} surface cross section"><path class="section-grid" d="M12 31H228M12 49H228M12 67H228"/><text class="section-tick" x="14" y="27">0.5 mm</text><path class="blood-fluid" id="${id}-section-fill"/><path class="blood-surface" id="${id}-section-line"/><path class="sample-holder" d="M10 22V85Q10 94 19 94H221Q230 94 230 85V22"/><g class="section-tick"><text x="11" y="106">−7.5</text><text x="120" y="106" text-anchor="middle">0</text><text x="229" y="106" text-anchor="end">+7.5 mm</text></g></svg></div>`).join("");

const terminalSensitivity = terminalBloodPressureSensitivity();
const signedPa = (n: number, digits: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + Math.abs(n).toFixed(digits);
const terminalSensitivityCard = `<details id="terminal-pressure-sensitivity">
  <summary>Terminal pressure sensitivity</summary>
  <table>
    <caption>Modeled terminal margins in Pa (vapor reference minus sample pressure)</caption>
    <thead><tr><th scope="col">Shared shift (Pa)</th><th scope="col">Warm (37.00 °C)</th><th scope="col">Cool (36.75 °C)</th></tr></thead>
    <tbody>${terminalSensitivity.rows.map(r => `<tr><th scope="row">${signedPa(r.shiftPa, 0)}</th><td>${signedPa(r.warmPa, 2)}</td><td>${signedPa(r.coolPa, 2)}</td></tr>`).join("")}</tbody>
  </table>
  <p>For the two exposed samples, the margins have opposite signs strictly between
    ${terminalSensitivity.lowerKpa.toFixed(5)} and ${terminalSensitivity.upperKpa.toFixed(5)} kPa
    (span: ${((terminalSensitivity.upperKpa - terminalSensitivity.lowerKpa) * 1000).toFixed(1)} Pa).
    One sample is at equilibrium at each endpoint. This fixed teaching comparison holds both temperatures
    and water activity constant. It describes exposed-sample equilibrium under these assumptions.</p>
</details>`;

const thermalSummary = conditions.map(id => `<div class="thermal-result" data-condition="${id}"><h4><i></i>${conditionTitle[id]}</h4><strong id="${id}-temp"></strong><span id="${id}-margin"></span><small id="${id}-gate"></small></div>`).join("");

$("app").innerHTML = `
 <a class="skip" href="#workspace">Skip to simulation</a>
 <header class="top"><div class="top-inner">
   <a class="brand" href="#workspace" aria-label="Strata simulator">${logo}<span>Strata</span></a>
   <div class="brand-rule"></div><span class="brand-domain">Physiology atlas</span>
   <nav aria-label="Atlas navigation"><a href="#workspace" class="active" id="nav-sim">Simulator</a><a href="#index" id="nav-index">Chapter index</a><button id="nav-refs">References</button></nav>
   <button class="guide" id="guide" aria-label="Viewer guide">${icon("book", 16)}<span>Viewer guide</span></button>
 </div></header>
 <main id="workspace">
   <section class="intro"><div><div class="kicker"><span class="dash"></span>Aerospace medicine</div>
   <h1>Altitude decompression</h1><p>Follow nitrogen through the circulation and exposed water to the Armstrong line at 63,000 ft.</p></div>
   <div class="intro-actions"><button class="film-action" id="watch-film">${icon("play", 14)} Watch film <small>01:48</small></button><label class="profile-choice"><span>Exposure profile</span><span class="select-wrap">${icon("sliders", 16)}<select id="profile" aria-label="Exposure profile"><option value="2" selected>Extreme decompression · 63,000 ft</option><option value="0">NASA chamber · 6.0 psia</option><option value="3">NASA Table 5 · 6.5 psia</option><option value="4">NASA oxygen · 4.3 psia</option><option value="1">Aviation training · 25,000 ft</option></select>${icon("chevron", 14)}</span></label></div></section>
   <div class="dashboard">
    <section class="viewer" id="viewer" aria-label="Animation viewer">
     <div class="picture" id="picture">
       <div class="plate" id="plate"><img id="plate-img" src="${picture("molecular")}" alt=""><div class="shade"></div>
         <div id="thermal-cross" class="thermal-cross" hidden><div>${crossSections}</div><small id="thermal-section-note">Live surface profiles · illustrative relief</small></div>
         <div id="landmark" class="landmark"><i></i><span></span></div></div>
       <div id="three" hidden></div>
       <div class="frame-top"><span class="scene-id"><i></i>Scene <strong id="scene-no">01 / ${num(chapters.length)}</strong></span>
         <div class="tools"><button id="labels" class="glass" aria-label="Toggle anatomical labels" aria-pressed="true" title="Anatomical labels">${icon("eye", 17)}</button><button id="fullscreen" class="glass" aria-label="Enter fullscreen" title="Fullscreen">${icon("expand", 17)}</button></div></div>
       <div class="mode-controls" id="extra-controls" hidden><button id="camera" class="glass" title="Reset camera" aria-label="Reset camera">${icon("reset", 15)}</button><select id="route" aria-label="Blood flow pathway" hidden><option value="none">Ordinary filtration</option><option value="fast-capillary" hidden>Faster capillary flow</option><option value="pfo">Intracardiac · PFO</option><option value="transpulmonary">Wider pulmonary connection</option></select></div>
       <a id="study-badge" class="study-badge" href="#study-replay" hidden></a>
       <div id="caption" class="caption"><div class="scale" id="scale"></div><h2 id="chapter-title"></h2><p id="summary"></p></div>
       <div class="view-switch" aria-label="Visualization mode" role="group"><button id="plate-mode" aria-pressed="true">${icon("plate", 14)} Plate</button><button id="three-mode" aria-pressed="false">${icon("cube", 15)} 3D</button></div>
       <p id="render-status" role="status" hidden></p>
     </div>
     <div class="transport"><button class="play" id="play" aria-label="Play 3D tour" title="Play 3D tour">${icon("play", 20)}</button>
       <div class="timeline"><div class="timeline-line"><span id="transport-label">Tour playback</span><span id="tour-time">00:00 <em>/ ${clock(tourLength)}</em></span></div>
       <input id="tour" type="range" min="0" max="${tourLength}" step="0.05" value="0" aria-label="Tour playback position"></div>
       <button id="speed" class="speed" title="Change playback speed">2×</button><span class="transport-divider"></span>
       <button class="step" id="prev" aria-label="Previous chapter" title="Previous chapter">${icon("left")}</button><button class="step" id="next" aria-label="Next chapter" title="Next chapter">${icon("right")}</button>
     </div>
     <section id="thermal-controls" class="thermal-controls" aria-label="Whole-blood temperature comparison" hidden>
       <div class="thermal-tools"><div><h3>The Armstrong line</h3><span id="thermal-protocol"></span></div><button id="thermal-film" type="button">${icon("play",13)} Watch close-up</button><button id="thermal-return" type="button" hidden>Return to tour</button><button id="thermal-replay" type="button">${icon("reset",14)} Replay comparison</button></div>
       <label for="thermal-time" id="thermal-clock-label">Time at 63,000 ft <output for="thermal-time" id="thermal-clock"></output></label><input type="range" id="thermal-time" min="0" max="1" step="0.001" value="0" aria-label="Physical cooling time at 63,000 feet in seconds"></section>
    </section>
    <aside class="readout" aria-label="Model predictions and exposure">
      <div class="panel-heading"><span class="title-icon">${icon("waveform", 20)}</span><h2>Model readout</h2><button id="model-info" class="bare" aria-label="Model details" title="Model details">${icon("info", 17)}</button></div>
      <div class="metrics"><div><span>${icon("mountain", 14)} Altitude <small>ISA</small></span><strong id="alt"></strong> <em>ft</em></div><div><span>${icon("gauge", 14)} Ambient pressure</span><strong id="pressure"></strong> <em>kPa</em></div></div>
      <div class="profile-graph"><div class="graph-heading"><h3>Exposure trace</h3><span class="phase"><i></i><b id="phase"></b></span><button id="expand-plot" class="expand-plot" title="Open the full-screen data explorer" aria-haspopup="dialog" aria-controls="data-explorer">${icon("expand",14)} Expand</button></div>
      <svg id="chart" viewBox="0 0 320 94" role="img" aria-label="Ambient pressure and tissue nitrogen tension versus exposure minutes"></svg><div class="chart-key"><span><i></i>Ambient</span><span><i></i>Tissue N₂</span></div>
      <div class="exposure-line"><label for="exposure">Exposure clock</label><output id="e-time" for="exposure"></output><button class="link-clock" id="relink" title="Link exposure clock to tour" hidden>Relink</button></div>
      <input type="range" id="exposure" min="0" value="0" step="0.01" aria-label="Exposure clock in minutes"><div id="altitude-control" class="altitude-control"><label for="altitude-seek">Inspect ascent altitude</label><span>0–63,000 ft</span><input id="altitude-seek" type="range" min="0" max="63000" step="1" value="0" aria-label="Inspect ascent at pressure altitude in feet"></div></div>
      <div class="tissue-row"><span>Tissue N₂ tension <strong id="tension"></strong></span><span>Tissue ratio <strong id="ratio"></strong></span></div>
      <div class="water-row"><span>Exposed water · 37 °C <strong id="water-state"></strong></span><span>Vapor pressure − ambient <strong id="water-margin"></strong></span></div>
      <div class="blood-comparison" id="blood-comparison" hidden><h3>Exposed whole blood</h3><p>Vapor margin = vapor reference − sample pressure</p><div class="thermal-results">${thermalSummary}</div><svg id="thermal-mini" viewBox="0 0 300 53" role="img" aria-label="Warm and cooling vapor pressure margins over the one-second 63,000-foot plateau"></svg><div class="thermal-values"><span>Shared sample pressure <b id="blood-exposed"></b></span><span>Intact 37 °C vessel <b id="blood-intact"></b></span></div>${terminalSensitivityCard}<button id="thermal-traces" class="outcome-link">Compare pressure, temperature and margins →</button></div>
      <div class="predictions"><div class="pred-head"><h3>Group predictions</h3><select id="horizon" aria-label="Prediction horizon"><option value="end">At profile end</option><option value="now">At clock time</option></select></div><div id="outcomes"></div><small id="outcome-note"></small><div id="observed-context" hidden></div><button id="group-method" class="outcome-link">Population and model limits</button></div>
      <div class="seed-readout" id="seed-readout" hidden><span>Example N₂ nucleus <strong id="seed-phase"></strong></span><span>Radius <strong id="seed-radius"></strong></span></div>
      <details class="gas"><summary>Gas-law readout</summary><dl id="gas-values"></dl></details>
    </aside>
   </div>
   <section id="study-replay" class="study-replay" aria-label="Published serial Doppler observations" hidden></section>
   ${pulmonaryReadout}
   <section class="chapter-index" id="index"><div class="index-head"><div class="index-title"><span class="index-icon">${icon("layers", 20)}</span><h2>Chapter index</h2><span class="index-count">${num(chapters.length)}</span></div><span class="index-hint">Molecule to Armstrong line ${icon("arrow", 16)}</span></div>
    <div id="chapter-list" class="chapter-list" role="group" aria-label="Select chapter"></div></section>
   <section class="field"><div class="field-title"><div class="kicker"><span class="dash"></span>Mechanism notes</div><h2 id="notes-title"></h2></div><div><p id="note-mech"></p><p id="note-bound"></p><button id="chapter-refs" class="text-btn">Chapter references ${icon("arrow", 15)}</button></div></section>
   <footer><span>${logo}Strata <em>/</em> Physiology atlas</span><span class="author-credit">${authorCredit}</span><button id="methods">Model methods &amp; credits ${icon("out", 13)}</button></footer>
 </main>
 <div id="explorer-host"></div>
 <dialog id="dialog"><div class="dialog-head"><span class="kicker"><span class="dash"></span>Strata atlas</span><button id="close" class="bare" aria-label="Close dialog">${icon("x", 19)}</button></div><div id="dialog-content"></div></dialog>`;

const updateStudy = createStudyReplay($("study-replay"), $("study-badge"));
const chapterList = $("chapter-list");
chapterList.innerHTML = chapters.map(
    (c, i) =>
      `<button class="chapter" data-index="${i}" aria-label="Chapter ${i + 1}, ${c.name}"><span class="thumb"><img src="${picture(c.plate ?? c.id)}" alt="" loading="lazy"><span>${num(i + 1)}</span></span><b>${c.short}</b></button>`,
  ).join("");
const tourSlider = $<HTMLInputElement>("tour"),
  exposureSlider = $<HTMLInputElement>("exposure");
let profile = profiles[2],
  time = 0,
  index = -1,
  speed = 2,
  playing = false,
  linked = true,
  exposure = 0,
  labels = true;
let scene: JourneyScene | undefined,
  mode: "plate" | "three" = "plate",
  modeRevision = 0,
  lastModeChoice = false;
let statusTimer = 0;
const comparisonDuration = 18;
let comparison:{seconds:number;lastAscentMin:number;rate:number;returnTo:{time:number;exposure:number;linked:boolean}}|undefined;
const dialog = $<HTMLDialogElement>("dialog");
const explorer=createDataExplorer($("explorer-host"),{
  read:()=>({profile,exposure,chapter:index,route:$<HTMLSelectElement>("route").value as PulmonaryRoute,
    lungMinute:linked?guidedLungMinute(profile):exposure,
    local:index===lungChapter?Math.min(8,Math.max(0,(partAt(time).progress-lungZoomStart)/.68*8)):0,
    arm:$<HTMLSelectElement>("rest-group").value,visit:Number($<HTMLInputElement>("study-visit").value)*15}),
  pause:()=>setPlaying(false),
  selectProfile:i=>{const control=$<HTMLSelectElement>("profile");control.value=String(i);control.dispatchEvent(new Event("change"));},
  seekExposure:minute=>{leaveComparison();linked=false;exposure=minute;update();},
  study:(arm,minute)=>{
    const select=$<HTMLSelectElement>("rest-group"),slider=$<HTMLInputElement>("study-visit");
    select.value=arm;select.dispatchEvent(new Event("change"));slider.value=String(minute/15);slider.dispatchEvent(new Event("input"));
  },
  lung:(route,seconds)=>{
    if(index!==lungChapter||route==="pfo")return;
    $<HTMLSelectElement>("route").value=route;scene?.setArterialRoute(macroRoute());
    seek((lungChapter+lungZoomStart+.68*seconds/8)*perChapter);
  },
});
$("expand-plot").onclick=()=>explorer.open();
$("thermal-traces").onclick=()=>explorer.open();
function showDialog(content: string) {
  $("dialog-content").innerHTML = content;
  if (!dialog.open) dialog.showModal();
}
function refList(keys: SourceKey[]) {
  return (
    '<ul class="ref-list">' +
    keys
      .map((k) => {
        const [name, detail, url] = sources[k];
        return `<li><a href="${url}" target="_blank" rel="noreferrer"><b>${name}</b>${icon("out", 14)}</a><small>${detail}</small></li>`;
      })
      .join("") +
    "</ul>"
  );
}
function showRefs(keys: SourceKey[], title: string) {
  showDialog("<h2>" + title + "</h2>" + refList(keys));
}
function note(message: string) {
  window.clearTimeout(statusTimer);
  $("render-status").innerText = message;
  $("render-status").hidden = !message;
  if (message)
    statusTimer = window.setTimeout(() => {
      $("render-status").hidden = true;
    }, 7000);
}
async function setMode(next: "plate" | "three") {
  mode = next;
  const revision = ++modeRevision;
  if (next === "three" && !scene) {
    note("Loading interactive geometry…");
    try {
      const { createJourneyScene } = await import("./scene");
      if (revision !== modeRevision) return;
      scene = createJourneyScene($("three"), note);
      scene.setLabelsVisible(labels);
      scene.setArterialRoute(macroRoute());
      note("");
    } catch {
      if (revision !== modeRevision) return;
      note(
        "3D rendering is unavailable in this browser. The illustrated tour is active.",
      );
      mode = "plate";
    }
  }
  if (revision !== modeRevision) return;
  const active = mode === "three";
  $("three").hidden = !active;
  $("plate").hidden = active;
  $("extra-controls").hidden = !active;
  $("picture").classList.toggle("interactive", active);
  $("plate-mode").setAttribute("aria-pressed", String(!active));
  $("three-mode").setAttribute("aria-pressed", String(active));
  scene?.setVisible(active);
  if (!active && index === 8) loadSurfaceSection();
  update();
}
const buttonsList = Array.from(
  chapterList.querySelectorAll<HTMLButtonElement>("button"),
);
function setChapter(next: number) {
  index = next;
  const c = chapters[index];
  const photo = $<HTMLImageElement>("plate-img");
  delete photo.dataset.closeup;
  delete photo.dataset.thermalState;
  $("thermal-cross").hidden=true;
  photo.hidden=false;
  photo.src = picture(c.plate ?? c.id);
  photo.alt = c.id === "neural" ? "Mid-sagittal brain on the left with pons, medulla and cerebellum. A separate anterior spinal cord at a smaller scale is on the right." : c.name + " — generated anatomical illustration";
  photo.classList.toggle("whole", c.id === "venous" || c.id === "neural" || next === 8);
  $("scene-no").textContent = num(index + 1) + " / " + num(chapters.length);
  $("scale").textContent =
    c.scale + ([4, 5, 7].includes(index) ? " · Possible presentation" : "");
  $("chapter-title").textContent = c.name;
  $("summary").textContent = c.subtitle;
  $("notes-title").textContent = c.name;
  $("note-mech").textContent = c.mechanism;
  $("note-bound").textContent = c.boundary;
  const mark = $("landmark");
  mark.querySelector("span")!.textContent = c.callout;
  const choice = $<HTMLSelectElement>("route");
  choice.hidden = ![lungChapter,6,7].includes(index);
  choice.querySelector<HTMLOptionElement>('[value="pfo"]')!.hidden = index === lungChapter;
  choice.querySelector<HTMLOptionElement>('[value="fast-capillary"]')!.hidden = index !== lungChapter;
  if ((index === lungChapter && choice.value === "pfo") || (index !== lungChapter && choice.value === "fast-capillary")) {
    choice.value = "none";
    scene?.setArterialRoute("none");
  }
  $("seed-readout").hidden = ![1,2,4].includes(index);
  $("blood-comparison").hidden = index!==8;
  $("thermal-controls").hidden = index!==8;
  $("viewer").classList.toggle("thermal-view",index===8);
  $("landmark").hidden=!labels||index===8;
  if(index===8) loadSurfaceSection();
  buttonsList.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === index)),
  );
  $<HTMLButtonElement>("prev").disabled = index === 0;
  $<HTMLButtonElement>("next").disabled = index === chapters.length - 1;
}
const graphStart = () => profile.id === "extreme_63000" ? profile.ascentStartMin : 0;
const graphX = (t: number) => 24 + 288 * Math.max(0, t - graphStart()) / (profile.totalMin - graphStart()),
  graphY = (v: number) => 74 - v * 0.59;
function drawGraph() {
  const start = graphStart(), span = profile.totalMin - start;
  const extreme = profile.id === "extreme_63000";
  const points = [
    ...new Set([
      ...Array.from({ length: 101 }, (_, i) => start + (span * i) / 100),
      ...profile.segments.map((s) => s.endMin),
    ]),
  ].filter(t => t >= start).sort((a, b) => a - b);
  const path = (k: "pressureKpa" | "tissueN2Kpa") =>
    points
      .map(
        (t, i) =>
          (i ? "L" : "M") +
          graphX(t).toFixed(2) +
          " " +
          graphY(stateAt(profile, t)[k]).toFixed(2),
      )
      .join(" ");
  const pressure = path("pressureKpa"),
    tissue = path("tissueN2Kpa");
  $("chart").innerHTML =
    `<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#76bb9f" stop-opacity=".26"/><stop offset="1" stop-color="#76bb9f" stop-opacity=".025"/></linearGradient></defs>
   <g class="gridline">${[25, 50, 75, 100].map((v) => `<path d="M24 ${graphY(v)}H312"/>`).join("")}</g>
   <g class="axis"><text x="0" y="9">kPa</text>${[50, 100].map((v) => `<text x="0" y="${graphY(v) + 3}">${v}</text>`).join("")}<text x="24" y="91">0</text><text x="168" y="91" text-anchor="middle">${extreme ? "30" : Number((span / 2).toFixed(1))}</text><text x="312" y="91" text-anchor="end">${extreme ? "60 s after drop begins" : span + " min"}</text></g>
   <path d="${pressure} L312 74 H24 Z" fill="url(#area)"/><path d="${pressure}" fill="none" stroke="#328266" stroke-width="2.4"/><path d="${tissue}" fill="none" stroke="#ba8052" stroke-width="1.9" stroke-dasharray="4 3"/><path id="cursor" stroke="#778b81" stroke-dasharray="2 3"/><circle id="marker" r="3.7" fill="#286d54" stroke="#fff" stroke-width="1.6"/>`;
  $("chart").setAttribute("aria-label", extreme ? "Absolute ambient pressure and tissue nitrogen tension in the 60 seconds from the start of decompression" : "Absolute ambient pressure and tissue nitrogen tension versus exposure minutes");
  $("altitude-control").hidden = !extreme;
  exposureSlider.step = extreme ? "0.0001" : "0.01";
  exposureSlider.max = String(profile.totalMin);
}
function range(el: HTMLInputElement, percent: number) {
  el.style.setProperty("--progress", Math.min(100, Math.max(0, percent)) + "%");
}
let lastPredKey = "";
function predictions() {
  const full = $<HTMLSelectElement>("horizon").value === "end";
  const key = [
    profile.id,
    full,
    Math.floor(exposure),
    exposure === profile.totalMin,
  ].join("|");
  if (key === lastPredKey) return;
  lastPredKey = key;
  const clinical = full ? profile.endpoints : endpointsAt(profile, exposure);
  const rows = [...clinical, profile.arterialGas];
  $("outcomes").innerHTML = rows
    .map(
      (e, i) =>
        `<div class="outcome"><span><i class="dot d${i}"></i>${["Symptomatic DCS", "Any Doppler VGE", "Grade IV VGE", "Arterial gas embolism"][i]}</span><b title="${e.probability === null ? e.reason : e.modelId}">${e.probability === null ? "Unavailable" : (e.probability * 100).toFixed(1) + "%"}</b></div>`,
    )
    .join("");
  const group = groupContextFor(profile.id);
  const available = clinical.find(e => e.probability !== null);
  $("outcome-note").textContent = group.forecast === "outside-domain"
    ? group.reason
    : available ? available.window + " · NASA chamber group." : "Choose a supported plateau time or the profile-end horizon.";
  const observed = $("observed-context");
  observed.hidden = !group.observations.length;
  observed.innerHTML = group.observations.map(o => `<span>Observed · JSC refresher trainees</span><b>${o.numerator} / ${o.denominator} ${o.unit}</b><small>Symptomatic DCS in a different 25,000-ft training protocol.</small>`).join("");

}
function gasValues(s: ModelState) {
  const values = [
    ["Henry · dissolved C/C₀", s.henryFraction.toFixed(4)],
    ["Boyle · ideal V/V₀", s.boyleVolumeRatio.toFixed(4)],
    ["Ideal spherical r/r₀", s.boyleRadiusRatio.toFixed(4)],
    ["Tissue N₂ − ambient", s.excessKpa.toFixed(2) + " kPa"],
    ["Pure water vapor pressure · 37 °C", s.waterVaporKpa.toFixed(4) + " kPa"],
    ["Water threshold · ISA", number.format(s.waterThresholdAltitudeFt) + " ft"],
    ["Inspired N₂ · dry gas", s.inspiredN2Kpa.toFixed(2) + " kPa"],
  ];
  const bubble = seedBubbleAt(profile, exposure);
  const format = (v: number | null, unit: string) => v === null ? "No free interface" : v.toFixed(3) + " " + unit;
  values.push(
    ["Example seed · radius", bubble.radiusUm.toFixed(2) + " μm"],
    ["Curvature overpressure · 2γ/r", format(bubble.laplaceKpa, "kPa")],
    ["N₂ diffusion driving pressure", format(bubble.gradientKpa, "kPa")],
    ["Diffusive radial speed", format(bubble.diffusionUmPerSec, "μm/s")],
    ["Pressure-driven radial speed", format(bubble.pressureUmPerSec, "μm/s")],
  );
  return values
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join("");
}
$("gas-values").parentElement!.addEventListener("toggle", () =>
  telemetry(stateAt(profile, exposure)),
);
function telemetry(s: ModelState) {
  $("alt").textContent = number.format(s.altitudeFt);
  $("pressure").textContent = s.pressureKpa.toFixed(profile.id === "extreme_63000" ? 3 : 1);
  $("tension").textContent = s.tissueN2Kpa.toFixed(1) + " kPa";
  $("ratio").textContent = s.tissueRatio.toFixed(2);
  $("phase").textContent = phaseNames[s.phase];
  const extreme = profile.id === "extreme_63000";
  const deciseconds = Math.round(s.elapsedMin * 600);
  $("e-time").textContent = extreme ? clock(deciseconds / 10) + "." + (deciseconds % 10) : s.elapsedMin.toFixed(1) + " min";
  const altitudeInput = $<HTMLInputElement>("altitude-seek");
  if (extreme) {
    altitudeInput.value = String(Math.round(s.altitudeFt));
    range(altitudeInput, 100 * s.altitudeFt / 63000);
  }
  $("water-state").textContent = s.ebullismPossible ? "Vapor formation possible" : "Below boiling temperature";
  $("water-state").classList.toggle("active-water", s.ebullismPossible);
  $("water-margin").textContent = (s.waterVaporExcessKpa >= 0 ? "+" : "−") + Math.abs(s.waterVaporExcessKpa).toFixed(3) + " kPa";
  if(index===8) updateThermal(s);
  if ($("gas-values").parentElement?.hasAttribute("open"))
    $("gas-values").innerHTML = gasValues(s);
  $("relink").hidden = linked||Boolean(comparison);
  exposureSlider.value = String(exposure);
  range(exposureSlider, (100 * exposure) / profile.totalMin);
  const x = graphX(exposure).toFixed(2);
  $("cursor").setAttribute("d", `M${x} 9 V75`);
  $("marker").setAttribute("cx", x);
  $("marker").setAttribute("cy", String(graphY(s.pressureKpa)));
  if (!$("seed-readout").hidden) {
    const bubble = seedBubbleAt(profile, exposure);
    $("seed-radius").textContent = bubble.radiusUm.toFixed(2) + " μm";
    $("seed-phase").textContent = bubble.phase === "sheltered" ? "Sheltered seed" : bubble.phase[0].toUpperCase() + bubble.phase.slice(1);
  }
  predictions();
}
function updateThermal(s: ModelState) {
  const b = bloodThermalForExposure(profile, s);
  const extreme = profile.id === "extreme_63000";
  const sec = Math.min(1, Math.max(0, b.secondsSinceArrival));
  const mini = $("thermal-mini");
  mini.toggleAttribute("hidden", !extreme);
  if (extreme) {
    if (!mini.hasChildNodes()) {
      const curves = conditions
        .map((id) => {
          const points = Array.from({ length: 21 }, (_, i) => {
            const t =
              profile.arrivalMin +
              (i / 20) * (profile.totalMin - profile.arrivalMin);
            const margin = bloodThermalForExposure(
              profile,
              stateAt(profile, t),
            )[id].marginKpa;
            return (
              (i === 0 ? "M" : "L") +
              (12 + (276 * i) / 20).toFixed(2) +
              " " +
              (20 - margin * 320).toFixed(3)
            );
          }).join(" ");
          return `<path data-condition="${id}" d="${points}"/>`;
        })
        .join("");
      mini.innerHTML = `<path class="thermal-zero" d="M12 20H288"/>${curves}<line id="thermal-marker" y1="3" y2="37"/><text x="12" y="50">0 s</text><text x="288" y="50" text-anchor="end">1 s at 63,000 ft</text>`;
    }
    const marker = $("thermal-marker");
    marker.style.display = b.secondsSinceArrival >= -1e-9 ? "" : "none";
    marker.setAttribute("x1", String(12 + 276 * sec));
    marker.setAttribute("x2", String(12 + 276 * sec));
  }
  const clockInput = $<HTMLInputElement>("thermal-time");
  clockInput.value = String(sec);
  range(clockInput, sec * 100);
  clockInput.hidden =
    $("thermal-clock-label").hidden =
    $("thermal-replay").hidden =
      !extreme;
  $("thermal-clock").textContent =
    b.secondsSinceArrival < 0
      ? "Before arrival"
      : sec.toFixed(3) + " / 1.000 s";
  $("thermal-return").hidden = !comparison;
  $("thermal-protocol").textContent = comparison
    ? (comparison.seconds < 6
        ? "Ascent from sea level"
        : comparison.seconds < 12
          ? "Final 2,000 ft of ascent"
          : "Cooling at constant pressure") + " · 18-second comparison"
    : extreme
      ? "Prescribed temperature · one physical second at constant pressure"
      : "Both samples held at 37 °C throughout this exposure.";
  $("blood-exposed").textContent = b.sampleKpa.toFixed(4) + " kPa absolute";
  $("blood-intact").textContent =
    b.vesselKpa.toFixed(4) +
    " kPa · " +
    (b.vesselMarginKpa >= 0 ? "vapor condition met" : "above vapor pressure");
  const photo = $<HTMLImageElement>("plate-img");
  const state =
    extreme && sec >= 1 - 1e-8
      ? "endpoint"
      : b.warm.relief === 0 && b.cool.relief === 0
        ? "baseline"
        : "live";
  for (const id of conditions) {
    const surface = b[id];
    $(id + "-temp").textContent = surface.temperatureC.toFixed(3) + " °C";
    $(id + "-margin").textContent = marginText(surface.marginKpa);
    $(id + "-gate").textContent = surface.possible
      ? "Surface vapor possible"
      : "Above vapor pressure";
    if (state === "live" && surfaceSection)
      drawSurfaceProfile(id, surface.relief, surfaceSection);
  }
  if (photo.dataset.thermalState !== state) {
    photo.dataset.thermalState = state;
    photo.hidden = state === "live";
    $("thermal-cross").hidden = !photo.hidden;
    if (state !== "live") {
      photo.src = picture(thermalPlate + state);
      photo.alt =
        state === "endpoint"
          ? "Rendered endpoint at 63,000 feet. The warm sample on the left retains raised surface relief. The cooled sample on the right has returned to baseline."
          : "Rendered baseline. Both exposed whole-blood samples have the same surface geometry.";
    }
  }
  $("landmark").hidden = true;
}
type SurfaceSection = {
  baseline: [number, number][];
  peak: [number, number][];
  verticalExaggeration: number;
};
let surfaceSection: SurfaceSection | undefined;
let surfaceSectionRequest: Promise<void> | undefined;
function loadSurfaceSection() {
  surfaceSectionRequest ??= fetch(base + "meshes/armstrong-blood.json")
    .then(async (response) => {
      if (!response.ok) throw Error("Surface profile unavailable");
      const { section } = (await response.json()) as {
        section: SurfaceSection;
      };
      if (
        !section?.baseline?.length ||
        section.baseline.length !== section.peak.length
      )
        throw Error("Missing mesh section");
      surfaceSection = section;
      $("thermal-section-note").textContent =
        "Live mesh sections · vertical relief ×" +
        section.verticalExaggeration +
        " · 15 mm across";
      if (index === 8) updateThermal(stateAt(profile, exposure));
    })
    .catch(() => {
      surfaceSectionRequest = undefined;
      $("thermal-section-note").textContent =
        "Surface profile unavailable. Current temperature and pressure are shown in the model readout.";
    });
}
function drawSurfaceProfile(
  id: (typeof conditions)[number],
  relief: number,
  section: SurfaceSection,
) {
  const line = section.baseline
    .map(([x, y0], i) => {
      const y = y0 + relief * (section.peak[i][1] - y0);
      return (
        (i === 0 ? "M" : "L") +
        (120 + x * 14.4).toFixed(3) +
        " " +
        (67 - y * 14.4 * section.verticalExaggeration).toFixed(3)
      );
    })
    .join(" ");
  $(id + "-section-line").setAttribute("d", line);
  $(id + "-section-fill").setAttribute(
    "d",
    line + "V85Q228 92 221 92H19Q12 92 12 85Z",
  );
}
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function positionPlate() {
  const image = $<HTMLImageElement>("plate-img");
  const container = $("plate");
  if (index < 0 || container.hidden || !image.naturalWidth) return;
  const width = container.clientWidth, height = container.clientHeight;
  const fit = image.classList.contains("whole") || document.fullscreenElement ? Math.min : Math.max;
  const scale = fit(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = scale * image.naturalWidth, imageHeight = scale * image.naturalHeight;
  const zoom = reducedMotion.matches ? 1 : 1 + (time / perChapter - index) * 0.045;
  const c = chapters[index];
  const close = image.dataset.closeup === "true";
  const anchorX = (width - imageWidth) / 2 + imageWidth * (close ? .56 : c.x / 100);
  const anchorY = (height - imageHeight) * 0.48 + imageHeight * (close ? .51 : c.y / 100);
  const mark = $("landmark");
  mark.style.left = width / 2 + (anchorX - width / 2) * zoom + "px";
  mark.style.top = height / 2 + (anchorY - height / 2) * zoom + "px";
  mark.classList.toggle("leftward", anchorX > width - 140);
  image.style.transform = "scale(" + zoom + ")";
}
new ResizeObserver(positionPlate).observe($("plate"));
$<HTMLImageElement>("plate-img").addEventListener("load", positionPlate);
reducedMotion.addEventListener("change", positionPlate);
function update() {
  const { index: next, progress } = partAt(time);
  updateStudy(next === 3, progress);
  if (next !== index) setChapter(next);
  $("picture").classList.toggle("lung-cutaway",index===lungChapter && progress>=.32);
  if (linked) exposure = linkedMinute(profile, time);
  const s = stateAt(profile, exposure);
  telemetry(s);
  const route = $<HTMLSelectElement>("route").value as PulmonaryRoute;
  const localMinute = linked ? guidedLungMinute(profile) : exposure;
  const frame = (index === lungChapter || (scene && mode === "three"))
    ? teachingFrame(profile, time, exposure, route, localMinute) : undefined;
  updatePulmonaryReadout(frame?.pulmonary, index === lungChapter ? stateAt(profile, localMinute).altitudeFt : 0);
  if (index === lungChapter) {
    const photo = $<HTMLImageElement>("plate-img");
    const close = progress >= .32;
    if (photo.dataset.closeup !== String(close)) {
      photo.dataset.closeup = String(close);
      photo.src = picture(close ? "alveolar-interface" : "pulmonary-atlas");
      photo.alt = close ? "Cutaway of an adult alveolar septum with red blood cells inside a capillary beneath the air surface." : "Heart and lungs with pulmonary vessels.";
      $("landmark").querySelector("span")!.textContent = close ? "Air–blood barrier" : chapters[index].callout;
      $("scale").textContent = close ? "Alveolar septum · capillary scale" : chapters[index].scale;
    }
  }
  const shownTime=comparison?.seconds??time;
  const duration=comparison?comparisonDuration:tourLength;
  tourSlider.max=String(duration);
  tourSlider.value = String(shownTime);
  tourSlider.setAttribute("aria-label",comparison?"Comparison replay position in seconds":"Tour playback position");
  $("transport-label").textContent=comparison?"Comparison playback":"Tour playback";
  $("speed").textContent=(comparison?.rate??speed)+"×";
  updatePlayLabel();
  range(tourSlider, (100 * shownTime) / duration);
  $("tour-time").innerHTML =
    clock(shownTime) + " <em>/ " + clock(duration) + "</em>";
  if (mode === "plate") positionPlate();
  if (scene && mode === "three" && frame) scene.setFrame(frame);
  explorer.refresh();
}
let lastFrame = 0,
  raf = 0;
function tick(t: number) {
  if (!playing) return;
  if (lastFrame) {
    const seconds=Math.min(0.25,(t-lastFrame)/1000);
    if(comparison) setComparisonTime(comparison.seconds+seconds*comparison.rate);
    else time=Math.min(tourLength,time+seconds*speed);
  }
  lastFrame = t;
  update();
  if (time >= tourLength) setPlaying(false);
  else raf = requestAnimationFrame(tick);
}
function setPlaying(on: boolean) {
  playing = on;
  cancelAnimationFrame(raf);
  lastFrame = 0;
  if (on) {
    if (time >= tourLength) {
      if(comparison)setComparisonTime(0);
      else time=0;
    }
    if (!lastModeChoice && mode === "plate") void setMode("three");
    raf = requestAnimationFrame(tick);
  }
  $("play").innerHTML = icon(on ? "pause" : "play", 20);
  updatePlayLabel();
}
function updatePlayLabel(){
  const label = comparison
    ? playing?"Pause comparison":comparison.seconds>=comparisonDuration?"Replay comparison":"Play comparison"
    : playing
    ? "Pause tour"
    : time >= tourLength
      ? "Replay tour"
      : "Play tour";
  $("play").setAttribute("aria-label", label);
  $("play").title = label;
}
function seek(t: number) {
  leaveComparison();
  time = Math.max(0, Math.min(tourLength, t));
  lastFrame = 0;
  update();
}
$("play").onclick = () => setPlaying(!playing);
function leaveComparison() {
  if (!comparison) return;
  comparison = undefined;
  linked = true;
  setPlaying(false);
}
function setComparisonTime(seconds: number) {
  if (!comparison) return;
  const t = Math.max(0, Math.min(comparisonDuration, seconds));
  comparison.seconds = t;
  const boundaries = [
    profile.ascentStartMin,
    comparison.lastAscentMin,
    profile.arrivalMin,
    profile.totalMin,
  ];
  const leg = Math.min(2, Math.floor(t / 6)),
    progress = (t - 6 * leg) / 6;
  exposure =
    boundaries[leg] + progress * (boundaries[leg + 1] - boundaries[leg]);
  linked = false;
  time = (8 + (t <= 12 ? t / 24 : 0.5 + (t - 12) / 12)) * perChapter;
}
$("thermal-replay").onclick = () => {
  const returnTo = comparison?.returnTo ?? { time, exposure, linked };
  comparison = {
    seconds: 0,
    lastAscentMin: extremeAscentMinute(profile, 61000),
    rate: 1,
    returnTo,
  };
  setComparisonTime(0);
  update();
  setPlaying(true);
};
$("thermal-return").onclick = () => {
  if (!comparison) return;
  const resume = comparison.returnTo;
  leaveComparison();
  time = resume.time;
  exposure = resume.exposure;
  linked = resume.linked;
  update();
};
$<HTMLInputElement>("thermal-time").oninput = (event) => {
  setPlaying(false);
  const seconds = Number((event.target as HTMLInputElement).value);
  if (comparison) {
    setComparisonTime(12 + 6 * seconds);
    update();
    return;
  }
  linked = true;
  seek((8.5 + 0.5 * seconds) * perChapter);
};
$("thermal-film").onclick = () => {
  setPlaying(false);
  const film = base + "films/armstrong-thermal";
  showDialog(
    `<h2>Exposed blood at the Armstrong line</h2><video class="atlas-film" controls playsinline preload="metadata" aria-label="Blender animation comparing warm and cooling blood" src="${film}.mp4"><track kind="captions" srclang="en" label="English" src="${film}.vtt"></video><p>Two exposed samples share one absolute pressure. The right-hand sample follows a prescribed temperature change during the 63,000-ft plateau.</p><a class="text-btn" href="${film}.mp4" download>Download close-up ${icon("out", 13)}</a>`,
  );
};
tourSlider.oninput = () => {
  if (comparison) {
    setComparisonTime(+tourSlider.value);
    lastFrame = 0;
    update();
  } else seek(+tourSlider.value);
};
exposureSlider.oninput = () => {
  leaveComparison();
  linked = false;
  exposure = +exposureSlider.value;
  update();
};
$<HTMLInputElement>("altitude-seek").oninput = (event) => {
  leaveComparison();
  linked = false;
  exposure = extremeAscentMinute(profile, Number((event.target as HTMLInputElement).value));
  update();
};
$("relink").onclick = () => {
  leaveComparison();
  linked = true;
  update();
};
$("prev").onclick = () => seek((index - 1) * perChapter);
$("next").onclick = () => seek((index + 1) * perChapter);
buttonsList.forEach((b, i) => (b.onclick = () => {
  seek(i * perChapter);
  if(i===8&&!lastModeChoice&&mode==="plate") void setMode("three");
}));
$("speed").onclick = () => {
  const rates = [0.5, 1, 1.5, 2];
  const nextRate=rates[(rates.indexOf(comparison?.rate??speed) + 1) % rates.length];
  if(comparison)comparison.rate=nextRate;
  else speed=nextRate;
  $("speed").textContent = nextRate + "×";
};
$("plate-mode").onclick = () => {
  lastModeChoice = true;
  void setMode("plate");
};
$("three-mode").onclick = () => {
  lastModeChoice = true;
  void setMode("three");
};
$("labels").onclick = () => {
  labels = !labels;
  $("labels").setAttribute("aria-pressed", String(labels));
  $("landmark").hidden = !labels || index===8;
  if(index===8)updateThermal(stateAt(profile,exposure));
  scene?.setLabelsVisible(labels);
};
$("camera").onclick = () => scene?.resetCamera();
function macroRoute(): ArterialRoute {
  const route = $<HTMLSelectElement>("route").value as PulmonaryRoute;
  return route === "fast-capillary" ? "none" : route;
}
$<HTMLSelectElement>("route").onchange = () => {
  scene?.setArterialRoute(macroRoute());
  update();
};
$("inspect-lung").onclick = () => {
  setPlaying(false);
  time = (lungChapter + .52) * perChapter;
  void setMode("three");
  $("viewer").scrollIntoView({block:"center"});
};
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("viewer").requestFullscreen();
  } catch {
    note("Fullscreen is unavailable in this browser.");
  }
};
document.addEventListener("fullscreenchange", () => {
  $("fullscreen").setAttribute(
    "aria-label",
    document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen",
  );
});
$<HTMLSelectElement>("profile").onchange = (e) => {
  leaveComparison();
  profile = profiles[+(e.target as HTMLSelectElement).value];
  setPlaying(false);
  linked = true;
  drawGraph();
  seek(0);
};
$("horizon").onchange = predictions;
$("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      dialog.close();
  }
};
$("nav-refs").onclick = () =>
  showRefs(Object.keys(sources) as SourceKey[], "References");
$("chapter-refs").onclick = () =>
  showRefs(chapters[index].sources, chapters[index].name + " references");
function showFilm(lung = false) {
  setPlaying(false);
  const stem = lung ? "pulmonary-transit" : "armstrong-line";
  const title = lung ? "Pulmonary transit" : "The Armstrong line";
  const film = base + "films/" + stem;
  showDialog(`<h2>${title}</h2><video class="atlas-film" controls playsinline preload="metadata" aria-label="${title}, narrated and captioned" src="${film}.mp4"><track kind="captions" srclang="en" label="English" src="${film}.vtt"></video><p>${lung ? "48 s · Ordinary flow, faster capillary flow and a wider pulmonary connection" : "Nine chapters · 1 min 48 s · 2× cut"} · English narration and captions</p><button class="text-btn" id="switch-film">${lung?"Watch the complete tour":"Watch the lung close-up"} →</button> &nbsp; <a class="text-btn" href="${film}.mp4" download>Download MP4 ${icon("out", 13)}</a> &nbsp; <a class="text-btn" href="${base}films/CREDITS.txt" target="_blank" rel="noreferrer">Film credits</a>`);
  $("switch-film").onclick = () => showFilm(!lung);
  if(!lung)$("dialog-content").insertAdjacentHTML("beforeend",`<p><a class="text-btn" href="${base}films/oral-edition/armstrong-line.mp4#t=96" target="_blank" rel="noreferrer">Previous edition · oral surface ${icon("out",13)}</a></p>`);
}
$("watch-film").onclick = () => showFilm();
dialog.addEventListener("close", () => dialog.querySelector("video")?.pause());
$("guide").onclick = () =>
  showDialog(
    `<h2>Viewer guide</h2><dl class="guide-list"><dt>Follow the tour</dt><dd>At the default 2× speed, Play moves through the nine chapters in 1 min 48 s and opens the 3D scene. The timeline displays presentation time at the original 1× scale. Select Plate for an illustrated view. Jump to any chapter using the index.</dd><dt>Inspect a structure</dt><dd>In 3D, drag to orbit and scroll or pinch to zoom. With the canvas focused, use arrow keys to orbit, + or − to zoom, and Home to reset. Use the eye icon for labels.</dd><dt>Explore an exposure</dt><dd>The playback clock sets the camera sequence. The exposure clock compresses the repository pressure profile. Drag the exposure slider to hold its time while exploring anatomy. The 63,000-ft profile also lets you select a pressure altitude during the drop. Relink restores guided timing.</dd><dt>Interpret the clinical chapters</dt><dd>These are possible alternative manifestations. The tour order and displayed gas trajectories illustrate mechanisms. A severe presentation can begin without preceding joint pain or pulmonary symptoms.</dd></dl>`,
  );
function showMethods() {
  const s = stateAt(profile, exposure);
  const uncertainty =
    profile.id === "nasa_2020_appendix_a_rest"
      ? "At four hours the repository applies Eq. 7 to symptomatic DCS. NASA Appendix A gives 95% confidence intervals of 53.8–63.6% for any VGE and 28.6–38.9% for Grade IV VGE. The published DCS interval uses a different equation. An Eq. 7 interval is unavailable here."
      : groupContextFor(profile.id).reason;
  showDialog(`<h2>Model methods</h2><p>${profile.label}. The exposure trace evaluates a piecewise-linear pressure history and the repository’s compartment kinetics. Altitude is ISA pressure altitude.</p>
  <dl class="measure-list"><div><dt>Inspired N₂, dry-gas convention</dt><dd>${s.inspiredN2Kpa.toFixed(3)} kPa</dd></div><div><dt>Tissue N₂ − ambient pressure</dt><dd>${s.excessKpa.toFixed(3)} kPa</dd></div><div><dt>Henry · dissolved C/C₀</dt><dd>${s.henryFraction.toFixed(4)}</dd></div><div><dt>Boyle · ideal V/V₀</dt><dd>${s.boyleVolumeRatio.toFixed(4)}</dd></div><div><dt>Ideal spherical r/r₀</dt><dd>${s.boyleRadiusRatio.toFixed(4)}</dd></div></dl>
  <p>Henry’s ratio assumes fixed temperature and solubility. Boyle’s reference pocket holds gas quantity constant. The model’s tissue ratio is tissue N₂ tension divided by absolute ambient pressure. The tissue scene follows one assumed sheltered nitrogen nucleus. Once released, its radius responds to diffusive exchange, capillary pressure and changing ambient pressure. Radius is a conditional calculation for this example.</p><h3>Population and horizon</h3><p>NASA reference estimates use the exported profile and its model covariates. Each percentage describes its own cumulative group endpoint. Grade IV is included within any VGE. Individual risk, organ-specific outcomes and onset times are unavailable.</p>
  <p>${uncertainty}</p><h3>Exposed water and ebullism</h3><p>The teaching surface is pure water at 37 °C. Its saturation pressure is 6.2823 kPa. Vapor formation becomes possible where local absolute pressure reaches this value. Perfusion, tissue pressure, temperature, dissolved solutes and body or suit pressure affect living tissue. The extreme trace uses 30 min of oxygen preparation, a 59 s pressure drop breathing air and one terminal second. It supplies no human outcome or arterial embolism rate.</p>${refList(["model", "henry", "boyle", "water", "ebullism", "suit"])}
  <h3>Whole-blood temperature comparison</h3><p>Both dishes share body-experienced absolute pressure. The warm reference remains at 37 °C. On the 63,000-ft plateau alone, the cooling sample follows a prescribed linear fall to 36.75 °C in one physical second. NIST tabulated water saturation pressures at 36, 37 and 38 °C supply the temperature dependence. An assumed activity of ${bloodWaterActivity.toFixed(3)} scales these pressures for whole blood. Grollman directly measured the vapor-pressure depression of canine blood at 37.5 °C.</p><p>Each margin equals vapor reference minus sample pressure. A positive or zero margin permits the modeled flat-interface phase condition. Positive margin drives a normalized surface deformation for illustration. The thermal schedule and deformation are prescribed teaching inputs. The intact 37 °C vessel carries an assumed ${vesselGaugeKpa.toFixed(3)} kPa above ambient.</p>${refList(["water","bloodWater","localPressure"])}
  <h3>Alveolar exchange</h3><p>Each local pass holds the selected pressure and inspired gas fixed. Humidified gas sets the alveolar boundary. A finite volume of perfusing blood exchanges nitrogen with the airspace and individual gas seeds. The three pulmonary settings compare an assumed ordinary capillary transit, faster flow through the same capillaries, and an open wider vessel. The prescribed seeds illustrate these mechanisms. The rate of arterial embolism at altitude remains unknown.</p>${refList(["septum","leftHeart"])}
  <h3>Visual sources</h3><p>Ten ImageGen atlas plates accompany microscopic geometry and editable Blender anatomy. The alveolar close-up uses an adult human septal reconstruction and a public-domain alveolus diagram. Independent anatomical and aeromedical review is pending.</p>
  <p><a href="${assetCredit}" target="_blank" rel="noreferrer">BodyParts3D attribution and model licenses</a></p>`);
}
$("group-method").onclick = () => {
  const g = groupContextFor(profile.id);
  const observation = g.observations.map(o => `<h3>${o.group}</h3><p><strong>${o.numerator} / ${o.denominator} ${o.unit}</strong> · ${o.endpoint}.</p><p>${o.protocol} ${o.window} ${o.comparison}</p><a href="${o.sourceUrl}" target="_blank" rel="noreferrer">${o.locator}</a>`).join("");
  const availability = [...profile.endpoints, { ...profile.arterialGas, label: "Arterial gas embolism" }].map(e => `<div><dt>${e.label}</dt><dd>${e.probability === null ? e.reason : e.modelId + " · " + e.window}</dd></div>`).join("");
  showDialog(`<h2>Group evidence</h2><h3>${profile.label}</h3><p>${g.reason}</p><dl class="group-support">${availability}</dl>${observation}`);
};
$("model-info").onclick = showMethods;
$("methods").onclick = showMethods;
document.addEventListener("keydown", (e) => {
  if (
    dialog.open || $<HTMLDialogElement>("data-explorer").open ||
    /^(INPUT|SELECT|TEXTAREA|BUTTON|A|CANVAS)$/.test(
      (e.target as Element).tagName,
    )
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    setPlaying(!playing);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && playing) setPlaying(false);
});
window.addEventListener("pagehide", (e) => {
  setPlaying(false);
  if (!e.persisted) scene?.dispose();
});
const nav = () => {
  const atIndex = location.hash === "#index";
  $("nav-index").classList.toggle("active", atIndex);
  $("nav-sim").classList.toggle("active", !atIndex);
};
window.addEventListener("hashchange", nav);
nav();
if (new URLSearchParams(location.search).get("chapter") === "lung") time = (lungChapter + .52) * perChapter;
if (new URLSearchParams(location.search).get("chapter") === "armstrong") time=tourLength;
drawGraph();
update();
if (["lung","armstrong"].includes(new URLSearchParams(location.search).get("chapter")??"")) void setMode("three");

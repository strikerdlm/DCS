import { dopplerSeries, dopplerStudy, dopplerSeverityStudy } from "../model/doppler";

export function createStudyReplay(host: HTMLElement, frameBadge: HTMLElement) {
  host.innerHTML = `
    <div class="study-info"><div class="kicker"><span class="dash"></span>Published chamber observations</div>
    <h2>Serial Doppler at 22,000 ft</h2><p>Twenty participants completed all three rest conditions after knee bends. Precordial Doppler checks followed leg movement every 15 minutes on oxygen at 6.2 psia.</p>
    <label class="study-condition">Rest before ascent <select id="rest-group">${dopplerSeries.map(s => `<option value="${s.id}">${s.restMin} min</option>`).join("")}</select></label>
    <details><summary>Observation method and grades</summary><p>${dopplerStudy.acquisition} First detections include Spencer grades I–IV. First-grade counts describe newly detected participants at the selected check. ${dopplerSeverityStudy.course}</p><a href="${dopplerStudy.sourceUrl}" target="_blank" rel="noreferrer">Dervay et al. · Table III and Figure 2</a></details></div>
    <div class="study-series">
    <div class="study-chart-head"><h3>Participants detected by each check</h3><output id="study-count"></output></div>
    <svg viewBox="0 0 436 118" role="img" id="study-chart"></svg>
    <div class="study-clock"><label for="study-visit">Study check</label><output id="study-time" for="study-visit"></output><button type="button" id="follow-study" hidden>Follow tour</button></div>
    <input type="range" aria-label="Study check number" id="study-visit" min="1" max="8" value="1" step="1">
    <div class="study-fields"><span id="study-new"></span><span id="study-grades"></span></div></div>`;
  const find = <T extends HTMLElement>(id: string) => host.querySelector<T>("#" + id)!;
  const selects = find<HTMLSelectElement>("rest-group"), slider = find<HTMLInputElement>("study-visit");
  selects.value = "rest0";
  let visit = 0, guided = true, lastKey = "", lastProgress = 0;

  function paint() {
    const group = dopplerSeries.find(s => s.id === selects.value)!;
    const key = group.id + "/" + visit + "/" + guided;
    if (key === lastKey) return;
    lastKey = key;
    const row = group.points[visit];
    const px = (i: number) => 32 + i * 54;
    const py = (n: number) => 91 - 3.75 * n;
    const axis = [0,5,10,15,20].map(n => `<path d="M28 ${py(n)} H423"/><text x="19" y="${py(n)+3}" text-anchor="end">${n}</text>`).join("");
    const known = group.points.slice(0, visit + 1);
    const steps = known.map((p,i) => i ? ` H ${px(i)} V ${py(p.cumulative)}` : ` M ${px(i)} ${py(p.cumulative)}`).join("");
    const checks = group.points.map((p,i) => `<text class="study-x" x="${px(i)}" y="110" text-anchor="middle">${p.minute}</text>`).join("");
    const points = known.map((p,i) => `<circle cx="${px(i)}" cy="${py(p.cumulative)}" r="${i === visit ? 5.2 : 3.4}"/>`).join("");
    const chart = host.querySelector<SVGElement>("#study-chart")!;
    chart.innerHTML = `<g class="study-grid">${axis}</g>${checks}<path class="study-trace" d="${steps}"/><g class="study-points">${points}</g>`;
    chart.setAttribute("aria-label", `First Doppler-positive by each completed check: ${known.map(p => p.minute + " minutes, " + p.cumulative + " of " + p.denominator).join(". ")}.`);
    find("study-count").textContent = row.cumulative + " / " + row.denominator;
    find("study-time").textContent = row.minute + " min at altitude";
    find("study-new").textContent = row.firstDetections + " newly positive at this check";
    find("study-grades").textContent = "First grade I / II / III / IV  ·  " + row.firstGradeCounts.join(" / ");
    find("follow-study").hidden = guided;
    slider.value = String(visit + 1);
    slider.style.setProperty("--progress", (100 * visit / 7) + "%");
    frameBadge.textContent = `Study replay · ${row.minute} min · ${row.cumulative}/${row.denominator} ever Doppler-positive`;
  }
  function update(active: boolean, progress: number) {
    host.hidden = !active;
    frameBadge.hidden = !active;
    if (!active) return;
    lastProgress = progress;
    if (guided) visit = Math.min(7, Math.floor(progress * 8));
    paint();
  }
  selects.onchange = paint;
  slider.oninput = () => { guided = false; visit = Number(slider.value) - 1; paint(); };
  find("follow-study").onclick = () => { guided = true; update(true, lastProgress); };
  return update;
}

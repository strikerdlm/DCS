import { icon } from "./icons";
import {
  createTrace,
  pages,
  profileName,
  profiles,
  variables,
  type Choice,
  type DataPage,
  type Trace,
  type Window as PlotWindow,
} from "./explorer-data";
import { stateAt, type Profile } from "../model/index";
import { dopplerPairedAt, dopplerSeries } from "../model/doppler";
import type { PulmonaryRoute } from "../model/pulmonary";

export const authorCredit = "Author: Dr Diego Malpica - Aerospace Medicine";
interface Shared {
  profile: Profile;
  exposure: number;
  lungMinute: number;
  route: PulmonaryRoute;
  local: number;
  chapter: number;
  arm: string;
  visit: number;
}
interface Adapter {
  read(): Shared;
  pause(): void;
  selectProfile(i: number): void;
  seekExposure(minute: number): void;
  study(arm: string, minute: number): void;
  lung(route: PulmonaryRoute, seconds: number): void;
}
const defaultColors = ["#25674f", "#a05233", "#4c67aa", "#865183"];
const dashes = ["", "7 4", "2 3", "10 3 2 3"];
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fmt = (v: number, d = 3) =>
  v.toLocaleString("en-US", { maximumFractionDigits: d });
function option(values: Record<string, string>) {
  return Object.entries(values)
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
    .join("");
}
function niceSpan(lo: number, hi: number, integer: boolean) {
  if (lo === hi) {
    const pad = Math.max(Math.abs(lo) * 0.06, 0.01);
    lo -= pad;
    hi += pad;
  }
  const scale = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4)));
  const raw = (hi - lo) / (4 * scale);
  const gap = Math.max(
    integer ? 1 : 0,
    (raw <= 1 ? 1 : raw <= 2 ? 2 : raw <= 2.5 ? 2.5 : raw <= 5 ? 5 : 10) *
      scale,
  );
  return { lo: Math.floor(lo / gap) * gap, hi: Math.ceil(hi / gap) * gap, gap };
}
function paths(points: { x: number; y: number | null }[], step: boolean) {
  let line = "",
    last: number | null = null;
  const isolated: string[] = [];
  for (let i = 0; i < points.length; i++) {
    const q = points[i];
    if (q.y === null) {
      last = null;
      continue;
    }
    if (last === null) {
      line += `M${q.x} ${q.y}`;
      if (points[i + 1]?.y == null)
        isolated.push(`<circle cx="${q.x}" cy="${q.y}" r="3.6"/>`);
    } else line += step ? `H${q.x}V${q.y}` : `L${q.x} ${q.y}`;
    last = q.y;
  }
  return { line, isolated: isolated.join("") };
}
export function createDataExplorer(host: HTMLElement, adapter: Adapter) {
  host.innerHTML = `<dialog class="data-explorer" aria-labelledby="dx-title" id="data-explorer"><section id="dx-surface">
   <header class="dx-head"><div><div class="kicker"><span class="dash"></span>Strata / Physiology atlas</div><h2 id="dx-title">Data explorer</h2></div>
   <div class="dx-actions"><button type="button" id="dx-size" title="Toggle display size (F)">${icon("expand", 16)}<span>Full screen</span></button><button type="button" id="dx-close" aria-label="Return to simulator">${icon("x", 17)}<span>Return to simulator</span></button></div></header>
   <div class="dx-scroll"><nav class="dx-tabs" aria-label="Data views" role="tablist">${Object.entries(
     pages,
   )
     .map(
       ([k, n]) =>
         `<button type="button" role="tab" id="dx-tab-${k}" aria-controls="dx-content" data-view="${k}">${n}</button>`,
     )
     .join("")}</nav>
   <section id="dx-content" role="tabpanel"><div class="dx-controls">
    <label>Exposure profile<select id="dx-profile">${profiles.map((p, i) => `<option value="${i}">${esc(profileName(p))}</option>`).join("")}<option value="study" hidden>Dervay chamber · 6.2 psia</option></select></label>
    <label>Measure<select id="dx-metric"></select></label>
    <label id="dx-window-label">Plot window<select id="dx-window">${option({ all: "Whole exposure", ascent: "Ascent", plateau: "Plateau", transition: "Armstrong crossing" })}</select></label>
    <label id="dx-arm-label" hidden>Rest before ascent<select id="dx-arm">${dopplerSeries.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join("")}</select></label>
    <label id="dx-route-label" hidden>Blood flow pathway<select id="dx-route">${option({ none: "Ordinary capillaries", "fast-capillary": "Faster ordinary capillaries", transpulmonary: "Open wider pulmonary vessel", pfo: "Selected PFO bypass" })}</select></label>
    <label id="dx-seed-label" hidden>Tracer<select id="dx-seed">${Array.from({ length: 24 }, (_, i) => `<option value="${i}">${i + 1}</option>`).join("")}</select></label>
   </div><div class="dx-body"><div class="dx-plot-card"><div class="dx-plot-head"><div><span class="dx-caption" id="dx-evidence"></span><h3 id="dx-name"></h3></div><span class="dx-unit" id="dx-unit"></span></div>
   <svg id="dx-plot" tabindex="0" role="img" aria-label="Data plot. Use arrow keys to inspect values."></svg>
   <div id="dx-legend" class="dx-legend"></div><label class="dx-clock" for="dx-clock"><span id="dx-clock-label">Exposure clock</span><output id="dx-clock-output"></output></label>
   <input type="range" id="dx-clock" aria-labelledby="dx-clock-label"><div class="dx-scrub-info"><span id="dx-clock-domain"></span><label>Exact value <input type="number" id="dx-exact" step="any" aria-label="Exact clock value"></label></div>
   <div id="dx-boundary" class="dx-boundary" hidden></div>
   </div><aside class="dx-snapshot"><span class="dx-caption">At the cursor</span><h3 id="dx-snapshot-title">Model values</h3><dl id="dx-values"></dl></aside></div>
   <div class="dx-note"><p id="dx-context"></p><a id="dx-source" target="_blank" rel="noreferrer"></a></div>
   <details class="dx-paired" id="dx-paired" hidden>
    <summary>Paired Doppler detections</summary>
    <p>First detected by the indicated check. Each contrast compares the same participants across two visits. The difference is the first condition minus the second, in percentage points. This describes Doppler detections, not clinical DCS risk.</p>
    <p id="dx-paired-ci-note" hidden>The final 120-minute check shows exploratory, per-contrast 95% confidence intervals (Newcombe method 10). These are unadjusted paired estimates for Doppler detection.</p>
    <p id="dx-paired-unobserved" hidden>No Doppler check has been completed.</p>
    <div id="dx-paired-scroll" class="dx-paired-scroll" role="region" aria-label="Paired Doppler results" tabindex="0"><table>
    <caption id="dx-paired-caption"></caption>
    <thead><tr><th scope="col">Rest conditions compared</th><th scope="col">Both</th><th scope="col">First only</th><th scope="col">Second only</th><th scope="col">Neither</th><th scope="col">Difference (pp)</th><th id="dx-paired-ci-head" scope="col" hidden>95% CI (pp)</th></tr></thead>
    <tbody id="dx-paired-rows"></tbody></table></div>
   </details></section>
   <footer class="dx-foot">${authorCredit}</footer></div></section></dialog>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    host.querySelector<T>("#" + id)!;
  const dialog = el<HTMLDialogElement>("data-explorer"),
    surface = el("dx-surface"),
    svg = host.querySelector<SVGSVGElement>("#dx-plot")!;
  const choose = (id: string) => el<HTMLSelectElement>(id);
  const slider = el<HTMLInputElement>("dx-clock"),
    exact = el<HTMLInputElement>("dx-exact");
  let page: DataPage = "exposure",
    metric = "pressure",
    win: PlotWindow = "all",
    route: PulmonaryRoute = "none",
    arm = "rest0",
    visit = 15,
    local = 0,
    seed = 0;
  const latestMetric: Partial<Record<DataPage, string>> = {};
  let trace: Trace | undefined,
    key = "",
    previous: HTMLElement | null = null,
    wide = false,
    previousChartWidth = 0;
  let layout:
    | {
        x0: number;
        x1: number;
        top: number;
        bottom: number;
        width: number;
        dom: [number, number];
        y: (v: number) => number;
      }
    | undefined;
  function current(s: Shared) {
    return page === "doppler" ? visit : page === "lung" ? local : s.exposure;
  }
  function optionVisibility(s: Shared) {
    choose("dx-profile").value =
      page === "doppler" ? "study" : String(profiles.indexOf(s.profile));
    choose("dx-profile").disabled = page === "doppler";
    choose("dx-profile").title =
      page === "doppler"
        ? "Dervay’s observation profile is fixed at 6.2 psia."
        : "";
    choose("dx-metric").innerHTML = option(variables[page]);
    choose("dx-metric").value = metric;
    el("dx-window-label").hidden = page === "doppler" || page === "lung";
    choose("dx-window").value = win;
    choose("dx-window").querySelector<HTMLOptionElement>(
      '[value="transition"]',
    )!.hidden = s.profile.id !== "extreme_63000";
    el("dx-arm-label").hidden = page !== "doppler";
    choose("dx-arm").value = arm;
    el("dx-route-label").hidden = page !== "lung";
    choose("dx-route").value = route;
    el("dx-seed-label").hidden = !(page === "lung" && metric === "radius");
    choose("dx-seed").value = String(seed);
    el("dx-content").setAttribute("aria-labelledby", "dx-tab-" + page);
    host.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((b) => {
      const selected = b.dataset.view === page;
      b.setAttribute("aria-selected", String(selected));
      b.tabIndex = selected ? 0 : -1;
    });
  }
  function draw(t: Trace) {
    const colors = t.colors ?? defaultColors;
    const width = Math.max(244, Math.round(svg.getBoundingClientRect().width)),
      height = Math.max(220, Math.round(svg.getBoundingClientRect().height));
    previousChartWidth = width;
    const x0 = width < 430 ? 44 : 56,
      x1 = width - 17,
      top = 15,
      bottom = height - 47;
    const nums = t.points.flatMap((r) =>
      r.filter((v): v is number => v !== null && Number.isFinite(v)),
    );
    const min = nums.length ? Math.min(...nums) : 0,
      max = nums.length ? Math.max(...nums) : 1;
    const integer = ["participants", "tracers", "ft"].includes(t.unit);
    const limits = t.limits
      ? {
          lo: t.limits[0],
          hi: t.limits[1],
          gap: (t.limits[1] - t.limits[0]) / 4,
        }
      : niceSpan(min >= 0 && min < max * 0.22 ? 0 : min, max, integer);
    const [a, b] = t.domain,
      x = (v: number) => x0 + ((v - a) / (b - a)) * (x1 - x0),
      y = (v: number) =>
        bottom - ((v - limits.lo) / (limits.hi - limits.lo)) * (bottom - top);
    layout = { x0, x1, top, bottom, width, dom: t.domain, y };
    let grid = "";
    for (let i = 0; i < 12; i++) {
      const n = limits.lo + i * limits.gap;
      if (n > limits.hi + limits.gap * 0.01) break;
      grid += `<path class="dx-gridline" d="M${x0} ${y(n)}H${x1}"/><text x="${x0 - 8}" y="${y(n) + 4}" text-anchor="end">${fmt(n, Math.abs(limits.gap) < 0.01 ? 4 : Math.abs(limits.gap) < 1 ? 2 : 1)}</text>`;
    }
    const ticks =
      page === "doppler"
        ? width < 450
          ? [15, 45, 75, 120]
          : t.xs
        : Array.from(
            { length: width < 450 ? 4 : 6 },
            (_, i) => a + (i * (b - a)) / (width < 450 ? 3 : 5),
          );
    grid += ticks
      .map(
        (n, i) =>
          `<text x="${x(n)}" y="${bottom + 19}" text-anchor="${i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}">${t.tick(n)}</text>`,
      )
      .join("");
    const lines = t.labels
      .map((_, i) => {
        const points = t.xs.map((v, j) => ({
          x: x(v),
          y: t.points[j][i] === null ? null : y(t.points[j][i]!),
        }));
        const { line, isolated } = paths(points, t.step);
        const dots =
          page === "doppler"
            ? points
                .filter((n) => n.y !== null)
                .map((n) => `<circle cx="${n.x}" cy="${n.y}" r="3.2"/>`)
                .join("")
            : isolated;
        return `<g fill="${colors[i]}" stroke="${colors[i]}"><path d="${t.pointsOnly?.includes(i) ? "" : line}" fill="none" stroke-width="2.4" stroke-dasharray="${dashes[i]}"/>${dots}</g>`;
      })
      .join("");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute(
      "aria-label",
      t.title +
        " vs " +
        t.axis +
        ". " +
        t.context +
        " Arrow keys move the cursor.",
    );
    svg.innerHTML = `<title>${esc(t.title)}</title><g class="dx-axes">${grid}<text class="dx-axis-label" x="${(x0 + x1) / 2}" y="${height - 5}" text-anchor="middle">${esc(t.axis)}</text></g>${lines}<g id="dx-cross"></g>${nums.length ? "" : `<text class="dx-no-values" x="${(x0 + x1) / 2}" y="${(top + bottom) / 2}" text-anchor="middle">No supported values in this window</text>`}`;
  }
  let pairedCheck: number | null | undefined;
  function renderPaired(x: number) {
    el("dx-paired").hidden = page !== "doppler";
    if (page !== "doppler") return;
    const comparisons = dopplerPairedAt(x);
    const check = comparisons?.[0].point.minute ?? null;
    if (check === pairedCheck) return;
    pairedCheck = check;
    el("dx-paired-unobserved").hidden = check !== null;
    el("dx-paired-scroll").hidden = check === null;
    const showCi = comparisons?.[0].point.ci95Pp !== undefined;
    el("dx-paired-ci-head").hidden = !showCi;
    el("dx-paired-ci-note").hidden = !showCi;
    if (comparisons === null) return;
    el("dx-paired-caption").textContent =
      check + " min at 6.2 psia · " + comparisons[0].point.denominator + " paired participants";
    const condition = (rest: number) => rest === 0 ? "Immediate decompression" : rest + " min rest";
    el("dx-paired-rows").innerHTML = comparisons.map(({restMin: [first, second], point}) => {
      const diff = (point.differencePp > 0 ? "+" : "") + fmt(point.differencePp);
      const cells = [point.both, point.firstOnly, point.secondOnly, point.neither, diff];
      const ci = point.ci95Pp;
      const interval = ci ? `<td>${ci.lower.toFixed(2)} to ${ci.upper.toFixed(2)}</td>` : "";
      return `<tr><th scope="row">${esc(condition(first) + " vs " + condition(second))}</th>${cells.map((v) => `<td>${v}</td>`).join("")}${interval}</tr>`;
    }).join("");
  }
  function cursor(t: Trace, x: number) {
    renderPaired(x);
    const colors = t.colors ?? defaultColors;
    if (!layout) return;
    const l = layout,
      [a, b] = l.dom,
      within = x >= a && x <= b,
      px = l.x0 + ((x - a) / (b - a)) * (l.x1 - l.x0);
    const vals = t.at(x);
    const cross = svg.querySelector("#dx-cross")!;
    cross.innerHTML = within
      ? `<path class="dx-cursor-line" d="M${px} ${l.top}V${l.bottom}"/>` +
        vals
          .map((v, i) =>
            v === null
              ? ""
              : `<circle cx="${px}" cy="${l.y(v)}" r="4.2" fill="${colors[i]}" stroke="white" stroke-width="1.5"/>`,
          )
          .join("")
      : "";
    el("dx-legend").innerHTML = t.labels
      .map(
        (label, i) =>
          `<span><svg width="19" height="8" aria-hidden="true">${t.pointsOnly?.includes(i) ? `<circle cx="9.5" cy="4" r="3.2" fill="${colors[i]}"/>` : `<path d="M0 4H19" stroke="${colors[i]}" stroke-width="2.6" stroke-dasharray="${dashes[i]}"/>`}</svg>${esc(label)} <b>${vals[i] === null ? "—" : fmt(vals[i]!, t.unit === "pmol/s" ? 5 : 3)}</b></span>`,
      )
      .join("");
    el("dx-values").innerHTML = t
      .snapshot(x)
      .map((d) => `<div><dt>${esc(d.label)}</dt><dd>${esc(d.value)}</dd></div>`)
      .join("");
    const clockValue = (v: number) =>
      t.relativeSeconds ? Number(((v - a) * 60).toFixed(6)) : v;
    el("dx-clock-output").textContent =
      (t.relativeSeconds
        ? fmt(clockValue(x), 3) + " s · " + fmt(x, 5) + " exposure min"
        : fmt(x, page === "lung" ? 2 : page === "doppler" ? 0 : 4) +
          (page === "lung" ? " s" : " min")) +
      (within ? "" : " · outside plot window");
    slider.min = String(clockValue(a));
    slider.max = String(clockValue(b));
    slider.step = String(
      page === "doppler"
        ? 15
        : t.relativeSeconds
          ? 0.001
          : page === "lung"
            ? 0.01
            : Math.min(0.01, (b - a) / 2000),
    );
    slider.value = String(clockValue(Math.min(b, Math.max(a, x))));
    slider.style.setProperty(
      "--progress",
      Math.max(0, Math.min(100, (100 * (x - a)) / (b - a))) + "%",
    );
    if (document.activeElement !== exact)
      exact.value = String(Number(clockValue(x).toFixed(6)));
    exact.min = String(page === "doppler" ? 15 : 0);
    exact.max = String(
      t.relativeSeconds
        ? clockValue(b)
        : page === "lung"
          ? 8
          : page === "doppler"
            ? 120
            : adapter.read().profile.totalMin,
    );
    el("dx-clock-domain").textContent =
      t.tick(a) +
      " — " +
      t.tick(b) +
      (page === "lung"
        ? " s"
        : page === "doppler"
          ? " study min"
          : t.axis.startsWith("Seconds")
            ? " s from phase start"
            : " exposure min");
  }
  function refresh(force = false) {
    if (!dialog.open) return;
    const s = adapter.read();
    const nextKey = [
      s.profile.id,
      page,
      metric,
      win,
      route,
      arm,
      seed,
      page === "lung" ? s.lungMinute : 0,
    ].join("|");
    if (force || nextKey !== key || !trace) {
      key = nextKey;
      optionVisibility(s);
      const c: Choice = {
        page,
        variable: metric,
        window: win,
        profile: s.profile,
        lungMinute: s.lungMinute,
        route,
        arm,
        seed,
      };
      trace = createTrace(c);
      draw(trace);
      el("dx-unit").textContent = trace.unit;
      el("dx-name").textContent = trace.title;
      el("dx-evidence").textContent = trace.evidence;
      el("dx-context").textContent = trace.context;
      el("dx-source").textContent = trace.source[0] + " ↗";
      (el("dx-source") as HTMLAnchorElement).href = trace.source[1];
      el("dx-snapshot-title").textContent =
        page === "doppler"
          ? "Observed visits"
          : page === "group"
            ? "Endpoint eligibility"
            : page === "lung"
              ? "Local gas state"
              : "Model values";
      el("dx-clock-label").textContent =
        page === "doppler"
          ? "Independent study check"
          : page === "lung"
            ? "Local perfusion clock"
            : "Shared exposure clock";
      el("dx-boundary").hidden = page !== "lung";
      if (page === "lung")
        el("dx-boundary").textContent =
          "Fixed inlet · " +
          fmt(s.lungMinute, 4) +
          " exposure min · " +
          fmt(stateAt(s.profile, s.lungMinute).altitudeFt, 0) +
          " pressure ft. Use the Exposure view to pin a different inlet.";
    }
    cursor(trace, current(s));
  }
  function setX(value: number) {
    if (!Number.isFinite(value)) return;
    if (page === "doppler") {
      visit = Math.max(15, Math.min(120, Math.round(value / 15) * 15));
      adapter.study(arm, visit);
    } else if (page === "lung") {
      local = Math.max(0, Math.min(8, value));
      adapter.lung(route, local);
    } else
      adapter.seekExposure(
        Math.max(0, Math.min(adapter.read().profile.totalMin, value)),
      );
    refresh();
  }
  function activate(next: DataPage) {
    latestMetric[page] = metric;
    page = next;
    metric = latestMetric[page] ?? Object.keys(variables[page])[0];
    refresh(true);
  }
  host
    .querySelectorAll<HTMLButtonElement>("[data-view]")
    .forEach((b, i, all) => {
      b.onclick = () => activate(b.dataset.view as DataPage);
      b.onkeydown = (e) => {
        const k = e.key,
          j =
            k === "Home"
              ? 0
              : k === "End"
                ? all.length - 1
                : k === "ArrowLeft"
                  ? (i + all.length - 1) % all.length
                  : k === "ArrowRight"
                    ? (i + 1) % all.length
                    : -1;
        if (j >= 0) {
          e.preventDefault();
          activate(all[j].dataset.view as DataPage);
          all[j].focus();
        }
      };
    });
  choose("dx-profile").onchange = () => {
    win = "all";
    adapter.selectProfile(+choose("dx-profile").value);
    refresh(true);
  };
  choose("dx-metric").onchange = () => {
    metric = choose("dx-metric").value;
    refresh(true);
  };
  choose("dx-window").onchange = () => {
    win = choose("dx-window").value as PlotWindow;
    refresh(true);
  };
  choose("dx-arm").onchange = () => {
    arm = choose("dx-arm").value;
    adapter.study(arm, visit);
    refresh(true);
  };
  choose("dx-route").onchange = () => {
    route = choose("dx-route").value as PulmonaryRoute;
    adapter.lung(route, local);
    refresh(true);
  };
  choose("dx-seed").onchange = () => {
    seed = +choose("dx-seed").value;
    refresh(true);
  };
  const fromClock = (value: number) =>
    trace?.relativeSeconds
      ? Math.max(
          trace.domain[0],
          Math.min(trace.domain[1], trace.domain[0] + value / 60),
        )
      : value;
  slider.oninput = () => setX(fromClock(+slider.value));
  exact.onchange = () => {
    if (exact.value !== "") setX(fromClock(+exact.value));
    const x = current(adapter.read());
    exact.value = String(
      Number(
        (trace?.relativeSeconds ? (x - trace.domain[0]) * 60 : x).toFixed(6),
      ),
    );
  };
  function point(e: PointerEvent) {
    if (!layout) return;
    const l = layout,
      f = (e.clientX - svg.getBoundingClientRect().left - l.x0) / (l.x1 - l.x0);
    setX(l.dom[0] + Math.max(0, Math.min(1, f)) * (l.dom[1] - l.dom[0]));
  }
  svg.onpointerdown = (e) => {
    svg.setPointerCapture(e.pointerId);
    point(e);
  };
  svg.onpointermove = (e) => {
    if (svg.hasPointerCapture(e.pointerId)) point(e);
  };
  svg.onkeydown = (e) => {
    if (!trace) return;
    const [a, b] = trace.domain,
      inc = page === "doppler" ? 15 : page === "lung" ? 0.05 : (b - a) / 100;
    const x = current(adapter.read()),
      n =
        e.key === "ArrowLeft"
          ? x - inc
          : e.key === "ArrowRight"
            ? x + inc
            : e.key === "Home"
              ? a
              : e.key === "End"
                ? b
                : NaN;
    if (Number.isFinite(n)) {
      e.preventDefault();
      setX(Math.max(a, Math.min(b, n)));
    }
  };
  function sizeStyle(on: boolean) {
    wide = on;
    dialog.classList.toggle("dx-wide", on);
    surface.classList.toggle("dx-screen", on);
    el("dx-size").setAttribute("aria-pressed", String(on));
    el("dx-size").querySelector("span")!.textContent = on
      ? "Window view"
      : "Full screen";
  }
  async function size(on: boolean) {
    sizeStyle(on);
    try {
      if (on && !document.fullscreenElement && surface.requestFullscreen)
        await surface.requestFullscreen();
      if (!on && document.fullscreenElement === surface)
        await document.exitFullscreen();
    } catch {
      /* The viewport-sized dialog remains active on platforms without native full screen. */
    }
    if (dialog.open) refresh(true);
  }
  async function close() {
    if (document.fullscreenElement === surface)
      try {
        await document.exitFullscreen();
      } catch {
        /* Closing the dialog restores the document. */
      }
    if (dialog.open) dialog.close();
  }
  dialog.addEventListener("close", () => {
    sizeStyle(false);
    document.documentElement.classList.remove("dx-lock");
    previous?.focus({ preventScroll: true });
  });
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    void close();
  });
  document.addEventListener("fullscreenchange", () => {
    if (dialog.open && !document.fullscreenElement && wide) sizeStyle(false);
  });
  dialog.addEventListener("keydown", (e) => {
    if (
      e.key.toLowerCase() === "f" &&
      !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
    ) {
      e.preventDefault();
      void size(!wide);
    }
  });
  el("dx-close").onclick = () => void close();
  el("dx-size").onclick = () => void size(!wide);
  new ResizeObserver(() => {
    if (
      dialog.open &&
      trace &&
      Math.abs(svg.getBoundingClientRect().width - previousChartWidth) > 1
    ) {
      draw(trace);
      cursor(trace, current(adapter.read()));
    }
  }).observe(svg);
  return {
    refresh,
    open() {
      if (dialog.open) return;
      adapter.pause();
      previous = document.activeElement as HTMLElement;
      const s = adapter.read();
      arm = s.arm;
      visit = s.visit;
      route = s.route;
      local = s.local;
      page = s.chapter === 8 ? "gas" : "exposure";
      metric = s.chapter === 8 ? "margin" : "pressure";
      win =
        s.profile.id === "extreme_63000" &&
        s.exposure >= s.profile.ascentStartMin
          ? s.chapter === 8 && s.exposure >= s.profile.arrivalMin
            ? "plateau"
            : s.exposure >= s.profile.arrivalMin - 1 / 60
              ? "transition"
              : "ascent"
          : "all";
      document.documentElement.classList.add("dx-lock");
      dialog.showModal();
      el("dx-close").focus();
      refresh(true);
      void size(true);
    },
  };
}

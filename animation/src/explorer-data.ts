import { profiles, stateAt, endpointsAt, type Profile } from "../model/index";
import { seedBubbleAt } from "../model/bubble";
import { bloodThermalForExposure } from "../model/armstrong";
import { dopplerSeries, dopplerStudy } from "../model/doppler";
import { groupContextFor } from "../model/groups";
import { pulmonaryAt, type PulmonaryRoute } from "../model/pulmonary";

export type DataPage = "exposure" | "gas" | "group" | "doppler" | "lung";
export type Window = "all" | "ascent" | "plateau" | "transition";
export const pages: Record<DataPage, string> = {
  exposure: "Exposure",
  gas: "Gas and vapor",
  group: "Group outcomes",
  doppler: "Doppler study",
  lung: "Lung transit",
};
export const variables: Record<DataPage, Record<string, string>> = {
  exposure: {
    pressure: "Ambient and nitrogen pressure",
    altitude: "Pressure altitude",
    stress: "Tissue supersaturation",
    ratio: "Tissue-to-ambient ratio",
  },
  gas: {
    henry: "Henry’s law",
    boyle: "Boyle’s law",
    vapor: "Absolute and vapor pressures",
    margin: "Warm and cooling vapor margins",
    temperature: "Prescribed surface temperatures",
    vessel: "Intact vessel and pure-water margins",
    seed: "Tissue seed radius",
    speed: "Seed radial velocity",
  },
  group: { risk: "Cumulative group estimates" },
  doppler: {
    visits: "Cumulative and first detections",
    grades: "First-positive Spencer grades",
  },
  lung: {
    pressure: "Pulmonary nitrogen tensions",
    flux: "Net membrane flux",
    fates: "Tracer fates",
    radius: "Single tracer radius",
    mass: "Nitrogen inventory",
  },
};
export interface Choice {
  page: DataPage;
  variable: string;
  window: Window;
  profile: Profile;
  lungMinute: number;
  route: PulmonaryRoute;
  arm: string;
  seed: number;
}
export interface Datum {
  label: string;
  value: string;
}
export interface Trace {
  title: string;
  unit: string;
  domain: [number, number];
  tick: (n: number) => string;
  axis: string;
  step: boolean;
  labels: string[];
  xs: number[];
  points: (number | null)[][];
  at: (x: number) => (number | null)[];
  context: string;
  evidence: string;
  snapshot: (x: number) => Datum[];
  source: [string, string];
  limits?: [number, number];
  pointsOnly?: number[];
  colors?: string[];
  relativeSeconds?: boolean;
}
export const populationSource: [string, string] = [
  "NASA reference equations",
  "https://ntrs.nasa.gov/citations/20200004317",
];
const waterSource: [string, string] = [
  "Water saturation data · NISTIR 5078",
  "https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf",
];
const fmt = (n: number, d = 2) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      })
    : "Unavailable";
const info = (label: string, value: string): Datum => ({ label, value });
export function profileName(p: Profile) {
  return (
    (
      {
        extreme_63000: "Extreme decompression · 63,000 ft",
        aviation_training: "Aviation training · 25,000 ft",
        nasa_2020_appendix_a_rest: "NASA chamber · 6.0 psia",
        nasa_2020_table5: "NASA Table 5 · 6.5 psia",
        nasa_2020_simple_oxygen: "NASA oxygen · 4.3 psia",
      } as Record<string, string>
    )[p.id] ?? p.label
  );
}
export { profiles };
function linspace(lo: number, hi: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i) =>
    i === n ? hi : lo + ((hi - lo) * i) / n,
  );
}
function domain(c: Choice): [number, number] {
  if (c.page === "lung") return [0, 8];
  if (c.page === "doppler") return [15, 120];
  if (c.window === "ascent")
    return [c.profile.ascentStartMin, c.profile.arrivalMin];
  if (c.window === "plateau") return [c.profile.arrivalMin, c.profile.totalMin];
  if (c.window === "transition")
    return [c.profile.arrivalMin - 1 / 60, c.profile.totalMin];
  return [0, c.profile.totalMin];
}
function exposureSamples(p: Profile, range: [number, number]) {
  const times = new Set<number>(range);
  for (const leg of p.segments) {
    const start = Math.max(leg.startMin, range[0]),
      end = Math.min(leg.endMin, range[1]);
    if (end <= start) continue;
    for (const v of linspace(start, end, 100)) times.add(v);
    if (start > range[0]) times.add(start - 1e-9);
  }
  return [...times].sort((a, b) => a - b);
}
function tracerLedger(q: ReturnType<typeof pulmonaryAt>): Datum[] {
  if (!q.available) return [info("Local model", q.reason)];
  const l = q.ledger!;
  const value = (n: number) => fmt(n, 4) + " pmol";
  return [
    info("Reference transit", fmt(q.capillaryTransitSec, 2) + " s"),
    info("Prescribed seed challenge", String(q.tracers.length)),
    info("Injected free N₂", value(l.injectedGasPmol)),
    info("Remaining free N₂", value(l.mobileOrRetainedGasPmol)),
    info("Exported free N₂", value(l.passedGasPmol)),
    info("Dissolved blood N₂", value(l.bloodPmol)),
    info("Net N₂ to alveolar gas", value(l.bloodToAlveolusPmol)),
    info("Gas to blood", value(l.gasToBloodPmol)),
    info("Blood to gas", value(l.bloodToGasPmol)),
    info(
      "Numerical balance residual",
      l.balanceErrorPmol.toExponential(2) + " pmol",
    ),
  ];
}
export function createTrace(c: Choice): Trace {
  const p = c.profile,
    v = c.variable,
    range = domain(c);
  const extremeSeconds =
    p.id === "extreme_63000" &&
    c.window !== "all" &&
    c.page !== "lung" &&
    c.page !== "doppler";
  const trace: Trace = {
    title: variables[c.page][v],
    domain: range,
    relativeSeconds: extremeSeconds,
    unit: "kPa",
    step: false,
    labels: [],
    xs: [],
    points: [],
    at: () => [],
    axis: extremeSeconds
      ? c.window === "transition"
        ? "Seconds from final ascent second"
        : "Seconds since " +
          (c.window === "ascent" ? "start of ascent" : "arrival")
      : "Exposure time (min)",
    tick: (x) =>
      extremeSeconds
        ? Number(((x - range[0]) * 60).toFixed(2)).toString()
        : Number(x.toFixed(2)).toString(),
    context:
      "The clock follows the selected pressure and breathing-gas history.",
    evidence: "Modeled exposure",
    snapshot: () => [],
    source: populationSource,
  };
  if (c.page === "exposure" || c.page === "gas") {
    const definitions: Record<
      string,
      [string, string[], (x: number) => (number | null)[]]
    > = {
      pressure: [
        "kPa",
        ["Ambient", "Inspired N₂ · dry", "Tissue N₂"],
        (x) => {
          const s = stateAt(p, x);
          return [s.pressureKpa, s.inspiredN2Kpa, s.tissueN2Kpa];
        },
      ],
      altitude: [
        "ft",
        ["ISA pressure altitude"],
        (x) => [stateAt(p, x).altitudeFt],
      ],
      stress: [
        "kPa",
        ["Tissue N₂ minus ambient"],
        (x) => [stateAt(p, x).excessKpa],
      ],
      ratio: [
        "ratio",
        ["Tissue N₂ / ambient"],
        (x) => [stateAt(p, x).tissueRatio],
      ],
      henry: [
        "fraction",
        ["Dissolved C/C₀", "Target equilibrium C/C₀"],
        (x) => {
          const s = stateAt(p, x);
          return [s.henryFraction, s.henryEquilibriumFraction];
        },
      ],
      boyle: [
        "ratio",
        ["Fixed-gas V/V₀", "Equivalent r/r₀"],
        (x) => {
          const s = stateAt(p, x);
          return [s.boyleVolumeRatio, s.boyleRadiusRatio];
        },
      ],
      vapor: [
        "kPa",
        [
          "Sample absolute pressure",
          "Intact vessel absolute pressure",
          "Warm vapor reference",
          "Cooling vapor reference",
        ],
        (x) => {
          const s = stateAt(p, x),
            b = bloodThermalForExposure(p, s);
          return [
            b.sampleKpa,
            b.vesselKpa,
            b.warm.referenceKpa,
            b.cool.referenceKpa,
          ];
        },
      ],
      margin: [
        "kPa",
        ["Warm surface", "Cooling surface"],
        (x) => {
          const s = stateAt(p, x),
            b = bloodThermalForExposure(p, s);
          return [b.warm.marginKpa, b.cool.marginKpa];
        },
      ],
      temperature: [
        "°C",
        ["Warm reference", "Cooling sample"],
        (x) => {
          const b = bloodThermalForExposure(p, stateAt(p, x));
          return [b.warm.temperatureC, b.cool.temperatureC];
        },
      ],
      vessel: [
        "kPa",
        ["Intact 37 °C vessel", "Exposed pure water · 37 °C"],
        (x) => {
          const s = stateAt(p, x);
          return [
            bloodThermalForExposure(p, s).vesselMarginKpa,
            s.waterVaporExcessKpa,
          ];
        },
      ],
      seed: [
        "µm",
        ["Equivalent seed radius"],
        (x) => [seedBubbleAt(p, x).radiusUm],
      ],
      speed: [
        "µm/s",
        ["Diffusion", "Changing ambient pressure"],
        (x) => {
          const s = seedBubbleAt(p, x);
          return [s.diffusionUmPerSec, s.pressureUmPerSec];
        },
      ],
    };
    [trace.unit, trace.labels, trace.at] = definitions[v];
    trace.xs = exposureSamples(p, range);
    const thermalMeasures = [
      "margin",
      "vapor",
      "temperature",
      "vessel",
    ].includes(v);
    if (thermalMeasures) {
      trace.source = waterSource;
      trace.evidence =
        v === "temperature"
          ? "Prescribed temperature"
          : "Modeled thermodynamics";
      if (v === "temperature" || v === "margin")
        trace.colors = ["#a24d38", "#2b7471"];
      if (v === "vapor")
        trace.colors = ["#495949", "#725473", "#a24d38", "#2b7471"];
      trace.context =
        "The dishes share absolute pressure. Vapor margin equals the temperature-dependent blood vapor reference less local pressure. " +
        (p.id === "extreme_63000"
          ? "The cooling sample follows a prescribed 37.00 to 36.75 °C ramp in one physical second at 63,000 ft."
          : "Both prescribed surface temperatures stay at 37 °C for this profile.");
    }
    if (v === "seed" || v === "speed") {
      trace.context =
        "One assumed tissue nucleus is followed across the selected exposure. Velocities begin when a free interface exists.";
      trace.source = [
        "Single-bubble dissolution experiment",
        "https://pubmed.ncbi.nlm.nih.gov/15835125/",
      ];
    }
    if (v === "henry") {
      trace.context =
        "At constant temperature and solubility, equilibrium concentration follows nitrogen partial pressure. Tissue washout takes time.";
      trace.source = [
        "Henry’s law · IUPAC",
        "https://goldbook.iupac.org/terms/view/H02783",
      ];
    }
    if (v === "boyle") {
      trace.context =
        "A fixed quantity of ideal gas at constant temperature has V/V₀ = P₀/P. Equivalent spherical radius scales with the cube root of volume.";
      trace.source = [
        "Boyle’s law · NASA Glenn",
        "https://www.grc.nasa.gov/www/k-12/airplane/aboyle.html",
      ];
    }
    trace.snapshot = (x) => {
      const s = stateAt(p, x);
      if (thermalMeasures) {
        const b = bloodThermalForExposure(p, s);
        return [
          info("Shared sample pressure", fmt(b.sampleKpa, 5) + " kPa absolute"),
          ...(["warm", "cool"] as const).flatMap((id) => {
            const u = b[id],
              label = id === "warm" ? "Warm" : "Cooling";
            return [
              info(label + " temperature", fmt(u.temperatureC, 4) + " °C"),
              info(label + " vapor reference", fmt(u.referenceKpa, 5) + " kPa"),
              info(label + " margin", fmt(u.marginKpa, 5) + " kPa"),
              info(
                label + " surface vapor",
                u.possible
                  ? "Thermodynamically possible"
                  : "Pressure above reference",
              ),
            ];
          }),
          info("Intact vessel pressure", fmt(b.vesselKpa, 5) + " kPa"),
          info("Intact vessel margin", fmt(b.vesselMarginKpa, 5) + " kPa"),
          info("Pure water at 37 °C", fmt(s.waterVaporKpa, 5) + " kPa"),
        ];
      }
      if (v === "seed" || v === "speed") {
        const b = seedBubbleAt(p, x),
          n = (v: number | null, u: string) =>
            v === null ? "No free interface" : fmt(v, 4) + " " + u;
        return [
          info("Seed state", b.phase),
          info("Radius", fmt(b.radiusUm, 3) + " µm"),
          info("Local N₂ tension", fmt(b.localTensionKpa) + " kPa"),
          info("Curvature overpressure", n(b.laplaceKpa, "kPa")),
          info("Diffusion gradient", n(b.gradientKpa, "kPa")),
          info(
            "Free nitrogen",
            b.gasMol === null
              ? "No free interface"
              : b.gasMol.toExponential(3) + " mol",
          ),
          info(
            "Seed release",
            b.releaseMin === null
              ? "Sheltered"
              : fmt(b.releaseMin, 4) + " exposure min",
          ),
        ];
      }
      return [
        info("Exposure phase", s.phase),
        info("Pressure altitude", fmt(s.altitudeFt, 0) + " ft"),
        info("Ambient", fmt(s.pressureKpa, 4) + " kPa"),
        info("Inspired N₂", fmt(s.inspiredN2Kpa, 4) + " kPa"),
        info("Tissue N₂", fmt(s.tissueN2Kpa, 4) + " kPa"),
        info("Tissue / ambient", fmt(s.tissueRatio, 4)),
        info("Compartment half-time", fmt(s.halfTimeMin, 1) + " min"),
        info("Plateau elapsed", fmt(s.plateauMin, 3) + " min"),
      ];
    };
  } else if (c.page === "group") {
    trace.evidence = "Modeled group estimates";
    trace.unit = "%";
    trace.step = true;
    trace.limits = [0, 100];
    trace.labels = ["Symptomatic DCS", "Any Doppler VGE", "Grade IV VGE"];
    const group = groupContextFor(p.id);
    trace.context = group.reason;
    const observation = group.observations[0];
    if (observation)
      trace.source = [observation.locator, observation.sourceUrl];
    trace.at = (x) =>
      endpointsAt(p, x).map((e) =>
        e.probability === null ? null : 100 * e.probability,
      );
    const horizons = [
      range[0],
      range[1],
      p.totalMin,
      ...Array.from({ length: 121 }, (_, i) => p.arrivalMin + 120 + i),
    ];
    trace.xs = [
      ...new Set(horizons.filter((x) => x >= range[0] && x <= range[1])),
    ].sort((a, b) => a - b);
    trace.snapshot = (x) => [
      ...endpointsAt(p, x).map((e) =>
        info(
          e.label,
          e.probability === null
            ? e.reason
            : fmt(100 * e.probability) + "% · " + e.modelId,
        ),
      ),
      info("Arterial embolization", p.arterialGas.reason),
      ...group.observations.map((o) =>
        info(
          "Observed · " + o.group,
          o.numerator +
            " / " +
            o.denominator +
            " " +
            o.unit +
            ". " +
            o.window +
            " " +
            o.comparison,
        ),
      ),
    ];
  } else if (c.page === "doppler") {
    const arm = dopplerSeries.find((s) => s.id === c.arm)!;
    trace.evidence = "Observed chamber data";
    trace.unit = "participants";
    trace.limits = [0, 20];
    trace.step = true;
    trace.axis = "Dervay study clock (min at 6.2 psia)";
    trace.tick = (x) => Math.round(x).toString();
    trace.context =
      "Twenty crossover participants per arm. First-positive visits were recorded by provoked precordial Doppler at 15-minute checks.";
    trace.source = ["Dervay et al. · Table III", dopplerStudy.sourceUrl];
    const check = (x: number) =>
      arm.points[Math.max(0, Math.min(7, Math.round(x / 15) - 1))];
    trace.xs = arm.points.map((x) => x.minute);
    trace.labels =
      v === "visits"
        ? ["Ever detected", "New at check"]
        : ["Spencer I", "Spencer II", "Spencer III", "Spencer IV"];
    trace.pointsOnly = v === "visits" ? [1] : [0, 1, 2, 3];
    trace.at = (x) =>
      v === "visits"
        ? [check(x).cumulative, check(x).firstDetections]
        : [...check(x).firstGradeCounts];
    trace.snapshot = (x) => {
      const visit = check(x);
      return [
        info("Rest before ascent", arm.label),
        info("Observation", visit.minute + " min at 6.2 psia"),
        info("Ever positive", visit.cumulative + " / " + visit.denominator),
        info("First detections", String(visit.firstDetections)),
        info(
          "First grade I / II / III / IV",
          visit.firstGradeCounts.join(" / "),
        ),
        info(
          "Peak grades 0 / I / II / III / IV",
          arm.peakGradeCounts.join(" / "),
        ),
        info("Acquisition", dopplerStudy.acquisition),
      ];
    };
  } else {
    const q = (t: number) => pulmonaryAt(p, c.lungMinute, t, c.route);
    trace.evidence = "Illustrative transport model";
    trace.axis = "Local perfusion time (s)";
    trace.tick = (x) => x.toFixed(1);
    trace.source = [
      "Pulmonary filtration experiment",
      "https://pubmed.ncbi.nlm.nih.gov/533747/",
    ];
    trace.context =
      "Eight seconds of local perfusion at one fixed exposure instant. Positive membrane flux moves dissolved nitrogen from blood toward alveolar gas.";
    trace.xs = linspace(0, 8, 80);
    trace.labels =
      v === "pressure"
        ? ["Inlet N₂", "Mean capillary N₂", "Alveolar N₂"]
        : v === "flux"
          ? ["Blood → alveolar gas"]
          : v === "radius"
            ? ["Tracer " + (c.seed + 1)]
            : v === "mass"
              ? ["Dissolved blood", "Remaining free gas", "Free-gas outlet"]
              : ["Retained / queued", "Passed", "Dissolved", "Advancing"];
    trace.unit =
      v === "pressure"
        ? "kPa"
        : v === "flux"
          ? "pmol/s"
          : v === "radius"
            ? "µm"
            : v === "mass"
              ? "pmol"
              : "tracers";
    if (v === "fates") {
      trace.step = true;
      trace.limits = [0, 24];
    }
    trace.at = (x) => {
      const s = q(x);
      if (!s.available) return trace.labels.map(() => null);
      if (v === "pressure")
        return [s.inletN2Kpa, s.bloodN2Kpa, s.alveolarN2Kpa];
      if (v === "flux") return [s.bloodToAlveolusPmolPerSec];
      if (v === "radius") {
        const t = s.tracers[c.seed];
        return [!t || t.status === "waiting" ? null : t.radiusUm];
      }
      if (v === "mass")
        return [
          s.ledger!.bloodPmol,
          s.ledger!.mobileOrRetainedGasPmol,
          s.ledger!.passedGasPmol,
        ];
      return [
        ["retained"],
        ["passed"],
        ["dissolved"],
        ["approaching", "transiting"],
      ].map((k) => s.tracers.filter((t) => k.includes(t.status)).length);
    };
    trace.snapshot = (x) => {
      const qx = q(x),
        t = qx.tracers[c.seed];
      return [
        ...(t
          ? [
              info("Tracer " + (c.seed + 1), t.path + " · " + t.status),
              info("Equivalent radius", fmt(t.radiusUm, 3) + " µm"),
              info("Free-gas inventory", fmt(t.gasPmol, 5) + " pmol"),
              info("Axial progress", fmt(100 * t.progress, 1) + "%"),
            ]
          : []),
        ...tracerLedger(qx),
      ];
    };
  }
  trace.points = trace.xs.map(trace.at);
  return trace;
}

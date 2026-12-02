import {
  Group,
  Mesh,
  MeshStandardMaterial,
  PropertyBinding,
  Vector3,
} from "three";
import { bloodThermalAt } from "../model/armstrong";
import type { AnatomyStage } from "./scene-anatomy";
import {
  type JourneyFrame,
  type Landmark,
  type Triple,
  v,
} from "./scene-shared";

type Sample = [number, number];
export interface BloodSection {
  arms: Record<
    "warm" | "cool",
    { mesh: string; target: string; sampleRadiusMm: number }
  >;
  bounds: { min: Triple; max: Triple };
  camera: { direction: Triple; target: Triple };
  landmarks: {
    warmCenter: Triple;
    coolCenter: Triple;
    intravascularCells?: Triple;
    confinedVessel?: Triple;
  };
  section: {
    units: string;
    axis: string;
    zMm: number;
    baseline: Sample[];
    peak: Sample[];
  };
  clipName: string;
}

interface RegisteredProfile {
  x: number[];
  base: number[];
  peak: number[];
  errorMm: number;
}

// Intersect the actual triangulated upper surface with the registered meridian at
// both native morph endpoints. Vertical displacement keeps the interpolation exact.
function transect(
  mesh: Mesh,
  index: number,
  center: Triple,
  section: BloodSection["section"],
): RegisteredProfile {
  if (
    section.units !== "mm" ||
    section.axis !== "x" ||
    section.baseline.length < 3 ||
    section.baseline.length !== section.peak.length
  )
    throw new Error("Missing metric blood-surface section.");
  const x = section.baseline.map((row) => row[0]);
  if (x.some((a, i) => !Number.isFinite(a) || (i > 0 && a <= x[i - 1]!)))
    throw new Error("The specimen section needs increasing coordinates.");
  const position = mesh.geometry.getAttribute("position");
  const weights = mesh.morphTargetInfluences!;
  const basePoints: Vector3[] = [],
    peakY: number[] = [];
  const point = new Vector3();
  const origin = v(...center);
  weights[index] = 0;
  for (let j = 0; j < position.count; j++) {
    const p = mesh
      .getVertexPosition(j, new Vector3())
      .applyMatrix4(mesh.matrixWorld);
    p.sub(origin).multiplyScalar(1000);
    basePoints.push(p);
  }
  weights[index] = 1;
  for (let j = 0; j < position.count; j++) {
    mesh.getVertexPosition(j, point).applyMatrix4(mesh.matrixWorld);
    point.sub(origin).multiplyScalar(1000);
    if (
      Math.abs(point.x - basePoints[j]!.x) > 0.001 ||
      Math.abs(point.z - basePoints[j]!.z) > 0.001
    )
      throw new Error(
        "The liquid surface needs a vertically registered native morph.",
      );
    peakY.push(point.y);
  }
  weights[index] = 0;
  const base = x.map(() => -Infinity),
    peak = x.map(() => -Infinity);
  const indices = mesh.geometry.index;
  const z = section.zMm - center[2] * 1000;
  const step = (x.at(-1)! - x[0]!) / (x.length - 1);
  const uniform = x.every((a, i) => Math.abs(a - x[0]! - i * step) < 1e-5);
  for (let j = 0; j < (indices?.count ?? position.count); j += 3) {
    const ai = indices ? indices.getX(j) : j,
      bi = indices ? indices.getX(j + 1) : j + 1,
      ci = indices ? indices.getX(j + 2) : j + 2;
    const a = basePoints[ai]!,
      b = basePoints[bi]!,
      c = basePoints[ci]!;
    if (
      Math.min(a.z, b.z, c.z) > z + 1e-5 ||
      Math.max(a.z, b.z, c.z) < z - 1e-5
    )
      continue;
    const bx = b.x - a.x,
      bz = b.z - a.z,
      cx = c.x - a.x,
      cz = c.z - a.z;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-10) continue;
    const start = uniform
      ? Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - x[0]!) / step))
      : 0;
    const end = uniform
      ? Math.min(
          x.length - 1,
          Math.ceil((Math.max(a.x, b.x, c.x) - x[0]!) / step),
        )
      : x.length - 1;
    for (let k = start; k <= end; k++) {
      const dx = x[k]! - a.x,
        dz = z - a.z,
        u = (dx * cz - dz * cx) / det,
        w = (dz * bx - dx * bz) / det;
      if (u < -1e-5 || w < -1e-5 || u + w > 1.00001) continue;
      const wa = 1 - u - w;
      const y = wa * a.y + u * b.y + w * c.y;
      if (y < base[k]! - 1e-6) continue;
      base[k] = y;
      peak[k] = wa * peakY[ai]! + u * peakY[bi]! + w * peakY[ci]!;
    }
  }
  if (base.some((y) => !Number.isFinite(y)))
    throw new Error("The blood transect extends beyond the native liquid.");
  const errorMm = Math.max(
    ...base.map((y, i) =>
      Math.max(
        Math.abs(y - section.baseline[i]![1]),
        Math.abs(peak[i]! - section.peak[i]![1]),
      ),
    ),
  );
  return { x, base, peak, errorMm };
}

function nativeSurface(
  subject: Group,
  definition: BloodSection["arms"]["warm"],
) {
  const name = definition.mesh;
  const node = subject.getObjectByName(name);
  if (!(node instanceof Mesh))
    throw new Error("Missing continuous liquid mesh: " + name);
  const index = node.morphTargetDictionary?.[definition.target];
  if (index === undefined || !node.morphTargetInfluences)
    throw new Error("Missing native pressure-relief target: " + name);
  return { mesh: node, index, weights: node.morphTargetInfluences };
}

// A finite diffused laboratory source produces matched reflections. A Gaussian
// radiance distribution models the feathered edges of its diffusion screen.
function illuminateLiquids(
  mesh: Mesh,
  centers: [Vector3, Vector3],
  radius: number,
) {
  for (const mat of Array.isArray(mesh.material)
    ? mesh.material
    : [mesh.material]) {
    if (
      !(mat instanceof MeshStandardMaterial) ||
      mat.userData.pairedBloodLights
    )
      continue;
    mat.userData.pairedBloodLights = true;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.warmOrigin = { value: centers[0] };
      shader.uniforms.coolOrigin = { value: centers[1] };
      shader.uniforms.dishRadius = { value: radius };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 labPosition;",
        )
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nlabPosition=(modelMatrix*vec4(transformed,1.)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 labPosition;uniform vec3 warmOrigin,coolOrigin;uniform float dishRadius;",
        )
        .replace(
          "#include <opaque_fragment>",
          `
          vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          vec3 lp=(labPosition-(labPosition.x<0.?warmOrigin:coolOrigin))/dishRadius;
          vec2 hit=lp.xz+ray.xz*((1.0-lp.y)/max(ray.y,.001));
          vec2 screen=vec2((hit.x+.16)/1.32,(hit.y+.12*hit.x+2.08)/.48);
          float softbox=exp(-dot(screen,screen));
          float fresnel=.0204+.9796*pow(1.-clamp(dot(normal,eye),0.,1.),5.);
          outgoingLight+=vec3(1.40,1.33,1.28)*fresnel*softbox*smoothstep(.02,.15,ray.y);
          #include <opaque_fragment>
        `,
        );
    };
    mat.customProgramCacheKey = () => "matched-liquid-softbox-v2";
    mat.needsUpdate = true;
  }
}

function heightMm(profile: RegisteredProfile, relief: number) {
  return Math.max(
    0,
    ...profile.base.map((y, i) => (profile.peak[i]! - y) * relief),
  );
}

function paintProfiles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  profiles: RegisteredProfile[],
  temperatures: (number | null)[],
  reliefs: number[],
) {
  const narrow = width < 510;
  const gutter = narrow ? 8 : 16,
    gap = narrow ? 6 : 12,
    boxWidth = (width - 2 * gutter - gap) / 2;
  const heightPx = Math.max(54, Math.min(83, 0.19 * height));
  const top = Math.max(6, Math.min(12, 0.018 * height));
  const inset = narrow ? 8 : 14;
  const textSize = narrow ? 10 : 13;
  for (let i = 0; i < 2; i++) {
    const left = gutter + i * (boxWidth + gap),
      profile = profiles[i]!,
      x0 = left + inset;
    const plotWidth = boxWidth - 2 * inset;
    const pxPerMm = plotWidth / (profile.x.at(-1)! - profile.x[0]!);
    const zeroY = top + heightPx - (narrow ? 12 : 17),
      relief = reliefs[i]!;
    ctx.fillStyle = "#102932f0";
    ctx.strokeStyle = "#517078";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(left, top, boxWidth, heightPx, 7);
    ctx.fill();
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#edf4f3";
    ctx.textAlign = "left";
    ctx.font = `600 ${textSize}px system-ui,sans-serif`;
    const temp = temperatures[i],
      label = i ? "Cooling" : "Warm";
    ctx.fillText(
      label + (temp == null ? "" : " · " + temp.toFixed(2) + " °C"),
      x0,
      top + 12,
    );
    ctx.font = `500 ${textSize - 1}px system-ui,sans-serif`;
    ctx.textAlign = "right";
    ctx.fillStyle = "#aad2dc";
    ctx.fillText(
      (narrow ? "" : "Rise ") + heightMm(profile, relief).toFixed(2) + " mm",
      left + boxWidth - inset,
      top + 12,
    );
    ctx.beginPath();
    ctx.moveTo(x0, zeroY);
    ctx.lineTo(x0 + plotWidth, zeroY);
    ctx.strokeStyle = "#7b8991";
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    // The same px/mm applies on both axes, in both tiles, at every seek and viewport size.
    const line = new Path2D();
    for (let k = 0; k < profile.x.length; k++) {
      const y =
        profile.base[k]! + (profile.peak[k]! - profile.base[k]!) * relief;
      const px = x0 + (profile.x[k]! - profile.x[0]!) * pxPerMm,
        py = zeroY - y * pxPerMm;
      if (k === 0) line.moveTo(px, py);
      else line.lineTo(px, py);
    }
    const fill = new Path2D(line);
    fill.lineTo(x0 + plotWidth, zeroY + 2);
    fill.lineTo(x0, zeroY + 2);
    fill.closePath();
    ctx.fillStyle = "#9b343d";
    ctx.fill(fill);
    ctx.strokeStyle = "#f1a492";
    ctx.lineWidth = 1.8;
    ctx.stroke(line);
    // A right-angle metric ruler states the match without vertically exaggerating the relief.
    const barX = x0 + plotWidth - pxPerMm,
      barY = top + heightPx - 4;
    ctx.beginPath();
    ctx.moveTo(barX, barY);
    ctx.lineTo(barX + pxPerMm, barY);
    ctx.lineTo(barX + pxPerMm, barY - pxPerMm);
    ctx.strokeStyle = "#abc5c6";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#b5caca";
    ctx.font = `500 ${narrow ? 8 : 10}px system-ui,sans-serif`;
    ctx.fillText("1 mm", barX - 3, barY + 2);
    ctx.textAlign = "left";
    ctx.fillText(
      narrow ? "Side profile" : "Registered side profile",
      x0,
      barY + 2,
    );
  }
}

/** Two identical open liquid meshes share pressure, chamber lighting, camera, and metric transect. */
export function armstrongBloodView(
  spec: BloodSection,
  template: Group,
): AnatomyStage {
  const subject = template.clone(true),
    root = new Group(),
    metric = new Group();
  subject.userData.sharedAtlas = true;
  subject.updateMatrixWorld(true);
  const warm = nativeSurface(subject, spec.arms.warm),
    cool = nativeSurface(subject, spec.arms.cool);
  const clip = template.animations.find((c) => c.name === spec.clipName);
  if (
    !clip ||
    [warm, cool].some(
      (s) =>
        !clip.tracks.some(
          (t) =>
            PropertyBinding.parseTrackName(t.name).nodeName === s.mesh.name,
        ),
    )
  )
    throw new Error("The thermal comparison lacks its native shape animation.");
  const origins: [Triple, Triple] = [
    spec.landmarks.warmCenter,
    spec.landmarks.coolCenter,
  ];
  const profiles = [
    transect(warm.mesh, warm.index, origins[0], spec.section),
    transect(cool.mesh, cool.index, origins[1], spec.section),
  ];
  const target = v(...spec.camera.target),
    direction = v(...spec.camera.direction).normalize();
  const right = v(0, 1, 0).cross(direction).normalize(),
    up = direction.clone().cross(right);
  // Re-center the native specimen in the space beneath the instrument strip.
  target.addScaledVector(up, 0.0035);
  const lo = v(...spec.bounds.min),
    hi = v(...spec.bounds.max),
    span = hi.clone().sub(lo);
  const scale = 4 / Math.max(span.x, span.y, span.z);
  const toView = (p: Triple) =>
    v(...p)
      .sub(target)
      .multiplyScalar(scale);
  metric.scale.setScalar(scale);
  metric.position.copy(target).multiplyScalar(-scale);
  metric.add(subject);
  root.add(metric);
  root.updateMatrixWorld(true);
  const centers: [Vector3, Vector3] = [toView(origins[0]), toView(origins[1])];
  for (const s of [warm, cool])
    illuminateLiquids(
      s.mesh,
      centers,
      (scale * spec.arms.warm.sampleRadiusMm) / 1000,
    );
  const labels: Landmark[] = [
    { label: "Warm specimen", point: centers[0], side: "left" },
    { label: "Cooling specimen", point: centers[1], side: "right" },
  ];
  const lumen =
    spec.landmarks.intravascularCells ?? spec.landmarks.confinedVessel;
  if (lumen)
    labels.push({
      label: "Intact vessel",
      point: toView(lumen),
      side: "right",
    });
  const temperatures: [number | null, number | null] = [null, null],
    reliefs: [number, number] = [0, 0];
  const extent = (axis: Vector3) => {
    let r = 0;
    for (const x of [lo.x, hi.x])
      for (const y of [lo.y, hi.y])
        for (const z of [lo.z, hi.z])
          r = Math.max(r, Math.abs(toView([x, y, z]).dot(axis)));
    return r * 2;
  };
  const defaultPose = spec.section.baseline;
  return {
    root,
    labels,
    orthographic: true,
    studioReflections: true,
    width: extent(right) * 1.03,
    height: extent(up) * 1.24,
    viewDirection: direction,
    zoom: [1, 1],
    paintInstrument: (ctx, w, h) =>
      paintProfiles(ctx, w, h, profiles, temperatures, reliefs),
    setRoute() {},
    update({ ambientKpa, bloodThermal }: JourneyFrame) {
      const valid =
        typeof ambientKpa === "number" &&
        Number.isFinite(ambientKpa) &&
        ambientKpa > 0;
      const state = valid
        ? bloodThermal && Math.abs(bloodThermal.sampleKpa - ambientKpa) < 1e-7
          ? bloodThermal
          : bloodThermalAt(ambientKpa, 0)
        : null;
      for (const [i, s] of [warm, cool].entries()) {
        const branch = i ? state?.cool : state?.warm;
        const r =
          branch?.possible &&
          Number.isFinite(branch.relief) &&
          branch.marginKpa > 0
            ? Math.max(0, Math.min(1, branch.relief))
            : 0;
        reliefs[i] = r;
        s.weights[s.index] = r;
        temperatures[i] = branch?.temperatureC ?? null;
      }
      if (labels[2])
        labels[2].label = state
          ? `Intact vessel · ${state.vesselKpa.toFixed(2)} kPa`
          : "Intact vessel";
      root.userData.blood = {
        available: !!state,
        samplePossible: state?.warm.possible ?? null,
        vesselPossible: state ? state.vesselMarginKpa >= 0 : null,
        sampleVaporVisible: reliefs[0] > 0,
        localRelief: reliefs[0],
        vaporInterfaces: reliefs.filter((r) => r > 0).length,
        vesselVaporInterfaces: 0,
        warmRelief: reliefs[0],
        coolRelief: reliefs[1],
        warmHeightMm: heightMm(profiles[0]!, reliefs[0]),
        coolHeightMm: heightMm(profiles[1]!, reliefs[1]),
        profileSpanMm: defaultPose.at(-1)![0] - defaultPose[0]![0],
        profileMetadataErrorMm: Math.max(...profiles.map((p) => p.errorMm)),
      };
    },
  };
}

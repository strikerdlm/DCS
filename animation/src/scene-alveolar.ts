import {
  AnimationMixer,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import {
  gasCloud,
  stamp,
  type ArterialRoute,
  type JourneyFrame,
  type Landmark,
  type Stage,
  type Triple,
  v,
} from "./scene-shared";

const laneNames = ["upper", "middle", "lower"] as const;
export interface AlveolarGeometry {
  metersPerMicrometer: number;
  bounds: { min: Triple; max: Triple };
  camera: { direction: Triple; target: Triple };
  routes: Record<string, Triple[]>;
  landmarks: Record<string, Triple>;
  radiusUm: Record<string, number[]>;
  routeMetrics: Record<
    string,
    { outflowStartFraction: number; afferentEndFraction?: number }
  >;
  conditionalAVNode: string;
  clipName: string;
  clipDurationSec: number;
}

/** Arc-length lookup on the exact exported polyline. Cubic smoothing can leave a curved lumen. */
class PulmonaryPath {
  readonly points: Vector3[];
  readonly distances: number[] = [0];
  readonly length: number;
  constructor(points: Triple[]) {
    if (points.length < 2)
      throw new Error("A septal route requires two or more stations.");
    this.points = points.map((p) => v(...p));
    for (let i = 1; i < points.length; i++)
      this.distances.push(
        this.distances[i - 1]! +
          this.points[i]!.distanceTo(this.points[i - 1]!),
      );
    this.length = this.distances.at(-1)!;
  }
  sample(fraction: number, point: Vector3, tangent?: Vector3) {
    const dist = Math.min(1, Math.max(0, fraction)) * this.length;
    let lo = 0,
      hi = this.points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (this.distances[mid]! <= dist) lo = mid;
      else hi = mid;
    }
    const t =
      (dist - this.distances[lo]!) /
      (this.distances[hi]! - this.distances[lo]! || 1);
    point.lerpVectors(this.points[lo]!, this.points[hi]!, t);
    tangent?.subVectors(this.points[hi]!, this.points[lo]!).normalize();
  }
}

/** Independent metric cutaway. All free-gas positions and radii come from the local transport solver. */
export function alveolarView(
  data: AlveolarGeometry,
  template: Group,
): Stage & { setRoute: (value: ArterialRoute) => void } {
  const root = new Group(),
    space = new Group(),
    subject = template.clone(true);
  subject.userData.sharedAtlas = true;
  root.add(space);
  space.add(subject);
  const lo = v(...data.bounds.min),
    hi = v(...data.bounds.max),
    dimensions = hi.clone().sub(lo);
  const mid = hi.clone().add(lo).multiplyScalar(0.5);
  const scale = 3.85 / dimensions.x,
    micron = data.metersPerMicrometer;
  space.scale.setScalar(scale);
  space.position.copy(mid).multiplyScalar(-scale);
  root.updateMatrixWorld(true);
  const toView = (metric: Vector3) =>
    metric.clone().multiplyScalar(scale).add(space.position);
  const landmark = (name: string) => toView(v(...data.landmarks[name]!));
  const paths = laneNames.map((n) => new PulmonaryPath(data.routes[n]!));
  const proximal = new PulmonaryPath(data.routes.proximalInlet!);
  const bypass = new PulmonaryPath(data.routes.conditionalAV!);
  const exchangePaths = laneNames.map(
    (n) => new PulmonaryPath(data.routes["exchange_" + n]!),
  );
  const bypassWall = subject.getObjectByName(data.conditionalAVNode)!;
  if (!bypassWall)
    throw new Error("The conditional pulmonary vessel is missing.");
  bypassWall.visible = false;
  // The hypothetical vessel runs behind neighboring septa. A thin intraluminal
  // guide identifies its continuous course when the rest of the wall is occluded.
  const bypassGuide = new Line(
    new BufferGeometry().setFromPoints(bypass.points),
    new LineDashedMaterial({
      color: "#a0cccc",
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.44,
      dashSize: 4 * micron,
      gapSize: 3 * micron,
    }),
  );
  bypassGuide.name = "Conditional AV vessel · registered lumen";
  bypassGuide.computeLineDistances();
  bypassGuide.renderOrder = 5;
  bypassGuide.visible = false;
  space.add(bypassGuide);
  const clip = template.animations.find((a) => a.name === data.clipName);
  if (!clip || Math.abs(clip.duration - data.clipDurationSec) > 0.05)
    throw new Error("Missing or mismatched red-cell perfusion clip.");
  const mixer = new AnimationMixer(subject);
  mixer.clipAction(clip).play();
  const bloodCells: Object3D[] = [];
  subject.traverse((o) => {
    if (o instanceof Mesh && laneNames.includes(o.userData.channel))
      bloodCells.push(o);
  });
  if (!bloodCells.length) throw new Error("No registered septal red cells.");

  // Mesh capacity may increase with a newly supplied prescribed challenge.
  let gas = gasCloud(1, "tracking");
  const pose = new Object3D(),
    point = new Vector3(),
    tangent = new Vector3();
  const longAxis = v(1, 0, 0),
    cyan = new Color("#55efff"),
    outflow = new Color("#ffb05c");
  function installGas() {
    gas.material.depthTest = false;
    gas.renderOrder = 8;
    gas.name = "Intravascular nitrogen cavities · model inventory";
    space.add(gas);
  }
  installGas();
  const pairsPerSite = 1,
    symbols = exchangePaths.length * pairsPerSite;
  const violet = new MeshBasicMaterial({
    color: "#bc86ff",
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
  });
  const atoms = new InstancedMesh(
    new SphereGeometry(1, 12, 9),
    violet,
    symbols * 2,
  );
  atoms.frustumCulled = false;
  atoms.name = "Molecular N₂ flux · paired atoms";
  atoms.renderOrder = 9;
  space.add(atoms);
  const marker = new Vector3(),
    partner = new Vector3(),
    rbcPoint = new Vector3();
  const retained: {
    channel: number;
    center: Vector3;
    axis: Vector3;
    halfLength: number;
    radius: number;
    since: number | null;
  }[] = [];
  const occupied: typeof retained = [];
  const nativePose = (cell: Object3D) => ({
    pos: cell.position.clone(),
    rot: cell.quaternion.clone(),
    scale: cell.scale.clone(),
  });
  type NativePose = ReturnType<typeof nativePose>;
  const restorePose = (cell: Object3D, pose: NativePose) => {
    cell.position.copy(pose.pos);
    cell.quaternion.copy(pose.rot);
    cell.scale.copy(pose.scale);
  };
  const frozenSamples = new Map<
    number,
    { metric: Vector3; pose: NativePose }[]
  >();
  const originalPoses = new Map<Object3D, NativePose>();
  const labels: Landmark[] = [
    {
      label: "Septal capillary",
      point: landmark("septalCapillary"),
      side: "left",
    },
    {
      label: "Air–blood barrier",
      point: landmark("airBloodBarrier"),
      side: "right",
    },
  ];
  let route: ArterialRoute = "none";
  const referencePressure = landmark("septalCapillary");
  const lens = {
    active: false,
    point: new Vector3(),
    fieldWidth: 60 * micron * scale,
    rulerLength: 10 * micron * scale,
    title: "Capillary gas",
    scale: "10 µm",
  };
  function showRbcPerfusion(seconds: number, rate: number) {
    for (const [cell, pose] of originalPoses) restorePose(cell, pose);
    originalPoses.clear();
    const holds = new Map<Object3D, NativePose>();
    for (const plug of retained) {
      if (plug.since === null) continue;
      const clipTime = plug.since * rate;
      let samples = frozenSamples.get(clipTime);
      if (!samples) {
        mixer.setTime(clipTime);
        samples = bloodCells.map((cell) => ({
          pose: nativePose(cell),
          metric: space.worldToLocal(cell.getWorldPosition(new Vector3())),
        }));
        if (frozenSamples.size >= 48)
          frozenSamples.delete(frozenSamples.keys().next().value!);
        frozenSamples.set(clipTime, samples);
      }
      // A cell immediately upstream when the modelled plug arrested may hold
      // locally. Flow in neighboring channels and distal beds remains independent.
      let nearest = -1,
        distance = Infinity;
      for (let i = 0; i < bloodCells.length; i++) {
        if (bloodCells[i]!.userData.channel !== laneNames[plug.channel])
          continue;
        const offset = rbcPoint.subVectors(samples[i]!.metric, plug.center);
        const axial = offset.dot(plug.axis),
          radial = Math.sqrt(Math.max(0, offset.lengthSq() - axial * axial));
        if (
          axial < -(plug.halfLength + 3.5 * micron) &&
          axial > -(plug.halfLength + 24 * micron) &&
          -axial < distance &&
          radial < plug.radius + 4 * micron
        ) {
          nearest = i;
          distance = -axial;
        }
      }
      if (nearest >= 0) holds.set(bloodCells[nearest]!, samples[nearest]!.pose);
    }
    mixer.setTime(seconds * rate);
    for (const [cell, pose] of holds) {
      originalPoses.set(cell, nativePose(cell));
      restorePose(cell, pose);
    }
    // Native cell tracks are open-channel exemplars. Withhold an overlapping cell
    // in the occupied lumen segment, preserving its native trajectory elsewhere.
    subject.updateWorldMatrix(true, true);
    space.updateWorldMatrix(true, false);
    for (const cell of bloodCells) {
      cell.getWorldPosition(rbcPoint);
      space.worldToLocal(rbcPoint);
      cell.visible = !occupied.some((plug) => {
        const dx = rbcPoint.x - plug.center.x,
          dy = rbcPoint.y - plug.center.y,
          dz = rbcPoint.z - plug.center.z;
        const axial = dx * plug.axis.x + dy * plug.axis.y + dz * plug.axis.z;
        const radial2 = Math.max(
          0,
          dx * dx + dy * dy + dz * dz - axial * axial,
        );
        return (
          Math.abs(axial) < plug.halfLength + 3.5 * micron &&
          radial2 < (plug.radius + 2.5 * micron) ** 2
        );
      });
    }
  }
  function update(frame: JourneyFrame) {
    const state = frame.pulmonary;
    const showBypass = (state?.route ?? route) === "transpulmonary";
    bypassGuide.visible = bypassWall.visible = showBypass;
    const seconds = state?.available ? state.perfusionSec : 0;
    const showGas = !!state?.available && state.gasChallengeEnabled;
    let count = 0,
      anchorPriority = -1,
      lensPriority = -1,
      conditionalGas = 0,
      venousOutflowGas = 0,
      upstreamOfCut = 0,
      retainedUpstreamOfCut = 0;
    lens.active = false;
    retained.length = 0;
    occupied.length = 0;
    labels[0]!.label = "Septal capillary";
    labels[0]!.point.copy(referencePressure);
    labels.length = 2;
    if (showGas && state) {
      if (state.tracers.length > gas.instanceMatrix.count) {
        gas.removeFromParent();
        gas.geometry.dispose();
        gas.material.dispose();
        gas.dispose();
        gas = gasCloud(state.tracers.length, "tracking");
        installGas();
      }
      // All three numerical lanes share the same physical entry in the specimen.
      // Queued inlet challenges occupy the registered proximal stump in injection
      // order; anything beyond its cut face remains in the numerical inventory.
      for (const tracer of state.tracers) {
        if (
          tracer.status === "waiting" ||
          tracer.status === "dissolved" ||
          tracer.status === "passed" ||
          tracer.radiusUm <= 0 ||
          tracer.path === "pfo" ||
          (tracer.path === "transpulmonary" && !showBypass)
        )
          continue;
        const routePath =
          tracer.path === "transpulmonary" ? bypass : paths[tracer.channel];
        if (!routePath) continue;
        routePath.sample(tracer.progress, point, tangent);
        // Prolate ellipsoid: a²c = r³ conserves the computed free-gas volume.
        const radius = tracer.radiusUm * micron;
        const lateral = Math.min(
          radius,
          (tracer.lumenRadiusUm ?? tracer.radiusUm) * micron * 0.985,
        );
        const axial = radius ** 3 / lateral ** 2;
        if (tracer.path === "capillary" && tracer.upstreamDistanceUm > 0) {
          const distance = tracer.upstreamDistanceUm * micron;
          if (distance > proximal.length) {
            upstreamOfCut++;
            if (tracer.status === "retained") retainedUpstreamOfCut++;
            continue;
          }
          proximal.sample(1 - distance / proximal.length, point, tangent);
        }
        pose.position.copy(point);
        pose.quaternion.setFromUnitVectors(longAxis, tangent);
        pose.scale.set(axial, lateral, lateral);
        stamp(gas, count, pose);
        const routeName =
          tracer.path === "transpulmonary"
            ? "conditionalAV"
            : laneNames[tracer.channel]!;
        const venousOutflow =
          tracer.progress >= data.routeMetrics[routeName]!.outflowStartFraction;
        if (tracer.path === "transpulmonary") conditionalGas++;
        if (venousOutflow) {
          venousOutflowGas++;
          if (!labels[2])
            labels.push({
              label:
                tracer.path === "transpulmonary"
                  ? "Wider conduit · intact outflow"
                  : "Capillary · intact outflow",
              point: toView(point),
              side: "right",
            });
        }
        const inBed =
          tracer.path === "capillary" &&
          tracer.progress >
            (data.routeMetrics[routeName]!.afferentEndFraction ?? 0);
        const score = venousOutflow
          ? 4
          : inBed && tracer.status === "transiting"
            ? 3
            : inBed
              ? 2
              : tracer.progress > 0.01
                ? 1
                : 0;
        if (score > lensPriority) {
          lensPriority = score;
          lens.active = true;
          lens.point.copy(toView(point));
          lens.fieldWidth =
            Math.max(30, Math.min(65, tracer.radiusUm * 5.2)) * micron * scale;
          lens.title = venousOutflow
            ? "Venous outflow"
            : inBed
              ? "Septal capillary"
              : "Afferent vessel";
          lens.title += " · Ø " + (2 * tracer.radiusUm).toFixed(1) + " µm";
        }
        gas.setColorAt(count++, venousOutflow ? outflow : cyan);
        const body = {
          channel: tracer.channel,
          center: point.clone(),
          axis: tangent.clone(),
          halfLength: axial,
          radius: lateral,
          since: tracer.retainedSinceSec,
        };
        occupied.push(body);
        if (tracer.status === "retained") retained.push(body);
        const priority =
          tracer.status === "retained"
            ? tracer.retentionCause === "queue"
              ? 1
              : 2
            : 0;
        if (priority > anchorPriority) {
          anchorPriority = priority;
          labels[0]!.label =
            priority === 2
              ? "Retained free gas"
              : priority === 1
                ? "Upstream gas queue"
                : "Intravascular free gas";
          labels[0]!.point.copy(toView(point));
        }
      }
    }
    gas.count = count;
    gas.instanceMatrix.needsUpdate = true;
    if (gas.instanceColor) gas.instanceColor.needsUpdate = true;
    showRbcPerfusion(
      seconds,
      data.clipDurationSec /
        (state?.capillaryTransitSec ?? data.clipDurationSec),
    );
    const flux = state?.bloodToAlveolusPmolPerSec;
    const transfer =
      !!state?.available && typeof flux === "number" && Math.abs(flux) > 1e-12;
    atoms.count = transfer ? symbols * 2 : 0;
    if (!transfer) {
      labels[1]!.label = "Air–blood barrier";
      labels[1]!.point.copy(landmark("airBloodBarrier"));
    } else {
      labels[1]!.label =
        flux > 0 ? "Dissolved N₂ → alveolar air" : "Alveolar N₂ → blood";
      for (let j = 0; j < exchangePaths.length; j++) {
        const path = exchangePaths[j]!;
        for (let k = 0; k < pairsPerSite; k++) {
          const index = j * pairsPerSite + k;
          // Fixed representative symbols convey the direction of a signed molar flux.
          // Their spacing, molecular magnification and flight speed carry no calibration.
          const phase = (seconds * 0.83 + k / pairsPerSite + j * 0.21) % 1;
          path.sample(flux > 0 ? phase : 1 - phase, marker);
          const glyph =
            micron * 1.3 * Math.min(1, phase * 14, (1 - phase) * 14);
          partner
            .set(
              Math.cos(0.4 * j + seconds * 0.4),
              Math.sin(0.4 * j + seconds * 0.4),
              0.12,
            )
            .normalize()
            .multiplyScalar(glyph * 1.08);
          pose.scale.setScalar(glyph);
          pose.quaternion.identity();
          for (let atom = 0; atom < 2; atom++) {
            pose.position.copy(marker).addScaledVector(partner, atom ? 1 : -1);
            stamp(atoms, 2 * index + atom, pose);
          }
          if (j === 2 && k === 0) labels[1]!.point.copy(toView(marker));
        }
      }
      atoms.instanceMatrix.needsUpdate = true;
    }
    root.userData.transport = {
      freeGas: count,
      retained: retained.length,
      conditionalGas,
      venousOutflowGas,
      upstreamOfCut,
      retainedUpstreamOfCut,
      molecularPairs: atoms.count / 2,
      bloodCells: bloodCells.filter((cell) => cell.visible).length,
      conditionalConduit: bypassWall.visible,
      exchangeDirection: !transfer
        ? "none"
        : flux > 0
          ? "blood-to-air"
          : "air-to-blood",
    };
  }
  const cardiacTarget = toView(v(...data.camera.target));
  return {
    root,
    labels,
    width: dimensions.x * scale * 1.06,
    height: dimensions.y * scale * 1.12,
    depth: dimensions.z * scale * 0.5,
    viewDirection: v(...data.camera.direction).normalize(),
    zoom: [1.05, 1],
    scaleBar: {
      length: 50 * micron * scale,
      point: referencePressure,
      label: "50 µm",
    },
    lens,
    flight(p, target) {
      const q = Math.min(1, Math.max(0, (p - 0.23) / 0.4));
      target.copy(cardiacTarget);
      return 1.07 - 0.095 * q;
    },
    setRoute(value) {
      route = value;
      bypassGuide.visible = bypassWall.visible = value === "transpulmonary";
    },
    update,
  };
}

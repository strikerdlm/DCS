import {
  CatmullRomCurve3,
  CurvePath,
  LineCurve3,
  Group,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  TubeGeometry,
  ConeGeometry,
  InstancedMesh,
  Vector3,
  Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  type ArterialRoute,
  type JourneyFrame,
  type Landmark,
  type Stage,
  type Triple,
  TAU,
  gasCloud,
  seeded,
  stamp,
  v,
} from "./scene-shared";
import { armstrongBloodView, type BloodSection } from "./scene-armstrong-blood";
import { cerebralLumen } from "./scene-cerebral";
import { thoracicSection } from "./scene-spinal";
import { alveolarView, type AlveolarGeometry } from "./scene-alveolar";

type AssetKey = "body" | "thorax" | "knee" | "cns" | "oral";
type ModelKey = AssetKey | "alveolar" | "armstrong-blood";
interface AssetDescription {
  bounds: { min: Triple; max: Triple };
  routes: Record<string, Triple[]>;
  landmarks: Record<string, Triple>;
}
type Atlas = Record<AssetKey, AssetDescription>;
const assetForChapter: Record<number, AssetKey> = {
  3: "body",
  4: "knee",
  5: "thorax",
  6: "thorax",
  7: "cns",
};
const base = new URL("meshes/", document.baseURI);
const loader = new GLTFLoader();

export class AnatomyAssets {
  private descriptions?: Promise<Atlas>;
  private models = new Map<ModelKey, Promise<Group>>();
  private alveolarDescription?: Promise<AlveolarGeometry>;
  private bloodDescription?: Promise<BloodSection>;
  getBloodDescription() {
    if (!this.bloodDescription) {
      this.bloodDescription = fetch(new URL("armstrong-blood.json", base))
        .then((response) => {
          if (!response.ok)
            throw new Error("Blood specimen coordinates unavailable.");
          return response.json() as Promise<BloodSection>;
        })
        .catch((error) => {
          this.bloodDescription = undefined;
          throw error;
        });
    }
    return this.bloodDescription;
  }
  getAlveolarDescription() {
    if (!this.alveolarDescription) {
      this.alveolarDescription = fetch(new URL("alveolar.json", base))
        .then((response) => {
          if (!response.ok)
            throw new Error("Alveolar section geometry unavailable.");
          return response.json() as Promise<AlveolarGeometry>;
        })
        .catch((error) => {
          this.alveolarDescription = undefined;
          throw error;
        });
    }
    return this.alveolarDescription;
  }
  getMetadata(): Promise<Atlas> {
    if (!this.descriptions) {
      this.descriptions = fetch(new URL("anatomy.json", base))
        .then((response) => {
          if (!response.ok) throw new Error("Anatomy metadata unavailable");
          return response.json() as Promise<Atlas>;
        })
        .catch((error) => {
          this.descriptions = undefined;
          throw error;
        });
    }
    return this.descriptions;
  }
  getModel(key: ModelKey) {
    let promise = this.models.get(key);
    if (!promise) {
      promise = loader
        .loadAsync(new URL(key + ".glb", base).href)
        .then((gltf) => {
          gltf.scene.animations = gltf.animations;
          return gltf.scene;
        });
      promise = promise.catch((error) => {
        this.models.delete(key);
        throw error;
      });
      this.models.set(key, promise);
    }
    return promise;
  }
  /** GLTF scene clones share underlying geometry, materials and textures. */
  release(dispose: (root: Group) => void) {
    for (const promise of this.models.values())
      void promise.then(dispose, () => {});
    this.models.clear();
  }
}

interface PathLayer {
  root: Group;
  animate: (frame: JourneyFrame) => void;
}
const venousTint = new Color("#42e5df");
const arterialTint = new Color("#ffac59");
function routeLayer(
  points: Triple[],
  count: number,
  span: number,
  end: "filter" | "continue" | "cerebral",
  arterialFrom?: Triple | "start",
): PathLayer {
  const root = new Group();
  if (points.length < 2) return { root, animate: () => {} };
  const coordinates = points.map((p) => v(...p));
  const sampled = new CurvePath<Vector3>();
  if (end === "cerebral") {
    for (let i = 1; i < coordinates.length; i++)
      sampled.add(new LineCurve3(coordinates[i - 1]!, coordinates[i]!));
  }
  const curve =
    end === "cerebral"
      ? sampled
      : new CatmullRomCurve3(coordinates, false, "centripetal");
  const steps = 128;
  let threshold = arterialFrom === "start" ? 0 : Infinity;
  if (Array.isArray(arterialFrom)) {
    const at = v(...arterialFrom),
      samples = curve.getSpacedPoints(steps);
    let best = Infinity;
    samples.forEach((p, i) => {
      const d = p.distanceToSquared(at);
      if (d < best) {
        threshold = i / steps;
        best = d;
      }
    });
  }
  const rail = new TubeGeometry(curve, steps, span * 0.00175, 5, false);
  const colors = new Float32Array(rail.getAttribute("position").count * 3);
  for (let i = 0; i <= steps; i++) {
    const tint = i / steps >= threshold ? arterialTint : venousTint;
    for (let j = 0; j < 6; j++) tint.toArray(colors, (i * 6 + j) * 3);
  }
  rail.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const ink = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.76,
    depthTest: false,
    depthWrite: false,
  });
  const line = new Mesh(rail, ink);
  line.renderOrder = 4;
  // Fixed directional markers denote flow orientation, separate from the moving bubbles.
  const arrowCount = 3;
  const arrows = new InstancedMesh(
    new ConeGeometry(span * 0.006, span * 0.019, 10),
    new MeshBasicMaterial({
      transparent: true,
      opacity: 0.86,
      depthTest: false,
      depthWrite: false,
    }),
    arrowCount,
  );
  const up = v(0, 1, 0),
    tangent = new Vector3(),
    arrow = new Object3D();
  for (let i = 0; i < arrowCount; i++) {
    const u = (i + 0.67) / (arrowCount + 0.2);
    curve.getPointAt(u, arrow.position);
    curve.getTangentAt(u, tangent);
    arrow.quaternion.setFromUnitVectors(up, tangent);
    stamp(arrows, i, arrow);
    arrows.setColorAt(i, u >= threshold ? arterialTint : venousTint);
  }
  arrows.renderOrder = 5;
  arrows.frustumCulled = false;
  const dots = gasCloud(count, "tracking");
  for (let i = 0; i < count; i++) dots.setColorAt(i, venousTint);
  dots.material.depthTest = false;
  dots.renderOrder = 6;
  root.add(line, arrows, dots);
  const pose = new Object3D();
  const endPoint = points.at(-1)!;
  // Fixed identities, offsets and minor timing differences keep concurrent
  // representatives distinguishable. Their clock has no haemodynamic units.
  const phases = Array.from(
    { length: count },
    (_, i) => (i + 0.24 + 0.15 * Math.sin(i * 3.27)) / count,
  );
  root.name = "X-ray flow overlay";
  return {
    root,
    animate({ time, progress, vgeIllustrationPossible }) {
      dots.visible = vgeIllustrationPossible === true;
      arrows.visible = dots.visible;
      ink.opacity = dots.visible ? 0.76 : 0.2;
      if (!dots.visible) return;
      for (let i = 0; i < count; i++) {
        // One illustrative cerebral transit exits the resolved proximal ACA.
        // Downstream impaction cannot be localized on these large-vessel meshes.
        const phase =
          end === "cerebral"
            ? Math.min(1, progress / 0.55)
            : (time / (6.8 + 0.39 * Math.sin(i * 1.72)) + phases[i]!) % 1;
        const t = end === "filter" ? Math.min(1, phase / 0.85) : phase;
        if (t === 1) pose.position.set(...endPoint);
        else curve.getPointAt(t, pose.position);
        const fadeIn = Math.min(1, 0.08 + phase * 16);
        // Filtered emboli arrest and shrink at the pulmonary bed; no onward trace.
        const fadeOut =
          end === "filter"
            ? Math.min(1, (1 - phase) / 0.23)
            : Math.min(1, (1 - phase) * 14);
        pose.scale.setScalar(
          span *
            (end === "cerebral" ? 0.0065 : 0.0135) *
            (i === 0 ? 1.26 : 0.78 + (i % 3) * 0.11) *
            Math.max(0, fadeIn * fadeOut),
        );
        stamp(dots, i, pose);
        dots.setColorAt(i, t >= threshold ? arterialTint : venousTint);
      }
      dots.instanceMatrix.needsUpdate = true;
      dots.instanceColor!.needsUpdate = true;
    },
  };
}

/** Fixed teaching symbols represent an illustrative high-load pulmonary branch. */
function pulmonaryCluster(
  center: Triple,
  span: number,
  radius: number,
  count: number,
  spread: Triple,
  label: string,
): PathLayer {
  const root = new Group(),
    gas = gasCloud(count),
    pose = new Object3D(),
    rnd = seeded(117);
  gas.material.depthTest = false;
  gas.renderOrder = 5;
  root.name = label;
  root.add(gas);
  const pockets = Array.from({ length: count }, (_, i) => {
    const angle = TAU * (i * 0.38197);
    return {
      point: v(
        center[0] + spread[0] * Math.cos(angle) * span * rnd(),
        center[1] + spread[1] * Math.sin(angle) * span * rnd(),
        center[2] + spread[2] * span * (rnd() - 0.5),
      ),
      radius: radius * (0.5 + rnd() * 0.52) * span,
    };
  });
  return {
    root,
    animate({ vgeIllustrationPossible }) {
      gas.visible = vgeIllustrationPossible === true;
      if (!gas.visible) return;
      for (let i = 0; i < count; i++) {
        const pocket = pockets[i]!;
        pose.position.copy(pocket.point);
        pose.scale.setScalar(pocket.radius);
        stamp(gas, i, pose);
      }
      gas.instanceMatrix.needsUpdate = true;
    },
  };
}

export interface AnatomyStage extends Stage {
  setRoute: (choice: ArterialRoute) => void;
}

export async function anatomy(
  index: number,
  cache: AnatomyAssets,
): Promise<AnatomyStage> {
  if (index === 8) {
    const [specimen, model] = await Promise.all([
      cache.getBloodDescription(),
      cache.getModel("armstrong-blood"),
    ]);
    return armstrongBloodView(specimen, model);
  }
  const key = assetForChapter[index]!;
  const [metadata, template, micro] = await Promise.all([
    cache.getMetadata(),
    cache.getModel(key),
    index === 5
      ? Promise.all([
          cache.getAlveolarDescription(),
          cache.getModel("alveolar"),
        ]).then(([data, model]) => alveolarView(data, model))
      : undefined,
  ]);
  const spec = metadata[key],
    root = new Group(),
    space = new Group();
  const subject = template.clone(true);
  // Mark shared meshes so view teardown only frees each GLB asset once.
  subject.userData.sharedAtlas = true;
  space.add(subject);
  root.add(space);
  const lo = v(...spec.bounds.min),
    hi = v(...spec.bounds.max);
  const dimensions = hi.clone().sub(lo),
    center = hi.clone().add(lo).multiplyScalar(0.5);
  const span = Math.max(dimensions.y, dimensions.x, dimensions.z);
  if (!Number.isFinite(span) || span <= 0)
    throw new Error("Anatomy has invalid bounds");
  const scale = 3.2 / span;
  space.scale.setScalar(scale);
  space.position.copy(center).multiplyScalar(-scale);
  root.updateMatrixWorld(true);
  const labels: Landmark[] = [];
  const layers: PathLayer[] = [];
  const conditionalLayers = new Map<ArterialRoute, PathLayer>();
  const transform = (position: Triple) =>
    v(...position).applyMatrix4(space.matrixWorld);
  const addLabel = (
    label: string,
    point: Triple | undefined,
    side: "left" | "right",
  ) => {
    if (point) labels.push({ label, point: transform(point), side });
  };
  const show = (layer: PathLayer) => {
    layers.push(layer);
    space.add(layer.root);
    return layer;
  };
  const route = (
    id: string,
    count: number,
    finish: "continue" | "filter",
    arterialFrom?: Triple | "start",
  ) => {
    const points = spec.routes[id];
    if (!points?.length) throw new Error("No anatomy route for " + id);
    return show(routeLayer(points, count, span, finish, arterialFrom));
  };
  const landmarks = spec.landmarks;
  let activeRoute: ArterialRoute = "none";
  let refreshLabels = (_: JourneyFrame) => {};
  let select = (_: ArterialRoute) => {};
  switch (index) {
    case 3: {
      const vein = spec.routes.venous!;
      // Adjacent atlas views share the terminal IVC and atrial anchors. Register
      // them before extending the illustrated iliac return through the right heart.
      const pulmonary = metadata.thorax.routes.pulmonary!,
        offset = v(...vein.at(-1)!).sub(v(...pulmonary[1]!));
      const rightHeartToLung = pulmonary.slice(2).map(
        (p) =>
          v(...p)
            .add(offset)
            .toArray() as Triple,
      );
      show(routeLayer([...vein, ...rightHeartToLung], 11, span, "filter"));
      addLabel("Iliac vein → vena cava", vein[1], "left");
      addLabel("Right heart → lung", rightHeartToLung[3], "right");
      break;
    }
    case 4: {
      const site = landmarks.periarticular ?? spec.routes.periarticular?.[0];
      if (!site) throw new Error("Missing periarticular anchor");
      const gas = gasCloud(1),
        group = new Group(),
        pose = new Object3D();
      gas.material.depthTest = false;
      gas.renderOrder = 6;
      pose.position.set(...site);
      group.add(gas);
      show({
        root: group,
        animate({ bubble }) {
          gas.visible = !!bubble && bubble.phase !== "dissolved";
          if (!gas.visible || !bubble) return;
          // Constant 20x linear magnification of the single kinetic example.
          pose.scale.setScalar(bubble.radiusUm * 1e-6 * 20);
          stamp(gas, 0, pose);
          gas.instanceMatrix.needsUpdate = true;
        },
      });
      addLabel("Periarticular tissue", site, "left");
      addLabel("Patellar ligament", landmarks.tendon, "right");
      refreshLabels = ({ bubble }) => {
        labels[0]!.label =
          bubble && bubble.phase !== "dissolved"
            ? "Periarticular N₂ · 20×"
            : "Periarticular tissue";
      };
      break;
    }
    case 5: {
      route("pulmonary", 10, "filter");
      const path = spec.routes.pulmonary!;
      addLabel("Pulmonary vascular bed", path.at(-1), "right");
      addLabel("Right atrium", landmarks.right_atrium ?? path[0], "left");
      // A second, arrested group represents the high-load clinical branch.
      show(
        pulmonaryCluster(
          path.at(-1)!,
          span,
          0.01,
          6,
          [0.023, 0.019, 0.008],
          "High pulmonary bubble load",
        ),
      );
      break;
    }
    case 6: {
      // Venous return to the pulmonary filter continues when a parallel
      // illustrative right-to-left pathway has been selected.
      route("pulmonary", 9, "filter");
      for (const id of ["pfo", "transpulmonary"] as const)
        conditionalLayers.set(
          id,
          route(
            id,
            3,
            "continue",
            // Three distal waypoints illustrate the unresolved right-to-left bridge.
            // Change color on its venous-return side, after the arterial bed.
            id === "pfo"
              ? landmarks.septum
              : spec.routes.transpulmonary![spec.routes.pulmonary!.length + 2],
          ),
        );
      select = (choice: ArterialRoute) => {
        activeRoute = choice;
        conditionalLayers.forEach((layer, id) => {
          layer.root.visible = id === choice;
        });
        const pts = spec.routes[choice === "none" ? "pulmonary" : choice]!;
        labels.length = 0;
        if (choice === "none") {
          addLabel("Right heart", landmarks.right_atrium, "left");
          addLabel("Pulmonary filter", landmarks.pulmonary, "right");
          return;
        } else if (choice === "pfo") {
          addLabel(
            "Interatrial passage",
            landmarks.septum ?? pts[Math.floor(pts.length * 0.3)],
            "left",
          );
        } else {
          addLabel(
            "Transpulmonary passage",
            landmarks.pulmonary ?? pts[Math.floor(pts.length * 0.45)],
            "left",
          );
        }
        addLabel("Left atrium", landmarks.left_atrium ?? pts.at(-2), "right");
      };
      select(activeRoute);
      break;
    }
    case 7: {
      const cerebral = show(
        routeLayer(cerebralLumen, 1, span, "cerebral", "start"),
      );
      select = (choice) => {
        activeRoute = choice;
        cerebral.root.visible = choice !== "none";
      };
      select(activeRoute);
      const cord = landmarks.spinal ?? spec.routes.spinal?.at(-1);
      if (!cord) throw new Error("Missing spinal cord anchor");
      const section = thoracicSection(cord, span);
      show(section);
      addLabel("Left anterior cerebral a.", cerebralLumen.at(-1), "right");
      addLabel("Thoracic spinal cord", cord, "left");
      const actualCord = transform(cord),
        enlargedRegion = section.regionPoint
          .clone()
          .applyMatrix4(space.matrixWorld);
      const enlargedCenter =
        section.root.children[0]!.position.clone().applyMatrix4(
          space.matrixWorld,
        );
      refreshLabels = ({ progress }) => {
        const detail = progress >= 0.59;
        labels[0]!.label = detail
          ? "Cord section · enlarged"
          : "Left anterior cerebral a.";
        labels[0]!.point.copy(
          detail ? enlargedCenter : transform(cerebralLumen.at(-1)!),
        );
        labels[1]!.label = detail
          ? "Posterolateral white matter"
          : "Thoracic spinal cord";
        labels[1]!.point.copy(detail ? enlargedRegion : actualCord);
      };
      break;
    }
  }
  const smooth = (a: number, b: number, t: number) => {
    const q = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return q * q * (3 - 2 * q);
  };
  let flight: Stage["flight"];
  if (index === 3) {
    const knee = transform(landmarks.knee!);
    flight = (p, target) => {
      const q = smooth(0.55, 0.95, p);
      target.copy(knee).multiplyScalar(q);
      return 1.08 - 0.83 * q;
    };
  }
  if (index === 6) {
    const septum = transform(landmarks.septum!),
      bed = transform(landmarks.pulmonary!),
      cranial = transform(spec.routes.pfo!.at(-1)!);
    flight = (p, target) => {
      const atrial = smooth(0.02, 0.43, p),
        cephalad = smooth(0.6, 0.98, p);
      target
        .copy(activeRoute === "pfo" ? septum : bed)
        .multiplyScalar(atrial)
        .lerp(activeRoute === "none" ? bed : cranial, cephalad);
      return 1.05 - 0.42 * atrial - 0.12 * cephalad;
    };
  }
  if (index === 5) {
    const hilum = transform(landmarks.pulmonary!);
    flight = (p, target) => {
      const approach = smooth(0.025, 0.35, p);
      target.copy(hilum).multiplyScalar(approach);
      return 1.05 - 0.77 * approach;
    };
    select = (choice) => micro?.setRoute(choice);
  }
  if (index === 7) {
    const brain = transform(landmarks.cerebral!),
      cord = transform(landmarks.spinal!);
    flight = (p, target) => {
      const overview = smooth(0, 0.4, p),
        spinal = smooth(0.61, 0.92, p);
      target
        .copy(brain)
        .multiplyScalar(1 - overview)
        .addScaledVector(cord, spinal);
      return 0.53 + 0.56 * overview - 0.43 * spinal;
    };
  }
  return {
    root,
    labels,
    width: Math.max(1.0, dimensions.x * scale * 1.23),
    height: Math.max(1.4, dimensions.y * scale * 1.16),
    depth: dimensions.z * scale,
    flight,
    cutaway: micro ? { view: micro, start: 0.23, end: 0.36 } : undefined,
    zoom: [1.06, 0.98],
    setRoute: select,
    update(frame) {
      for (const layer of layers) if (layer.root.visible) layer.animate(frame);
      refreshLabels(frame);
      if (micro && frame.progress >= 0.23) micro.update(frame);
    },
  };
}

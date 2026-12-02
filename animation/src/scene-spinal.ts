import {
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  Vector3,
} from "three";
import { type JourneyFrame, type Triple, v } from "./scene-shared";

/** Enlarged transverse section, dorsal at the top of the inset, ventral at the bottom.
 * Drawn for orientation. No tract, vessel, lesion volume or subject-specific section was segmented.
 */
export function thoracicSection(anchor: Triple, span: number) {
  const root = new Group(),
    inset = new Group();
  const center = v(...anchor);
  const insetCenter = center
    .clone()
    .add(v(span * 0.145, span * 0.032, span * 0.045));
  inset.position.copy(insetCenter);
  const radius = span * 0.076;
  inset.scale.setScalar(radius);
  root.add(inset);

  const outer = new Shape();
  outer.moveTo(0, 0.66);
  outer.bezierCurveTo(-0.05, 0.8, -0.48, 0.78, -0.78, 0.55);
  outer.bezierCurveTo(-1.13, 0.26, -1.09, -0.3, -0.77, -0.52);
  outer.bezierCurveTo(-0.54, -0.71, -0.19, -0.8, -0.07, -0.68);
  outer.bezierCurveTo(-0.045, -0.47, -0.025, -0.29, 0, -0.22);
  outer.bezierCurveTo(0.025, -0.29, 0.045, -0.47, 0.07, -0.68);
  outer.bezierCurveTo(0.19, -0.8, 0.54, -0.71, 0.77, -0.52);
  outer.bezierCurveTo(1.09, -0.3, 1.13, 0.26, 0.78, 0.55);
  outer.bezierCurveTo(0.48, 0.78, 0.05, 0.8, 0, 0.66);

  const butterfly = new Shape();
  butterfly.moveTo(0, 0.085);
  butterfly.bezierCurveTo(-0.15, 0.09, -0.28, 0.34, -0.49, 0.57);
  butterfly.bezierCurveTo(-0.51, 0.44, -0.4, 0.2, -0.37, 0.07);
  butterfly.bezierCurveTo(-0.38, -0.01, -0.54, -0.05, -0.54, -0.12);
  butterfly.bezierCurveTo(-0.44, -0.11, -0.4, -0.1, -0.37, -0.14);
  butterfly.bezierCurveTo(-0.4, -0.23, -0.58, -0.37, -0.49, -0.46);
  butterfly.bezierCurveTo(-0.38, -0.52, -0.23, -0.48, -0.17, -0.34);
  butterfly.bezierCurveTo(-0.12, -0.21, -0.11, -0.07, 0, -0.06);
  butterfly.bezierCurveTo(0.11, -0.07, 0.12, -0.21, 0.17, -0.34);
  butterfly.bezierCurveTo(0.23, -0.48, 0.38, -0.52, 0.49, -0.46);
  butterfly.bezierCurveTo(0.58, -0.37, 0.4, -0.23, 0.37, -0.14);
  butterfly.bezierCurveTo(0.4, -0.1, 0.44, -0.11, 0.54, -0.12);
  butterfly.bezierCurveTo(0.54, -0.05, 0.38, -0.01, 0.37, 0.07);
  butterfly.bezierCurveTo(0.4, 0.2, 0.51, 0.44, 0.49, 0.57);
  butterfly.bezierCurveTo(0.28, 0.34, 0.15, 0.09, 0, 0.085);
  const section = (shape: Shape, color: string, depth: number, z: number) => {
    const mesh = new Mesh(
      new ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.014,
        bevelSegments: 2,
        curveSegments: 15,
      }),
      new MeshStandardMaterial({ color, roughness: 0.69, metalness: 0.02 }),
    );
    mesh.position.z = z;
    inset.add(mesh);
  };
  section(outer, "#ddc4a0", 0.16, 0);
  section(butterfly, "#946b74", 0.023, 0.171);
  const canal = new Mesh(
    new SphereGeometry(0.028, 16, 8),
    new MeshStandardMaterial({ color: "#455f64" }),
  );
  canal.position.set(0, 0.01, 0.204);
  inset.add(canal);
  // Amber identifies a region of interest in white matter. Its footprint has no physiological scale.
  const focus = new Mesh(
    new SphereGeometry(1, 28, 16),
    new MeshStandardMaterial({
      color: "#f3ac66",
      emissive: new Color("#a03b13"),
      emissiveIntensity: 0.23,
      roughness: 0.63,
    }),
  );
  focus.scale.set(0.13, 0.17, 0.012);
  focus.position.set(-0.57, 0.32, 0.186);
  inset.add(focus);
  const regionPoint = insetCenter
    .clone()
    .addScaledVector(focus.position, radius);
  const leader = new Line(
    new BufferGeometry().setFromPoints([
      center,
      insetCenter.clone().add(new Vector3(-radius * 0.93, 0, 0)),
    ]),
    new LineDashedMaterial({
      color: "#b7c7bb",
      dashSize: span * 0.006,
      gapSize: span * 0.004,
      depthTest: false,
    }),
  );
  leader.computeLineDistances();
  leader.renderOrder = 4;
  root.add(leader);
  return {
    root,
    regionPoint,
    animate({ progress }: JourneyFrame) {
      inset.visible = leader.visible = progress >= 0.43;
    },
  };
}

import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SeedBubbleState } from "../model/bubble";
import type { PulmonaryState } from "../model/pulmonary";
import type { bloodThermalAt } from "../model/armstrong";

export interface JourneyFrame {
  stage: number;
  progress: number;
  /** Elapsed presentation seconds. Never used as physical exposure time. */
  time: number;
  /** P0/P for a fixed amount of ideal gas at constant temperature. */
  boyleRatio?: number;
  /** Tissue nitrogen tension divided by ambient pressure. */
  tissueRatio?: number;
  /** Tissue concentration divided by its starting value, at constant solubility. */
  dissolvedFraction?: number;
  /** Body-experienced absolute pressure, kPa. */
  ambientKpa?: number;
  /** Two open liquids at the same pressure with independent prescribed thermal histories. */
  bloodThermal?: ReturnType<typeof bloodThermalAt>;
  /** Model permission for the 37 °C exposed-water phase reference. */
  ebullismPossible?: boolean;
  /** Explicit teaching scenario selection; no patient-level VGE observation or probability is inferred. */
  vgeIllustrationPossible?: boolean;
  /** One conditional tissue nucleus at the exposure clock. */
  bubble?: SeedBubbleState;
  /** Independent finite pulmonary transit demonstration at a fixed exposure snapshot. */
  pulmonary?: PulmonaryState;
}

export type Triple = [number, number, number];
export type ArterialRoute = "none" | "pfo" | "transpulmonary";
export interface Landmark {
  label: string;
  point: Vector3;
  side: "left" | "right";
}
export interface Stage {
  /** Parallel projection keeps registered specimens at the same scale under inspection. */
  orthographic?: boolean;
  /** An instrument drawn into the capture canvas, independent of optional atlas callouts. */
  paintInstrument?: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) => void;
  /** Reflections from a neutral studio illuminate optically smooth laboratory fluids. */
  studioReflections?: boolean;
  root: Group;
  labels: Landmark[];
  /** Schematic world-height and width of the subject at its resting pose. */
  height: number;
  width: number;
  depth?: number;
  /** Initial viewing direction away from the target. The default is anterior. */
  viewDirection?: Vector3;
  /** A chapter-specific camera move toward named landmarks in the normalized atlas. */
  flight?: (progress: number, target: Vector3) => number;
  /** Registered pulmonary territory, followed by a separately magnified microanatomy. */
  cutaway?: { view: Stage; start: number; end: number };
  /** A metric reference projected at the anatomical plane of interest. */
  scaleBar?: { length: number; point: Vector3; label: string };
  /** Live optical detail centered on the same rendered gas element as the overview. */
  lens?: {
    active: boolean;
    point: Vector3;
    fieldWidth: number;
    rulerLength: number;
    title: string;
    scale: string;
  };
  /** Proportion of resting field-of-view at the two ends of a chapter. */
  zoom: [number, number];
  update: (frame: JourneyFrame) => void;
}

export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const TAU = 2 * Math.PI;
export function seeded(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function surface(color: string, roughness = 0.46) {
  return new MeshStandardMaterial({ color, roughness, metalness: 0 });
}
export const unitBall = () => new SphereGeometry(1, 24, 16);

export function instanced(
  geometry: BufferGeometry,
  material: MeshStandardMaterial | ShaderMaterial,
  count: number,
) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  return mesh;
}
export function stamp(mesh: InstancedMesh, index: number, pose: Object3D) {
  pose.updateMatrix();
  mesh.setMatrixAt(index, pose.matrix);
}
export function connection(
  group: Group,
  coordinates: Triple[],
  radius: number,
  material: MeshStandardMaterial,
  steps = 40,
) {
  const curve = new CatmullRomCurve3(coordinates.map((p) => v(...p)));
  const mesh = new Mesh(
    new TubeGeometry(curve, steps, radius, 8, false),
    material,
  );
  group.add(mesh);
  return curve;
}
/** Static tube patches sharing one material and identity transforms can share a draw call. */
export function combineTubes(group: Group, name: string) {
  const parts = group.children.filter(
    (p): p is Mesh<TubeGeometry, MeshStandardMaterial> => p instanceof Mesh,
  );
  if (!parts.length) return;
  const geometry = mergeGeometries(parts.map((p) => p.geometry));
  const combined = new Mesh(geometry, parts[0]!.material);
  combined.name = name;
  for (const p of parts) {
    group.remove(p);
    p.geometry.dispose();
  }
  group.add(combined);
}
/** Fresnel rim and soft reflected key lights communicate an unfilled gas cavity. */
export function gasMaterial(
  palette: "neutral" | "tracking" | "vapor" = "neutral",
) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      rim: { value: new Color("#99ffed") },
      interior: { value: new Color("#70d9db") },
      marker: { value: palette === "tracking" ? 1 : 0 },
      vapor: { value: palette === "vapor" ? 1 : 0 },
    },
    vertexShader: `
      varying vec3 viewNormal;
      varying vec3 toEye;
      varying vec3 markColor;
      void main() {
        vec4 pos = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          pos = instanceMatrix * pos;
          n = normalize(mat3(instanceMatrix) * n);
        #endif
        vec4 mv = modelViewMatrix * pos;
        viewNormal = normalize(normalMatrix * n);
        toEye = -mv.xyz;
        markColor=vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          markColor=instanceColor;
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 rim;
      uniform vec3 interior;
      uniform float marker;
      uniform float vapor;
      varying vec3 viewNormal;
      varying vec3 toEye;
      varying vec3 markColor;
      void main() {
        vec3 n = normalize(viewNormal);
        vec3 eye = normalize(toEye);
        float f = pow(1.0 - max(0.0, dot(eye,n)), 2.35);
        float key = pow(max(0.0,dot(n,normalize(vec3(-0.43,0.62,0.66)))),36.0);
        float strip = pow(max(0.0,dot(n,normalize(vec3(0.62,-0.28,0.75)))),18.0);
        vec3 color = mix(interior,rim, f) + 1.1*key + vec3(0.15,0.40,0.55)*strip;
        color=mix(color,markColor*(0.80+2.5*f)+1.3*key,marker);
        color=mix(color,mix(vec3(0.62,0.65,0.96),vec3(1.0,0.88,1.0),f)+1.1*key,vapor);
        gl_FragColor = vec4(color, clamp(0.09+0.29*marker+0.12*vapor+0.89*f+0.76*key+0.30*strip,0.0,1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export function gasCloud(
  count: number,
  palette: "neutral" | "tracking" | "vapor" = "neutral",
) {
  const bubbles = instanced(unitBall(), gasMaterial(palette), count);
  bubbles.name = "Illustrative gas phase";
  bubbles.renderOrder = 2;
  return bubbles;
}
export function translucent(color: string, opacity: number) {
  const mat = surface(color);
  mat.transparent = true;
  mat.opacity = opacity;
  mat.depthWrite = false;
  mat.side = DoubleSide;
  return mat;
}
export const zeroScale = new Matrix4().makeScale(0, 0, 0);

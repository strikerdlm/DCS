import {
  Group,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
  Quaternion,
  Euler,
  Mesh,
  Raycaster,
} from "three";
import {
  type JourneyFrame,
  type Triple,
  TAU,
  gasMaterial,
  instanced,
  stamp,
  v,
  zeroScale,
} from "./scene-shared";

/** Water vapor is optically clear. Enlarged bent H₂O symbols identify the phase leaving the film. */
export function exposedMoisture(sites: Triple[], span: number, film: Mesh) {
  if (!sites.length)
    throw new Error("The oral model has no saliva-film landmarks.");
  const root = new Group();
  root.name = "Schematic H₂O phase change at the exposed saliva film";
  const count = sites.length;
  const domes = instanced(
    new SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2),
    gasMaterial("vapor"),
    count,
  );
  domes.name = "Transient water-vapor cavities seated in the saliva";
  const ball = new SphereGeometry(1, 14, 9);
  const oxygen = instanced(
    ball,
    new MeshStandardMaterial({
      color: "#bca2ff",
      emissive: "#33224c",
      roughness: 0.31,
    }),
    count * 2,
  );
  const hydrogen = instanced(
    ball,
    new MeshStandardMaterial({ color: "#faf4ff", roughness: 0.33 }),
    count * 4,
  );
  oxygen.name = "Oxygen centers of enlarged vapor H₂O symbols";
  hydrogen.name = "Hydrogen pairs of enlarged vapor H₂O symbols";
  root.add(domes, oxygen, hydrogen);
  const pose = new Object3D(),
    center = new Vector3(),
    offset = new Vector3(),
    orientation = new Quaternion(),
    angles = new Euler();
  const hAngle = (52.25 * Math.PI) / 180,
    sin = Math.sin(hAngle),
    cos = Math.cos(hAngle);
  // Export QA verifies baked metric coordinates. Intersect the final triangles
  // so an interface opens along the local slope, including after retopology.
  const ray = new Raycaster();
  const up = v(0, 1, 0),
    down = v(0, -1, 0);
  const sitesOnFilm = sites.map((p) => {
    const origin = film.localToWorld(v(p[0], p[1] + 0.01, p[2]));
    ray.set(origin, down);
    const hit = ray.intersectObject(film, false)[0];
    if (!hit?.face)
      throw new Error("A vapor anchor misses the exported saliva film.");
    const point = film.worldToLocal(hit.point),
      normal = hit.face.normal.clone();
    if (normal.y < 0) normal.negate();
    if (Math.abs(point.y - p[1]) > 0.00008)
      throw new Error("A vapor anchor has separated from the saliva film.");
    return {
      point,
      normal,
      rotation: new Quaternion().setFromUnitVectors(up, normal),
    };
  });
  const vaporMarker = new Vector3();
  return {
    root,
    vaporMarker,
    animate(frame: JourneyFrame) {
      const eligible =
        frame.ebullismPossible === true &&
        (frame.ambientKpa === undefined ||
          (Number.isFinite(frame.ambientKpa) && frame.ambientKpa > 0));
      domes.visible = oxygen.visible = hydrogen.visible = eligible;
      if (!eligible) return;
      let bestMarker = -1;
      vaporMarker.copy(sitesOnFilm[0]!.point);
      for (let i = 0; i < count; i++) {
        const { point: site, normal, rotation } = sitesOnFilm[i]!,
          phase = (frame.time * 0.38 + i * 0.6180339) % 1;
        // A liquid-vapor interface grows and opens. It never enters the venous tree.
        if (phase < 0.64) {
          const growth = Math.sin((Math.PI / 2) * Math.min(1, phase / 0.58));
          const radius =
            span * (0.024 + 0.002 * (i % 3)) * (0.06 + 0.94 * growth);
          pose.position.copy(site);
          pose.quaternion.copy(rotation);
          pose.scale.set(radius, radius * (0.56 + 0.31 * growth), radius);
          stamp(domes, i, pose);
        } else domes.setMatrixAt(i, zeroScale);
        for (let j = 0; j < 2; j++) {
          const k = i * 2 + j,
            release = (phase - 0.6 - j * 0.07) / 0.34;
          if (release <= 0 || release >= 1) {
            oxygen.setMatrixAt(k, zeroScale);
            hydrogen.setMatrixAt(2 * k, zeroScale);
            hydrogen.setMatrixAt(2 * k + 1, zeroScale);
            continue;
          }
          center
            .copy(site)
            .addScaledVector(normal, span * (0.018 + 0.111 * release));
          offset
            .set(
              span * (0.008 + 0.036 * release) * Math.sin(2.4 * i + 2.8 * j),
              0,
              span * 0.027 * release * Math.cos(i + 2.8 * j),
            )
            .applyQuaternion(rotation);
          center.add(offset);
          const radius =
            span * 0.012 * Math.min(1, release * 9, (1 - release) * 9);
          const weight = radius * (0.7 + release);
          if (weight > bestMarker) {
            bestMarker = weight;
            vaporMarker.copy(center);
          }
          pose.position.copy(center);
          pose.scale.setScalar(radius);
          stamp(oxygen, k, pose);
          angles.set(i + release, 0.54 * i + release * 1.2, 1.1 * j + 0.32 * i);
          orientation.setFromEuler(angles);
          for (let h = 0; h < 2; h++) {
            offset
              .set((h === 0 ? -1 : 1) * sin, cos, 0)
              .multiplyScalar(1.38 * radius)
              .applyQuaternion(orientation);
            pose.position.copy(center).add(offset);
            pose.scale.setScalar(radius * 0.59);
            stamp(hydrogen, 2 * k + h, pose);
          }
        }
      }
      for (const mesh of [domes, oxygen, hydrogen])
        mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

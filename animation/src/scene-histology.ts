import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import { seeded, v } from "./scene-shared";

/** Irregular closed skin strata. Adjacent strata share a matching undulating interface. */
export function skinStratum(top: boolean) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const warm = new Color(),
    base = top ? "#cb9180" : "#be8881";
  const skinTop = (x: number, z: number) =>
    0.96 + 0.022 * Math.sin(x * 2.2 + z) + 0.014 * Math.sin(z * 5 - x * 0.8);
  const junction = (x: number, z: number) =>
    skinTop(x, z) -
    0.082 -
    0.036 * Math.pow(0.5 + 0.5 * Math.sin(x * 13 + 1.4 * Math.sin(z * 7)), 2);
  const deep = (x: number, z: number) =>
    0.5 +
    0.053 * Math.sin(x * 3.2 - z * 1.7) +
    0.034 * Math.sin(x * 8.1 + z * 3.4);
  const hi = top ? skinTop : junction,
    lo = top ? junction : deep;
  function grid(
    cols: number,
    rows: number,
    sample: (u: number, t: number) => Vector3,
    reverse: boolean,
  ) {
    const offset = vertices.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const p = sample(i / cols, j / rows);
        vertices.push(p.x, p.y, p.z);
        warm
          .set(base)
          .multiplyScalar(
            0.95 +
              0.033 * Math.sin(p.x * 11 + p.z * 8 + p.y * 21) +
              0.024 * Math.sin(p.x * 36 - p.z * 9),
          );
        colors.push(warm.r, warm.g, warm.b);
        if (i >= cols || j >= rows) continue;
        const a = offset + j * (cols + 1) + i,
          b = a + 1,
          c = a + cols + 1,
          d = c + 1;
        if (reverse) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
  }
  for (const upper of [true, false])
    grid(
      72,
      22,
      (u, t) => {
        const x = (u - 0.5) * 3.15,
          z = (t - 0.5) * 1.45;
        return v(x, (upper ? hi : lo)(x, z), z);
      },
      upper,
    );
  for (const front of [true, false])
    grid(
      72,
      3,
      (u, t) => {
        const x = (u - 0.5) * 3.15,
          z = front ? 0.725 : -0.725;
        return v(x, lo(x, z) + (hi(x, z) - lo(x, z)) * t, z);
      },
      !front,
    );
  for (const right of [true, false])
    grid(
      20,
      3,
      (u, t) => {
        const x = right ? 1.575 : -1.575,
          z = (u - 0.5) * 1.45;
        return v(x, lo(x, z) + (hi(x, z) - lo(x, z)) * t, z);
      },
      right,
    );
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

type Face = Vector3[];
function clipPolyhedron(faces: Face[], normal: Vector3, d: number) {
  const kept: Face[] = [],
    cap: Vector3[] = [];
  for (const face of faces) {
    const output: Vector3[] = [];
    for (let k = 0; k < face.length; k++) {
      const a = face[k]!,
        b = face[(k + 1) % face.length]!;
      const da = a.dot(normal) - d,
        db = b.dot(normal) - d;
      if (da <= 0) output.push(a);
      if (da > 0 !== db > 0) {
        const point = a.clone().lerp(b, da / (da - db));
        output.push(point);
        if (!cap.some((p) => p.distanceToSquared(point) < 1e-12))
          cap.push(point);
      }
    }
    if (output.length > 2) kept.push(output);
  }
  if (cap.length > 2) {
    const center = cap
      .reduce((sum, p) => sum.add(p), new Vector3())
      .multiplyScalar(1 / cap.length);
    const along = cap[0]!.clone().sub(center).normalize(),
      across = normal.clone().cross(along).normalize();
    const angle = (p: Vector3) =>
      Math.atan2(
        p.clone().sub(center).dot(across),
        p.clone().sub(center).dot(along),
      );
    cap.sort((a, b) => angle(a) - angle(b));
    kept.push(cap);
  }
  return kept;
}

/** A bounded Voronoi partition yields a continuous cut plane through packed fat lobules. */
export function adiposeSection() {
  const rng = seeded(23777),
    seeds: Vector3[] = [],
    corners: Vector3[] = [];
  const sx = 3.14,
    sy = 0.86,
    sz = 1.43,
    mid = 0.115;
  const nx = 13,
    ny = 4,
    nz = 6;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        seeds.push(
          v(
            ((x + 0.16 + rng() * 0.68) / nx - 0.5) * sx,
            ((y + 0.12 + rng() * 0.76) / ny - 0.5) * sy + mid,
            ((z + 0.12 + rng() * 0.76) / nz - 0.5) * sz,
          ),
        );
      }
  for (let z = 0; z < 2; z++)
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++)
        corners.push(v((x - 0.5) * sx, (y - 0.5) * sy + mid, (z - 0.5) * sz));
  const initial = [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
  ].map((face) => face.map((i) => corners[i]!));
  const vertices: number[] = [],
    normals: number[] = [],
    colors: number[] = [];
  const color = new Color(),
    local = new Vector3(),
    normal = new Vector3(),
    edge = new Vector3();
  for (const seed of seeds) {
    const neighbors = seeds
      .filter((p) => p !== seed)
      .sort((a, b) => a.distanceToSquared(seed) - b.distanceToSquared(seed))
      .slice(0, 30);
    let faces = initial;
    for (const neighbor of neighbors) {
      const n = neighbor.clone().sub(seed).normalize();
      faces = clipPolyhedron(faces, n, (neighbor.dot(n) + seed.dot(n)) * 0.5);
    }
    color.setHSL(
      0.081 + 0.022 * rng(),
      0.49 + rng() * 0.16,
      0.56 + rng() * 0.15,
    );
    for (const face of faces) {
      const centroid = face
        .reduce((sum, p) => sum.add(p), new Vector3())
        .multiplyScalar(1 / face.length);
      normal
        .subVectors(face[1]!, face[0]!)
        .cross(edge.subVectors(face[2]!, face[0]!))
        .normalize();
      const front = normal.dot(edge.subVectors(centroid, seed)) > 0;
      if (!front) normal.negate();
      for (let j = 0; j < face.length; j++) {
        const a = face[j]!,
          b = face[(j + 1) % face.length]!;
        for (const [point, atRim] of [
          [centroid, false],
          [front ? a : b, true],
          [front ? b : a, true],
        ] as const) {
          local.copy(point).lerp(seed, atRim ? 0.052 : 0.019);
          vertices.push(local.x, local.y, local.z);
          local
            .subVectors(point, seed)
            .normalize()
            .lerp(normal, atRim ? 0.5 : 0.96)
            .normalize();
          normals.push(local.x, local.y, local.z);
          const f = atRim ? 0.89 : 1.05;
          colors.push(color.r * f, color.g * f, color.b * f);
        }
      }
    }
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  mesh.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return mesh;
}

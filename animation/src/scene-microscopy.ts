import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  Object3D,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import {
  type Stage,
  type Triple,
  TAU,
  combineTubes,
  connection,
  gasCloud,
  instanced,
  seeded,
  stamp,
  surface,
  translucent,
  unitBall,
  v,
} from "./scene-shared";
import { adiposeSection, skinStratum } from "./scene-histology";

/** All microscopic spaces have their own magnification. Positions are visual units. */
export function molecular(): Stage {
  const root = new Group();
  root.name = "Dissolved gas in water";
  const random = seeded(1499);
  const sphere = unitBall();
  const atom = instanced(sphere, surface("#34c6c2", 0.24), 48);
  const bond = instanced(
    new CylinderGeometry(1, 1, 1, 8),
    surface("#92efdc", 0.31),
    72,
  );
  const solventAtom = new SphereGeometry(1, 16, 12);
  const waterO = instanced(solventAtom, surface("#896a7f", 0.55), 76);
  const waterH = instanced(solventAtom, surface("#c9b4aa", 0.48), 152);
  root.add(atom, bond, waterO, waterH);
  const pose = new Object3D(),
    molecule = new Object3D(),
    point = new Vector3();
  const origin = v(-0.02, 0.07, 0.96);
  const backgroundPosition = () =>
    v((random() - 0.5) * 5.1, (random() - 0.5) * 3.4, random() * 2.8 - 2.4);
  // Leave the optically selected foreground molecule clear of background molecules.
  const centers = Array.from({ length: 24 }, (_, i) => {
    const c = backgroundPosition();
    return {
      p: i === 0 ? origin : c,
      scale: i === 0 ? 1 : 0.29 + random() * 0.25,
      phase: random() * TAU,
      angle: i === 0 ? -0.93 : random() * TAU,
    };
  });
  const water = Array.from({ length: 76 }, () => ({
    p: backgroundPosition(),
    a: random() * TAU,
    scale: 0.53 + random() * 0.37,
  }));
  const waterLabel = water[0]!;
  waterLabel.p.set(1.27, -0.54, 0.78);
  waterLabel.scale = 1.11;
  const waterAnchor = waterLabel.p.clone();
  function atomAt(x: number, y: number, z: number, radius: number) {
    point.set(x, y, z).applyMatrix4(molecule.matrix);
    pose.position.copy(point);
    pose.quaternion.copy(molecule.quaternion);
    pose.scale.setScalar(radius * molecule.scale.x);
  }
  return {
    root,
    height: 2.9,
    width: 4.8,
    zoom: [0.76, 1.04],
    labels: [
      { label: "Dissolved nitrogen · N₂", point: origin.clone(), side: "left" },
      { label: "Water · H₂O", point: waterAnchor, side: "right" },
    ],
    update({ time, dissolvedFraction = 1 }) {
      // Representative dissolved molecules. The tagged molecule is retained for inspection.
      const active = Math.max(
        1,
        Math.round(
          centers.length * Math.min(1, Math.max(0, dissolvedFraction)),
        ),
      );
      atom.count = active * 2;
      bond.count = active * 3;
      for (let i = 0; i < active; i++) {
        const { p, angle, scale, phase } = centers[i]!;
        molecule.position.copy(p);
        molecule.position.y +=
          Math.sin(time * 0.38 + phase) * (i === 0 ? 0.025 : 0.08);
        molecule.position.x +=
          Math.sin(time * 0.33 + phase) * (i === 0 ? 0.015 : 0.07);
        molecule.rotation.set(
          0.18 + 0.24 * Math.sin(time * 0.25 + phase),
          0.34,
          angle + 0.13 * Math.sin(time * 0.27 + phase),
        );
        molecule.scale.setScalar(scale);
        molecule.updateMatrix();
        for (let end = 0; end < 2; end++) {
          atomAt(0, (end - 0.5) * 0.73, 0, 0.255);
          stamp(atom, 2 * i + end, pose);
        }
        for (let b = 0; b < 3; b++) {
          atomAt((b - 1) * 0.071, 0, 0, 1);
          pose.scale.set(0.02, 0.4, 0.02).multiplyScalar(scale);
          stamp(bond, i * 3 + b, pose);
        }
      }
      // Bent water molecule, 104.5° H–O–H. Ball sizes and bond lengths are enlarged.
      for (let i = 0; i < water.length; i++) {
        const { p, a, scale } = water[i]!;
        molecule.position.copy(p);
        molecule.position.y += 0.035 * Math.sin(time * 0.52 + a);
        molecule.rotation.set(
          a + time * 0.06,
          0.3 * Math.sin(a),
          a + time * 0.09,
        );
        molecule.scale.setScalar(scale);
        molecule.updateMatrix();
        atomAt(0, 0, 0, 0.137);
        stamp(waterO, i, pose);
        const angle = (52.25 * Math.PI) / 180;
        for (let j = 0; j < 2; j++) {
          atomAt(
            (j ? 1 : -1) * 0.161 * Math.sin(angle),
            0.161 * Math.cos(angle),
            0,
            0.08,
          );
          stamp(waterH, 2 * i + j, pose);
        }
      }
      for (const group of [atom, bond, waterO, waterH])
        group.instanceMatrix.needsUpdate = true;
    },
  };
}

function bloodCell() {
  // Revolved biconcave disc: recessed center on both faces, thick peripheral rim.
  return new LatheGeometry(
    [
      new Vector2(0, -0.104),
      new Vector2(0.19, -0.115),
      new Vector2(0.4, -0.18),
      new Vector2(0.59, -0.245),
      new Vector2(0.76, -0.27),
      new Vector2(0.91, -0.205),
      new Vector2(0.985, -0.105),
      new Vector2(1, 0),
      new Vector2(0.985, 0.105),
      new Vector2(0.91, 0.205),
      new Vector2(0.76, 0.27),
      new Vector2(0.59, 0.245),
      new Vector2(0.4, 0.18),
      new Vector2(0.19, 0.115),
      new Vector2(0, 0.104),
    ],
    36,
  );
}
const vesselPoint = (u: number, a: number, r = 1) =>
  v(u, Math.sin(a) * r + 0.105 * u, Math.cos(a) * r);

function vesselWall(root: Group) {
  const pos: number[] = [],
    idx: number[] = [],
    color: number[] = [];
  const rings = 32,
    sides = 80,
    tone = new Color();
  for (let i = 0; i <= rings; i++) {
    const x = -2.25 + (i / rings) * 4.5;
    for (let j = 0; j <= sides; j++) {
      const a = 0.92 + (j / sides) * (TAU - 1.84);
      const radius =
        0.74 + 0.014 * Math.cos(x * 3 - a * 6) + 0.008 * Math.sin(x * 7 + a);
      pos.push(...vesselPoint(x, a, radius).toArray());
      tone
        .set("#976564")
        .multiplyScalar(0.69 + 0.16 * (1 + Math.cos(a * 13 + x * 2.4)));
      color.push(tone.r, tone.g, tone.b);
      if (i < rings && j < sides) {
        const k = i * (sides + 1) + j;
        idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
      }
    }
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(pos, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(color, 3));
  mesh.setIndex(idx);
  mesh.computeVertexNormals();
  const material = translucent("#ffffff", 0.93);
  material.vertexColors = true;
  const wall = new Mesh(mesh, material);
  wall.name = "Longitudinal vascular cutaway";
  root.add(wall);
  const rim = surface("#c88975");
  for (const a of [0.92, TAU - 0.92]) {
    connection(
      root,
      [-2.25, -1.45, -0.4, 0.65, 1.45, 2.25].map(
        (x) => vesselPoint(x, a, 0.75).toArray() as Triple,
      ),
      0.035,
      rim,
    );
  }
  for (const x of [-2.25, 2.25]) {
    connection(
      root,
      Array.from(
        { length: 25 },
        (_, i) =>
          vesselPoint(
            x,
            0.92 + (i / 24) * (TAU - 1.84),
            0.75,
          ).toArray() as Triple,
      ),
      0.028,
      rim,
    );
  }
  // Sparse flattened endothelial nuclei follow the curved intima.
  const nuclei = instanced(unitBall(), surface("#875366", 0.51), 40),
    pose = new Object3D(),
    random = seeded(227);
  for (let i = 0; i < nuclei.count; i++) {
    const a = 1.16 + random() * (TAU - 2.32);
    pose.position.copy(vesselPoint(-2.12 + 4.24 * random(), a, 0.716));
    pose.rotation.set(-a, 0, 0.09);
    pose.scale.set(0.145, 0.051, 0.024);
    stamp(nuclei, i, pose);
  }
  root.add(nuclei);
}
export function cellular(): Stage {
  const root = new Group();
  root.name = "Venule and adjacent tissue";
  vesselWall(root);
  const stroma = new Group(),
    weave = surface("#965e6a", 0.7),
    random = seeded(484);
  for (let f = 0; f < 50; f++) {
    const y = -0.77 - random() * 0.35,
      z = 0.27 + random() * 0.23,
      phase = random() * TAU;
    const line: Triple[] = Array.from({ length: 12 }, (_, j) => {
      const x = -2.18 + j * 0.394;
      return [
        x,
        y + x * 0.102 + 0.044 * Math.sin(x * 5 + phase),
        z + 0.04 * Math.sin(x * 4 + phase),
      ];
    });
    connection(stroma, line, 0.008 + random() * 0.006, weave, 30);
  }
  combineTubes(stroma, "Perivascular extracellular matrix");
  root.add(stroma);
  const cells = instanced(bloodCell(), surface("#b84649", 0.36), 15);
  const gas = gasCloud(1);
  cells.name = "Erythrocytes";
  root.add(cells, gas);
  const bubble = v(-0.37, -0.89, 0.58);
  const pose = new Object3D();
  return {
    root,
    height: 2.85,
    width: 5.5,
    zoom: [0.88, 1.04],
    labels: [
      {
        label: "Endothelial lining",
        point: v(-1.19, 0.47, 0.45),
        side: "left",
      },
      { label: "Reference gas pocket", point: bubble, side: "right" },
    ],
    update({ time, boyleRatio = 1 }) {
      for (let i = 0; i < cells.count; i++) {
        const u = (time * 0.046 + i * 0.61803) % 1;
        const x = (u - 0.5) * 4.35;
        const ph = TAU * (i * 0.37 + time * 0.025);
        pose.position.set(
          x,
          0.1 * x + 0.33 * Math.sin(ph),
          0.19 * Math.cos(ph),
        );
        pose.rotation.set(0.7 + 0.38 * Math.sin(ph), u * 1.3, 0.28 + i * 0.37);
        pose.scale.setScalar(0.193 + (i % 4) * 0.015);
        stamp(cells, i, pose);
      }
      cells.instanceMatrix.needsUpdate = true;
      pose.position.copy(bubble);
      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(0.128 * Math.cbrt(Math.max(0.01, boyleRatio)));
      stamp(gas, 0, pose);
      gas.instanceMatrix.needsUpdate = true;
    },
  };
}

export function tissue(): Stage {
  const root = new Group();
  root.name = "Skin, subcutaneous fat and muscle section";
  const cut = new Group();
  root.add(cut);
  cut.rotation.set(0.24, -0.36, -0.035);
  const rnd = seeded(992);
  const pose = new Object3D();
  // The block has open anterior cut faces, so the different layers remain visible.
  const box = new BoxGeometry(3.15, 1, 1.45);
  const layer = (name: string, y: number, h: number, color: string) => {
    const mesh = new Mesh(box, surface(color, 0.65));
    mesh.name = name;
    mesh.position.y = y;
    mesh.scale.y = h;
    cut.add(mesh);
  };
  const skinMat = surface("#f0dad0", 0.68);
  skinMat.vertexColors = true;
  for (const upper of [true, false]) {
    const stratum = new Mesh(skinStratum(upper), skinMat);
    stratum.name = upper ? "Epidermis" : "Dermis";
    cut.add(stratum);
  }
  layer("Deep fascia", -0.329, 0.055, "#b6a196");
  const fatMat = surface("#ffe5bf", 0.52);
  fatMat.vertexColors = true;
  const adipose = new Mesh(adiposeSection(), fatMat);
  adipose.name = "Adipose lobules";
  cut.add(adipose);
  const muscle = instanced(
    new CylinderGeometry(1, 0.95, 1, 12),
    surface("#b76e6a", 0.55),
    187,
  );
  let k = 0;
  for (let z = 0; z < 17; z++)
    for (let y = 0; y < 11; y++) {
      pose.position.set(
        0,
        -0.38 - y * 0.051 + (z % 2) * 0.017,
        (z - 8) * 0.084,
      );
      pose.rotation.set(0, 0, Math.PI / 2 + 0.009 * Math.cos(y));
      pose.scale.set(0.035, 3.12 - rnd() * 0.06, 0.052);
      stamp(muscle, k, pose);
      muscle.setColorAt(
        k++,
        new Color().setHSL(0.99, 0.36, 0.52 + rnd() * 0.21),
      );
    }
  muscle.name = "Parallel muscle fascicles";
  cut.add(muscle);
  const venous = surface("#739497", 0.53);
  const feeder = [
    [-1.57, 0.42, 0.72],
    [-0.96, 0.37, 0.735],
    [-0.58, 0.44, 0.73],
    [0.02, 0.41, 0.73],
    [0.55, 0.5, 0.73],
    [1.0, 0.44, 0.73],
    [1.57, 0.46, 0.72],
  ] as Triple[];
  connection(cut, feeder, 0.023, venous);
  for (const [i, x] of [-1.18, -0.72, -0.19, 0.32, 0.86, 1.21].entries()) {
    const dx = i % 2 === 0 ? -0.09 : 0.13;
    const y = i === 0 ? 0.38 : i < 3 ? 0.42 : 0.47;
    connection(
      cut,
      [
        [x, y, 0.731],
        [x + dx, 0.56, 0.733],
        [x + dx * 0.8, 0.64, 0.734],
        [x + dx * 1.8, 0.72, 0.735],
      ],
      0.013,
      venous,
      16,
    );
    connection(
      cut,
      [
        [x + dx, 0.56, 0.732],
        [x + dx * 2.7, 0.61, 0.735],
        [x + dx * 3.2, 0.68, 0.734],
      ],
      0.0085,
      venous,
      12,
    );
  }
  // Dermal collagen bundles are represented by thin sinuous fibres below the epidermis.
  const collagen = surface("#d1a094", 0.72),
    collagenGroup = new Group();
  for (let i = 0; i < 52; i++) {
    const x = -1.5 + rnd() * 2.7,
      y = 0.56 + rnd() * 0.22,
      slope = (rnd() - 0.5) * 0.09;
    const cord: Triple[] = Array.from({ length: 5 }, (_, j) => [
      x + j * 0.084,
      y + (j * slope) / 4 + 0.011 * Math.sin(j * 1.7 + i),
      0.729,
    ]);
    connection(collagenGroup, cord, 0.0028 + rnd() * 0.0023, collagen, 8);
  }
  combineTubes(collagenGroup, "Dermal collagen");
  cut.add(collagenGroup);
  const gas = gasCloud(3);
  cut.add(gas);
  // Parallel teaching replicas in dermis, a fat septum and interfascicular tissue.
  // Each uses exactly the same solved radius; no tissue-specific number density is fitted.
  const sites = [
    v(-0.73, 0.71, 0.743),
    v(0.18, 0.04, 0.728),
    v(0.92, -0.58, 0.735),
  ];
  cut.updateMatrixWorld();
  const landmark = (x: number, y: number, z: number) =>
    v(x, y, z).applyMatrix4(cut.matrixWorld);
  const tracked = {
    label: "Interfascicular tissue",
    point: landmark(...(sites[2]!.toArray() as Triple)),
    side: "right" as const,
  };
  return {
    root,
    height: 2.88,
    width: 3.97,
    zoom: [0.9, 1.07],
    labels: [
      {
        label: "Subcutaneous fat",
        point: landmark(-1.18, 0.08, 0.69),
        side: "left",
      },
      tracked,
    ],
    update({ bubble }) {
      gas.visible = !!bubble && bubble.phase !== "dissolved";
      tracked.label =
        bubble?.phase === "sheltered"
          ? "Sheltered N₂ seed · 10 µm"
          : bubble && bubble.phase !== "dissolved"
            ? `N₂ pocket · R ${bubble.radiusUm.toFixed(1)} µm`
            : "Interfascicular tissue";
      if (!gas.visible || !bubble) return;
      for (let i = 0; i < sites.length; i++) {
        pose.position.copy(sites[i]!);
        pose.rotation.set(0, 0, 0);
        // In this teaching section one displayed unit represents one millimetre.
        pose.scale.setScalar(bubble.radiusUm / 1000);
        stamp(gas, i, pose);
      }
      gas.instanceMatrix.needsUpdate = true;
    },
  };
}

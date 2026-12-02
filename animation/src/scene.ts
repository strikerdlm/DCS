import {
  ACESFilmicToneMapping,
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Spherical,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { anatomy, AnatomyAssets, type AnatomyStage } from "./scene-anatomy";
import { cellular, molecular, tissue } from "./scene-microscopy";
import {
  type ArterialRoute,
  type JourneyFrame,
  type Stage,
} from "./scene-shared";
export type { JourneyFrame, ArterialRoute } from "./scene-shared";

export interface JourneyScene {
  setFrame(frame: JourneyFrame): void;
  /** Await visible geometry for the current frame and paint it before capture. */
  whenReady(): Promise<void>;
  setVisible(show: boolean): void;
  setLabelsVisible(show: boolean): void;
  setArterialRoute(route: ArterialRoute): void;
  resetCamera(): void;
  diagnostics(): {
    calls: number;
    triangles: number;
    width: number;
    height: number;
    pixelRatio: number;
    frames: number;
    blood?: {
      available: boolean;
      samplePossible: boolean | null;
      vesselPossible: boolean | null;
      sampleVaporVisible: boolean;
      vaporInterfaces: number;
      localRelief: number;
      vesselVaporInterfaces: number;
      warmRelief: number;
      coolRelief: number;
      warmHeightMm: number;
      coolHeightMm: number;
      profileSpanMm: number;
    };
    transport?: {
      freeGas: number;
      retained: number;
      conditionalGas: number;
      venousOutflowGas: number;
      upstreamOfCut: number;
      retainedUpstreamOfCut: number;
      molecularPairs: number;
      bloodCells: number;
      conditionalConduit: boolean;
      exchangeDirection: string;
    };
  };
  dispose(): void;
}

function disposeResources(root: Object3D, skipShared: boolean) {
  const geometry = new Set<BufferGeometry>(),
    materials = new Set<Material>(),
    images = new Set<Texture>();
  function visit(object: Object3D) {
    if (skipShared && object.userData.sharedAtlas) return;
    if (
      object instanceof Mesh ||
      ("geometry" in object && "material" in object)
    ) {
      const mesh = object as Mesh;
      geometry.add(mesh.geometry);
      for (const m of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material])
        materials.add(m);
      if (mesh instanceof InstancedMesh) mesh.dispose();
    }
    for (const child of object.children) visit(child);
  }
  visit(root);
  for (const geo of geometry) geo.dispose();
  for (const m of materials) {
    for (const value of Object.values(m))
      if (value instanceof Texture) images.add(value);
    m.dispose();
  }
  for (const image of images) {
    if (
      typeof ImageBitmap !== "undefined" &&
      image.image instanceof ImageBitmap
    )
      image.image.close();
    image.dispose();
  }
}

const svgNS = "http://www.w3.org/2000/svg";
function annotations() {
  const overlay = document.createElementNS(svgNS, "svg");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden";
  const entries = Array.from({ length: 3 }, () => {
    const group = document.createElementNS(svgNS, "g");
    const line = document.createElementNS(svgNS, "path");
    line.setAttribute("stroke", "#a3c7c7");
    line.setAttribute("stroke-opacity", "0.64");
    line.setAttribute("fill", "none");
    const dot = document.createElementNS(svgNS, "circle");
    dot.setAttribute("r", "2.2");
    dot.setAttribute("fill", "#cafdf3");
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("fill", "#e5f2ef");
    label.setAttribute("stroke", "#09232d");
    label.setAttribute("stroke-width", "3");
    label.setAttribute("paint-order", "stroke");
    label.style.font = "500 11px system-ui,sans-serif";
    group.append(line, dot, label);
    overlay.append(group);
    return { group, line, dot, label };
  });
  const point = new Vector3();
  const metric = document.createElementNS(svgNS, "g");
  const rule = document.createElementNS(svgNS, "path");
  rule.setAttribute("fill", "none");
  rule.setAttribute("stroke", "#d3e6df");
  rule.setAttribute("stroke-width", "1.25");
  const units = document.createElementNS(svgNS, "text");
  units.setAttribute("fill", "#e5f2ef");
  units.setAttribute("text-anchor", "middle");
  units.style.font = "500 11px system-ui,sans-serif";
  metric.append(rule, units);
  overlay.append(metric);
  const reference = new Vector3(),
    right = new Vector3();
  function place(
    stage: Stage | undefined,
    camera: PerspectiveCamera | OrthographicCamera,
    w: number,
    h: number,
  ) {
    const bar = stage?.scaleBar;
    metric.style.display = bar ? "" : "none";
    if (bar && stage) {
      reference.copy(bar.point).applyMatrix4(stage.root.matrixWorld);
      right
        .setFromMatrixColumn(camera.matrixWorld, 0)
        .multiplyScalar(bar.length);
      const pixels =
        point.copy(reference).add(right).project(camera).x -
        reference.project(camera).x;
      const length = (pixels * w) / 2,
        x = Math.max(20, w * 0.065),
        y = h - 22;
      rule.setAttribute("d", `M${x},${y - 4} v4 h${length} v-4`);
      units.setAttribute("x", String(x + length / 2));
      units.setAttribute("y", String(y - 7));
      units.textContent = bar.label;
    }
    const fontSize = w < 440 ? 10 : 11,
      lastLabelY = new Map<string, number>();
    for (let i = 0; i < entries.length; i++) {
      const { group, line, dot, label } = entries[i]!;
      const item = stage?.labels[i];
      if (!item || !stage) {
        group.style.display = "none";
        continue;
      }
      point
        .copy(item.point)
        .applyMatrix4(stage.root.matrixWorld)
        .project(camera);
      const x = (point.x + 1) * w * 0.5,
        y = (1 - point.y) * h * 0.5;
      if (
        point.z < -1 ||
        point.z > 1 ||
        x < 2 ||
        x > w - 2 ||
        y < 2 ||
        y > h - 2
      ) {
        group.style.display = "none";
        continue;
      }
      group.style.display = "";
      const sign = item.side === "left" ? -1 : 1;
      const lx =
        sign < 0
          ? Math.max(w * 0.05, Math.min(w * 0.19, x - 22))
          : Math.min(w * 0.95, Math.max(w * 0.81, x + 22));
      let ly = Math.max(
        25,
        Math.min(h - 24, y + (i ? 1 : -1) * Math.min(40, h * 0.075)),
      );
      const previous = lastLabelY.get(item.side);
      if (stage.lens?.active && w >= 460 && item.side === "right") {
        const panelTop =
          h - Math.min(154, w * 0.22, h * 0.31) - Math.max(50, h * 0.095);
        if (ly > panelTop - 10) ly = panelTop - 12;
      }
      if (previous !== undefined && Math.abs(previous - ly) < 28) {
        ly =
          previous < h * 0.5
            ? Math.min(h - 24, previous + 29)
            : Math.max(25, previous - 29);
      }
      lastLabelY.set(item.side, ly);
      const elbow = lx - sign * Math.min(28, Math.abs(x - lx) * 0.4);
      line.setAttribute(
        "d",
        `M${x.toFixed(1)},${y.toFixed(1)} L${elbow.toFixed(1)},${ly.toFixed(1)} H${lx.toFixed(1)}`,
      );
      dot.setAttribute("cx", String(x));
      dot.setAttribute("cy", String(y));
      label.setAttribute("x", String(lx));
      label.setAttribute("y", String(ly - 6));
      label.setAttribute("text-anchor", sign < 0 ? "start" : "end");
      label.style.fontSize = fontSize + "px";
      if (label.textContent !== item.label) label.textContent = item.label;
    }
  }
  return { overlay, place };
}

export function createJourneyScene(
  host: HTMLElement,
  onStatus?: (status: string) => void,
): JourneyScene {
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const gl = renderer.getContext(),
    gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const adapter = String(
    gl.getParameter(gpuInfo?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
  );
  // Software rasterization is fill-rate limited on this workload. Keep DOM annotations full-resolution.
  const software =
    /SwiftShader|llvmpipe|Microsoft Basic Render|software rasterizer/i.test(
      adapter,
    );
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x092029, 0);
  const viewport = document.createElement("div");
  viewport.style.cssText =
    "position:absolute;inset:0;overflow:hidden;background:radial-gradient(ellipse at 54% 43%,#183b41 0%,#0a222d 52%,#06131c 100%)";
  if (getComputedStyle(host).position === "static")
    host.style.position = "relative";
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Interactive 3D anatomy. Drag or use arrow keys to rotate, use plus and minus to zoom, and Home to restore the view.",
  );
  canvas.style.cssText =
    "display:block;width:100%;height:100%;touch-action:none";
  // A second 2D surface only holds the incoming render during a change of magnification.
  // Both views use the same WebGL context and the same exposure and presentation clocks.
  const incoming = document.createElement("canvas");
  incoming.setAttribute("aria-hidden", "true");
  incoming.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0";
  const composite = incoming.getContext("2d", { alpha: true });
  const { overlay, place } = annotations();
  const note = document.createElement("div");
  note.setAttribute("role", "status");
  note.style.cssText =
    "position:absolute;top:45%;left:12%;right:12%;color:#d3e6df;text-align:center;font:500 14px system-ui;pointer-events:none;text-shadow:0 1px 8px #06151d";
  viewport.append(canvas, incoming, overlay, note);
  host.append(viewport);

  const scene = new Scene(),
    camera = new PerspectiveCamera(32, 1, 0.015, 110);
  let studio: WebGLRenderTarget | undefined;
  function lightFor(view: Stage | undefined) {
    if (view?.studioReflections && !studio) {
      const reflections = new PMREMGenerator(renderer),
        room = new RoomEnvironment();
      studio = reflections.fromScene(room, 0.012, 0.1, 100, { size: 128 });
      room.dispose();
      reflections.dispose();
    }
    scene.environment =
      view?.studioReflections && studio ? studio.texture : null;
    scene.environmentIntensity = 0.32;
  }
  const incomingCamera = camera.clone(),
    incomingTarget = new Vector3();
  const comparisonCamera = new OrthographicCamera(-1, 1, 1, -1, 0.015, 110);
  function projection(view: Stage | undefined) {
    if (!view?.orthographic) return camera;
    const halfHeight =
      camera.position.distanceTo(controls.target) *
      Math.tan((camera.fov * Math.PI) / 360);
    comparisonCamera.top = halfHeight;
    comparisonCamera.bottom = -halfHeight;
    comparisonCamera.right = halfHeight * camera.aspect;
    comparisonCamera.left = -comparisonCamera.right;
    comparisonCamera.position.copy(camera.position);
    comparisonCamera.quaternion.copy(camera.quaternion);
    comparisonCamera.updateProjectionMatrix();
    comparisonCamera.updateMatrixWorld();
    return comparisonCamera;
  }
  const lensCamera = camera.clone(),
    lensPoint = new Vector3(),
    lensDirection = new Vector3();
  scene.add(
    new HemisphereLight(0xf4f2e1, 0x55717f, 1.3),
    new AmbientLight(0xd3e6e6, 0.39),
  );
  const key = new DirectionalLight(0xffe9d8, 2.65);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight(0x89d9dd, 2.18);
  rim.position.set(3, 2, -3);
  const fill = new DirectionalLight(0xafc8ea, 0.94);
  fill.position.set(3, -1, 3);
  scene.add(key, rim, fill);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.69;
  controls.minDistance = 0.6;
  controls.maxDistance = 28;
  controls.zoomSpeed = 0.77;
  const stages = new Map<number, Stage>(),
    pending = new Map<number, Promise<AnatomyStage>>();
  const atlas = new AnatomyAssets(),
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  const failedPrefetch = new Set<number>();
  let frame: JourneyFrame = { stage: 0, progress: 0, time: 0 };
  let active: Stage | undefined,
    chapter = -1,
    route: ArterialRoute = "none";
  let disposed = false,
    visible = true,
    orbitHeld = false,
    contextLost = false,
    labelsVisible = true;
  let width = 0,
    height = 0,
    raf = 0,
    rendered = 0;
  let status = "";
  function report(message: string) {
    if (status === message) return;
    status = message;
    note.textContent = message;
    onStatus?.(message);
  }
  function frameCamera(
    subject: Stage,
    progress: number,
    cam: PerspectiveCamera,
    target: Vector3,
  ) {
    const required = Math.max(subject.height, subject.width / cam.aspect);
    const p = progress * progress * (3 - 2 * progress);
    target.set(0, 0, 0);
    let mag = subject.zoom[0] + (subject.zoom[1] - subject.zoom[0]) * p;
    if (motion.matches) mag = 1.06;
    else if (subject.flight) mag = subject.flight(progress, target);
    const d =
      (required / (2 * Math.tan((cam.fov * Math.PI) / 360))) * mag +
      (subject.depth ?? 0) * 0.45;
    cam.position.copy(target);
    if (subject.viewDirection)
      cam.position.addScaledVector(subject.viewDirection, d);
    else cam.position.z += d;
    cam.lookAt(target);
  }
  function fit() {
    if (!active || orbitHeld || width < 1 || height < 1) return;
    frameCamera(primaryView(active), frame.progress, camera, controls.target);
    controls.update();
  }
  function primaryView(stage: Stage) {
    const cut = stage.cutaway;
    if (!cut) return stage;
    const threshold =
      motion.matches || orbitHeld ? (cut.start + cut.end) * 0.5 : cut.end;
    return frame.progress >= threshold ? cut.view : stage;
  }
  function renderLens(view: Stage | undefined, opacity: number) {
    const instrument = view?.lens;
    if (
      !instrument?.active ||
      !composite ||
      !view ||
      width < 460 ||
      opacity > 0
    )
      return;
    const size = Math.round(Math.min(154, width * 0.22, height * 0.31));
    const pixels = Math.round(size * renderer.getPixelRatio());
    view.root.updateMatrixWorld(true);
    lensPoint.copy(instrument.point).applyMatrix4(view.root.matrixWorld);
    camera.getWorldDirection(lensDirection);
    // A square metric field at the selected cavity plane, viewed along the
    // operator's current camera direction. It uses the same meshes and frame.
    const distance =
      instrument.fieldWidth / (2 * Math.tan((camera.fov * Math.PI) / 360));
    lensCamera.aspect = 1;
    lensCamera.fov = camera.fov;
    lensCamera.near = Math.max(0.0001, distance / 70);
    lensCamera.far = distance * 5;
    lensCamera.updateProjectionMatrix();
    lensCamera.position
      .copy(lensPoint)
      .addScaledVector(lensDirection, -distance);
    lensCamera.quaternion.copy(camera.quaternion);
    renderer.setViewport(0, 0, size, size);
    renderer.setScissor(0, 0, size, size);
    renderer.setScissorTest(true);
    scene.add(view.root);
    renderer.render(scene, lensCamera);
    composite.clearRect(0, 0, incoming.width, incoming.height);
    composite.save();
    composite.scale(renderer.getPixelRatio(), renderer.getPixelRatio());
    const left = width - size - Math.max(14, width * 0.028),
      top = height - size - Math.max(50, height * 0.095);
    composite.translate(left, top);
    composite.beginPath();
    composite.roundRect(0, 0, size, size, 7);
    composite.clip();
    composite.fillStyle = "#16303a";
    composite.fillRect(0, 0, size, size);
    composite.drawImage(
      canvas,
      0,
      canvas.height - pixels,
      pixels,
      pixels,
      0,
      0,
      size,
      size,
    );
    composite.strokeStyle = "#91b1b5";
    composite.lineWidth = 1.4;
    composite.stroke();
    composite.fillStyle = "#102531dd";
    composite.fillRect(0, 0, size, 19);
    composite.font = "500 10px system-ui,sans-serif";
    composite.textAlign = "left";
    composite.fillStyle = "#e5f0ed";
    composite.fillText(instrument.title, 7, 13);
    composite.setLineDash([2, 3]);
    composite.strokeStyle = "#8edbd7";
    composite.lineWidth = 0.8;
    composite.beginPath();
    composite.arc(size / 2, size / 2, 6, 0, 2 * Math.PI);
    composite.stroke();
    composite.setLineDash([]);
    const ruler = (size * instrument.rulerLength) / instrument.fieldWidth;
    composite.fillStyle = "#102531c9";
    composite.fillRect(size - ruler - 20, size - 23, ruler + 15, 20);
    composite.textAlign = "center";
    composite.font = "9px system-ui,sans-serif";
    composite.fillStyle = "#e5f0ed";
    composite.fillText(instrument.scale, size - 12 - ruler / 2, size - 13);
    composite.strokeStyle = "#cfe5e3";
    composite.beginPath();
    composite.moveTo(size - 12 - ruler, size - 9);
    composite.lineTo(size - 12 - ruler, size - 7);
    composite.lineTo(size - 12, size - 7);
    composite.lineTo(size - 12, size - 9);
    composite.stroke();
    composite.restore();
    incoming.style.opacity = "1";
    scene.remove(view.root);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
  }
  function draw() {
    raf = 0;
    if (
      disposed ||
      !visible ||
      contextLost ||
      document.hidden ||
      width <= 0 ||
      height <= 0
    )
      return;
    let opacity = 0;
    const next = stages.get(chapter + 1);
    const foreground = active && primaryView(active);
    let preview: Stage | undefined;
    let previewProgress = 0;
    const cut = active?.cutaway;
    if (
      cut &&
      !motion.matches &&
      !orbitHeld &&
      frame.progress >= cut.start &&
      frame.progress < cut.end
    ) {
      const q = (frame.progress - cut.start) / (cut.end - cut.start);
      opacity = q * q * (3 - 2 * q);
      preview = cut.view;
      previewProgress = frame.progress;
    }
    if (
      composite &&
      active &&
      next &&
      chapter !== 7 &&
      !orbitHeld &&
      !motion.matches &&
      frame.progress > 0.91
    ) {
      const q = Math.min(1, (frame.progress - 0.91) / 0.09);
      opacity = q * q * (3 - 2 * q);
      if ("setRoute" in next) (next as AnatomyStage).setRoute(route);
      next.update({ ...frame, stage: chapter + 1, progress: 0 });
      preview = next;
    }
    if (preview && composite) {
      scene.add(preview.root);
      frameCamera(preview, previewProgress, incomingCamera, incomingTarget);
      lightFor(preview);
      renderer.render(scene, incomingCamera);
      composite.clearRect(0, 0, incoming.width, incoming.height);
      composite.drawImage(canvas, 0, 0, incoming.width, incoming.height);
      scene.remove(preview.root);
    }
    incoming.style.opacity = String(opacity);
    canvas.style.opacity = String(1 - opacity);
    overlay.style.opacity = String(1 - opacity);
    lightFor(foreground);
    renderLens(foreground, opacity);
    if (foreground) scene.add(foreground.root);
    const projectionCamera = projection(foreground);
    renderer.render(scene, projectionCamera);
    if (foreground?.paintInstrument && composite && opacity === 0) {
      composite.clearRect(0, 0, incoming.width, incoming.height);
      composite.save();
      composite.scale(incoming.width / width, incoming.height / height);
      foreground.paintInstrument(composite, width, height);
      composite.restore();
      incoming.style.opacity = "1";
    }
    rendered++;
    if (labelsVisible) place(foreground, projectionCamera, width, height);
    if (foreground) scene.remove(foreground.root);
  }
  function requestDraw() {
    if (!raf && visible && !disposed && !contextLost && !document.hidden)
      raf = requestAnimationFrame(draw);
  }
  function resize() {
    const r = viewport.getBoundingClientRect();
    width = r.width;
    height = r.height;
    if (width <= 0 || height <= 0 || disposed) return;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, software ? 0.7 : 1.65),
    );
    renderer.setSize(Math.round(width), Math.round(height), false);
    incoming.width = canvas.width;
    incoming.height = canvas.height;
    camera.aspect = incomingCamera.aspect = width / height;
    camera.updateProjectionMatrix();
    incomingCamera.updateProjectionMatrix();
    fit();
    requestDraw();
  }
  function show(index: number, stage: Stage) {
    if (disposed || index !== chapter) return;
    active = stage;
    if ("setRoute" in stage) (stage as AnatomyStage).setRoute(route);
    stage.update(frame);
    fit();
    report("");
    requestDraw();
  }
  function prepare(index: number) {
    if (stages.has(index) || pending.has(index) || failedPrefetch.has(index))
      return;
    if (index < 3) {
      const stage = [molecular, cellular, tissue][index]!();
      stages.set(index, stage);
      if (chapter === index) show(index, stage);
      return;
    }
    let asset = pending.get(index);
    if (!asset) {
      asset = anatomy(index, atlas);
      pending.set(index, asset);
      void asset.then(
        (stage) => {
          pending.delete(index);
          if (disposed) {
            disposeResources(stage.root, true);
            if (stage.cutaway) disposeResources(stage.cutaway.view.root, true);
            return;
          }
          stages.set(index, stage);
          if (chapter === index) show(index, stage);
          else requestDraw();
        },
        () => {
          pending.delete(index);
          failedPrefetch.add(index);
          if (!disposed && chapter === index) {
            report("The 3D anatomy could not load. Reopen this view to retry.");
            requestDraw();
          }
        },
      );
    }
  }
  function select(index: number) {
    active = undefined;
    chapter = index;
    orbitHeld = false;
    const cached = stages.get(index);
    if (cached) {
      show(index, cached);
      return;
    }
    if (index >= 3) report("Loading anatomical model…");
    failedPrefetch.delete(index);
    prepare(index);
    requestDraw();
  }
  function setFrame(next: JourneyFrame) {
    if (disposed) return;
    if (
      !Number.isFinite(next.time) ||
      !Number.isFinite(next.progress) ||
      !Number.isInteger(next.stage) ||
      next.stage < 0 ||
      next.stage > 8
    ) {
      throw new RangeError("Invalid journey frame");
    }
    frame = {
      ...next,
      time: Math.max(0, next.time),
      progress: Math.max(0, Math.min(1, next.progress)),
    };
    if (frame.stage !== chapter && visible) select(frame.stage);
    if (visible && frame.progress >= 0.54 && frame.stage < 8 && !motion.matches)
      prepare(frame.stage + 1);
    if (visible && active) {
      active.update(frame);
      fit();
      requestDraw();
    }
  }
  function resetCamera() {
    orbitHeld = false;
    fit();
    requestDraw();
  }
  const sphere = new Spherical(),
    delta = new Vector3();
  function keyDown(e: KeyboardEvent) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "+",
        "-",
        "=",
        "_",
        "Home",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Home") {
      resetCamera();
      return;
    }
    orbitHeld = true;
    delta.copy(camera.position).sub(controls.target);
    sphere.setFromVector3(delta);
    if (e.key === "ArrowLeft") sphere.theta -= 0.1;
    if (e.key === "ArrowRight") sphere.theta += 0.1;
    if (e.key === "ArrowUp") sphere.phi -= 0.1;
    if (e.key === "ArrowDown") sphere.phi += 0.1;
    if (e.key === "+" || e.key === "=") sphere.radius *= 0.91;
    if (e.key === "-" || e.key === "_") sphere.radius /= 0.91;
    sphere.makeSafe();
    sphere.radius = Math.max(
      controls.minDistance,
      Math.min(controls.maxDistance, sphere.radius),
    );
    camera.position.setFromSpherical(sphere).add(controls.target);
    controls.update();
    requestDraw();
  }
  const onOrbit = () => {
    orbitHeld = true;
  };
  const onMotion = () => {
    fit();
    requestDraw();
  };
  const onRestore = () => {
    contextLost = false;
    report("");
    resize();
  };
  const onLoss = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    report("Graphics paused while the 3D context recovers.");
  };
  controls.addEventListener("change", requestDraw);
  controls.addEventListener("start", onOrbit);
  canvas.addEventListener("keydown", keyDown);
  canvas.addEventListener("webglcontextlost", onLoss);
  canvas.addEventListener("webglcontextrestored", onRestore);
  document.addEventListener("visibilitychange", requestDraw);
  motion.addEventListener("change", onMotion);
  const observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();
  select(0);
  return {
    setFrame,
    async whenReady() {
      for (;;) {
        if (
          disposed ||
          !visible ||
          contextLost ||
          document.hidden ||
          width <= 0 ||
          height <= 0
        )
          throw new Error(
            "A visible 3D viewport is required for frame capture.",
          );
        const snapshot = frame,
          index = snapshot.stage,
          blend =
            index < 7 && frame.progress > 0.91 && !motion.matches && !orbitHeld;
        const required = blend ? [index, index + 1] : [index];
        for (const i of required) prepare(i);
        await Promise.all(required.map((i) => pending.get(i)));
        if (snapshot !== frame) continue;
        if (!active || required.some((i) => !stages.has(i)))
          throw new Error("Required frame geometry is unavailable.");
        cancelAnimationFrame(raf);
        const prior = rendered;
        draw();
        if (rendered === prior)
          throw new Error(
            "The 3D viewport became unavailable during frame capture.",
          );
        return;
      }
    },
    resetCamera,
    setVisible(showViewer) {
      if (disposed) return;
      const wasVisible = visible;
      visible = showViewer;
      viewport.hidden = !visible;
      if (!visible && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (visible) {
        resize();
        if (chapter !== frame.stage || (!active && !wasVisible))
          select(frame.stage);
        else if (active) {
          active.update(frame);
          fit();
          requestDraw();
        }
      }
    },
    setLabelsVisible(showLabels) {
      labelsVisible = showLabels;
      overlay.style.display = showLabels ? "" : "none";
      requestDraw();
    },
    setArterialRoute(choice) {
      if (choice !== "none" && choice !== "pfo" && choice !== "transpulmonary")
        throw new RangeError("Unknown arterial pathway");
      route = choice;
      if ((chapter === 5 || chapter === 6 || chapter === 7) && active) {
        (active as AnatomyStage).setRoute(route);
        active.update(frame);
        fit();
        requestDraw();
      }
    },
    diagnostics() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        width,
        height,
        pixelRatio: renderer.getPixelRatio(),
        frames: rendered,
        blood: active ? primaryView(active).root.userData.blood : undefined,
        transport: active
          ? primaryView(active).root.userData.transport
          : undefined,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      controls.removeEventListener("change", requestDraw);
      controls.removeEventListener("start", onOrbit);
      canvas.removeEventListener("keydown", keyDown);
      canvas.removeEventListener("webglcontextlost", onLoss);
      canvas.removeEventListener("webglcontextrestored", onRestore);
      document.removeEventListener("visibilitychange", requestDraw);
      motion.removeEventListener("change", onMotion);
      for (const stage of stages.values()) {
        disposeResources(stage.root, true);
        if (stage.cutaway) disposeResources(stage.cutaway.view.root, true);
      }
      atlas.release((group) => disposeResources(group, false));
      stages.clear();
      studio?.dispose();
      renderer.dispose();
      viewport.remove();
    },
  };
}

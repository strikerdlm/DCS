/** Optional arguments: base URL (use "local" to start a Vite server), Chromium executable, chapter count, GPU mode. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { profiles, stateAt } from "../model/index.ts";
import { seedBubbleAt } from "../model/bubble.ts";
import { pulmonaryAt } from "../model/pulmonary.ts";
import { bloodAtPressure, bloodThermalAt } from "../model/armstrong.ts";

const seedProfile = profiles.find((p) => p.id === "nasa_2020_appendix_a_rest");
assert.ok(
  seedProfile,
  "Missing NASA Appendix A exposure for physical geometry checks",
);
const activeSeed = seedBubbleAt(seedProfile, seedProfile.totalMin * 0.68);
const lungProfile = profiles.find((p) => p.id === "extreme_63000");
assert.ok(lungProfile);
const lungMinute = 30.816420733619367; // Frozen guided snapshot, 23% through chapter 5.
assert.ok(Math.abs(stateAt(lungProfile, lungMinute).altitudeFt - 36342) < 5);
const activeLung = pulmonaryAt(lungProfile, lungMinute, 5.35, "none");
assert.ok(activeSeed.phase === "growing" || activeSeed.phase === "shrinking");

const local = !process.argv[2] || process.argv[2] === "local";
const server = local
  ? await createServer({
      root: fileURLToPath(new URL("../", import.meta.url)),
      base: "/strata/",
      logLevel: "warn",
      server: { host: "127.0.0.1", port: 0, open: false },
    })
  : undefined;
await server?.listen();
const base = new URL(server ? server.resolvedUrls.local[0] : process.argv[2]);
const output = new URL("../.artifacts/renderer/", import.meta.url);
const chapterCount = Number(process.argv[4] ?? 9);
const gpuMode = process.argv[5] ?? "swiftshader";
const browser = await chromium.launch({
  executablePath: process.argv[3] || process.env.CHROME_PATH || undefined,
  headless: true,
  args:
    gpuMode === "native"
      ? ["--use-gl=angle", "--use-angle=d3d11"]
      : [
          "--use-gl=angle",
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
        ],
});
const errors = [],
  samples = [],
  playback = [];
try {
  const page = await browser.newPage({
    viewport: { width: 860, height: 510 },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  // Replace the application shell while loading the actual scene module and assets.
  await page.route(base.href, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><title>Scene verification</title><main style="position:fixed;inset:0"></main>',
    }),
  );
  await page.goto(base.href);
  await page.evaluate(async () => {
    const { createJourneyScene } = await import("./src/scene.ts");
    window.viewer = createJourneyScene(document.querySelector("main"));
    window.viewer.setArterialRoute("pfo");
  });
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector("canvas[tabindex]").getContext("webgl2");
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
  });
  const stats = () => page.evaluate(() => window.viewer.diagnostics());
  async function show(stage, progress = 0.55, time = 10, overrides = {}) {
    await page.evaluate(
      async (values) => {
        window.viewer.setFrame(values);
        await window.viewer.whenReady();
      },
      {
        stage,
        progress,
        time,
        boyleRatio: 1.9,
        tissueRatio: 1.24,
        dissolvedFraction: 0.86,
        ambientKpa: stage === 8 ? 6.21 : 31,
        ebullismPossible: stage === 8,
        vgeIllustrationPossible: true,
        bubble: activeSeed,
        pulmonary: stage === 5 ? activeLung : undefined,
        ...overrides,
      },
    );
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  }
  await mkdir(output, { recursive: true });
  for (let stage = 0; stage < chapterCount; stage++) {
    await show(stage, 0.55, stage === 8 ? 11.25 : 10);
    const metrics = await stats();
    assert.ok(metrics.triangles > 100, `chapter ${stage} drew no mesh`);
    assert.equal(
      await page.locator("svg text:visible").count(),
      stage === 5 || stage === 8 ? 3 : 2,
      `chapter ${stage} labels`,
    );
    await page.screenshot({
      path: join(fileURLToPath(output), `chapter-${stage}.png`),
    });
    samples.push({ stage, ...metrics });
  }
  for (const stage of [0, 5, 8].filter((n) => n < chapterCount)) {
    await show(stage);
    const frames =
      stage === 5
        ? Array.from({ length: 80 }, (_, i) =>
            pulmonaryAt(lungProfile, lungMinute, 1 + i / 30, "none"),
          )
        : [];
    const intervals = await page.evaluate(
      async ({ index, frames }) => {
        const samples = [];
        let previous = performance.now();
        for (let i = 0; i < 80; i++) {
          const t = await new Promise(requestAnimationFrame);
          if (i >= 20) samples.push(t - previous);
          previous = t;
          window.viewer.setFrame({
            stage: index,
            time: t / 1000,
            progress: 0.55,
            boyleRatio: 1.9,
            tissueRatio: 1.24,
            dissolvedFraction: 0.86,
            ambientKpa: index === 8 ? 6.21 : 31,
            ebullismPossible: index === 8,
            vgeIllustrationPossible: true,
            pulmonary: frames[i],
          });
        }
        return samples.sort((a, b) => a - b);
      },
      { index: stage, frames },
    );
    playback.push({
      stage,
      intervals: intervals.length,
      p50ms: intervals[29],
      p95ms: intervals[56],
    });
  }
  if (chapterCount > 6) {
    const testLung = async (scenario, seconds, macroRoute = "none") => {
      await page.evaluate(
        (route) => window.viewer.setArterialRoute(route),
        macroRoute,
      );
      const state = pulmonaryAt(lungProfile, lungMinute, seconds, scenario);
      await show(5, 0.62, 128, { pulmonary: state });
      const geometry = (await stats()).transport;
      const active = state.tracers.filter(
        (t) =>
          ["approaching", "retained", "transiting"].includes(t.status) &&
          t.path !== "pfo" &&
          (t.path !== "transpulmonary" || macroRoute === "transpulmonary"),
      );
      assert.equal(geometry.freeGas + geometry.upstreamOfCut, active.length);
      assert.equal(
        geometry.retained + geometry.retainedUpstreamOfCut,
        active.filter((t) => t.status === "retained").length,
      );
      assert.equal(
        geometry.conditionalConduit,
        macroRoute === "transpulmonary",
      );
      assert.ok(geometry.bloodCells >= 9 && geometry.molecularPairs === 3);
      assert.equal(geometry.exchangeDirection, "blood-to-air");
      return { geometry, shot: await page.screenshot() };
    };
    const filtration = await testLung("none", 5.35);
    assert.ok(filtration.geometry.freeGas >= 7);
    await writeFile(
      new URL("pulmonary-filtration.png", output),
      filtration.shot,
    );
    const alternate = await testLung("transpulmonary", 3.6, "transpulmonary");
    assert.ok(alternate.geometry.freeGas >= 6);
    await writeFile(
      new URL("pulmonary-intact-outflow.png", output),
      alternate.shot,
    );
    const rapid = await testLung("fast-capillary", 5.05);
    assert.ok(
      rapid.geometry.freeGas >= 9 && rapid.geometry.conditionalGas === 0,
    );
    await writeFile(
      new URL("pulmonary-fast-capillary.png", output),
      rapid.shot,
    );
    for (const [scenario, macroRoute] of [
      ["fast-capillary", "none"],
      ["transpulmonary", "transpulmonary"],
    ]) {
      const routeName =
        scenario === "fast-capillary" ? "capillary" : "transpulmonary";
      const witness = Array.from({ length: 161 }, (_, i) => i / 20).find((t) =>
        pulmonaryAt(lungProfile, lungMinute, t, scenario).tracers.some(
          (tracer) =>
            tracer.path === routeName &&
            ["transiting", "approaching"].includes(tracer.status) &&
            tracer.progress > 0.94,
        ),
      );
      assert.ok(witness !== undefined, "Expected a numerical outflow witness");
      const outlet = await testLung(scenario, witness, macroRoute);
      assert.ok(outlet.geometry.venousOutflowGas >= 1);
      await writeFile(
        new URL("pulmonary-outlet-" + scenario + ".png", output),
        outlet.shot,
      );
    }
    const restored = await testLung("none", 5.35);
    await writeFile(
      new URL("pulmonary-filtration-restored.png", output),
      restored.shot,
    );
    assert.deepEqual(restored.geometry, filtration.geometry);
    const rewindDifference = await page.evaluate(
      async (images) => {
        const read = async (data) => {
          const bitmap = await createImageBitmap(
            await (await fetch("data:image/png;base64," + data)).blob(),
          );
          const scratch = new OffscreenCanvas(bitmap.width, bitmap.height),
            ctx = scratch.getContext("2d");
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          return ctx.getImageData(0, 0, scratch.width, scratch.height).data;
        };
        const [a, b] = await Promise.all(images.map(read));
        let changed = 0,
          maximum = 0;
        for (let i = 0; i < a.length; i += 4) {
          const delta = Math.max(
            Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]),
            Math.abs(a[i + 2] - b[i + 2]),
          );
          if (delta) changed++;
          maximum = Math.max(delta, maximum);
        }
        return { changed, maximum };
      },
      [filtration.shot.toString("base64"), restored.shot.toString("base64")],
    );
    assert.ok(
      rewindDifference.changed <= 8 && rewindDifference.maximum <= 8,
      "A reversed capillary seek must reproduce the scene within sparse subpixel raster variation: " +
        JSON.stringify(rewindDifference),
    );
    samples.find((s) => s.stage === 5).rewindDifference = rewindDifference;
    const extreme = profiles.find((p) => p.id === "extreme_63000");
    assert.ok(extreme);
    await show(5, 0.62, 128, {
      pulmonary: pulmonaryAt(extreme, extreme.totalMin, 4),
    });
    const withheld = (await stats()).transport;
    assert.equal(withheld.freeGas, 0);
    assert.equal(withheld.molecularPairs, 0);
    await show(5, 0.298, 128);
    assert.ok(
      Number(
        await page
          .locator("canvas[aria-hidden]")
          .evaluate((el) => el.style.opacity),
      ) > 0.2,
      "Thorax-to-capillary transition",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await show(5, 0.57, 128);
    assert.ok(
      (await stats()).transport,
      "Reduced-motion users can inspect the capillary view.",
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await show(6);
    await page.evaluate(() => window.viewer.setArterialRoute("transpulmonary"));
    await page.waitForFunction(() =>
      document.querySelector("svg").textContent.includes("Transpulmonary"),
    );
    await page.evaluate(() => window.viewer.setArterialRoute("none"));
    await page.waitForFunction(() =>
      document.querySelector("svg").textContent.includes("Pulmonary filter"),
    );
    await page.evaluate(() => window.viewer.setArterialRoute("pfo"));
  }
  if (chapterCount > 8) {
    for (const stage of [2, 4]) {
      await show(stage, 0.45, 10, { bubble: seedBubbleAt(seedProfile, 0) });
      const small = await page.screenshot();
      await show(stage, 0.45, 10);
      assert.ok(
        !small.equals(await page.screenshot()),
        "Tissue geometry follows the solved seed radius",
      );
      await show(stage, 0.45, 21, { bubble: seedBubbleAt(seedProfile, 0) });
      assert.ok(
        small.equals(await page.screenshot()),
        "Stationary seed restores at the same exposure time",
      );
    }
    for (const stage of [3]) {
      const off = { vgeIllustrationPossible: false };
      await show(stage, 0.35, 11, off);
      const still = await page.screenshot();
      await show(stage, 0.35, 17, off);
      assert.ok(
        still.equals(await page.screenshot()),
        "inactive overlay remains static",
      );
      await show(stage, 0.35, 17);
      const moving = await page.screenshot();
      assert.ok(!still.equals(moving), "active gas overlays render");
      await show(stage, 0.35, 19);
      assert.ok(
        !moving.equals(await page.screenshot()),
        "active marker transforms advance",
      );
    }
    // Fixed-camera paired comparisons isolate pressure/temperature from lighting,
    // dissolved nitrogen, view angle, labels and presentation time.
    await show(8, 0.55, 11.25, { ambientKpa: 6.209 });
    assert.ok(
      (await page.locator("svg").textContent()).includes("Cooling specimen"),
    );
    const vesselAnchor = await page
      .locator("g")
      .filter({ hasText: "Intact vessel" })
      .locator("circle")
      .first()
      .evaluate((c) => ({
        x: Number(c.getAttribute("cx")),
        y: Number(c.getAttribute("cy")),
      }));
    await page.evaluate(() => window.viewer.setLabelsVisible(false));
    async function renderBlood(
      ambientKpa,
      seconds,
      time = 11.25,
      ebullismPossible = true,
    ) {
      const bloodThermal =
        seconds != null && ambientKpa != null
          ? bloodThermalAt(ambientKpa, seconds)
          : undefined;
      await show(8, 0.55, time, { ambientKpa, bloodThermal, ebullismPossible });
      const geometry = (await stats()).blood;
      // Keep the registered profile instrument in the full shot. Its separate
      // fixed labels/rulers must never be counted as proof of native 3D deformation.
      const shot = await page.screenshot();
      const mesh = await page.screenshot({
        style: "main canvas:nth-of-type(2){visibility:hidden!important}",
      });
      return { geometry, shot, mesh };
    }
    async function differences(first, second) {
      return page.evaluate(
        async ({ images, vessel }) => {
          const read = async (data) => {
            const blob = await (
              await fetch("data:image/png;base64," + data)
            ).blob();
            const bitmap = await createImageBitmap(blob);
            const image = new OffscreenCanvas(bitmap.width, bitmap.height),
              ctx = image.getContext("2d");
            ctx.drawImage(bitmap, 0, 0);
            bitmap.close();
            return ctx.getImageData(0, 0, image.width, image.height);
          };
          const [a, b] = await Promise.all(images.map(read));
          let left = 0,
            right = 0,
            vesselPixels = 0,
            total = 0,
            largestDifference = 0;
          for (let j = 0; j < a.data.length; j += 4) {
            const magnitude = Math.max(
              ...[0, 1, 2].map((k) => Math.abs(a.data[j + k] - b.data[j + k])),
            );
            largestDifference = Math.max(largestDifference, magnitude);
            if (magnitude < 5) continue;
            const pixel = j / 4,
              x = pixel % a.width,
              y = Math.floor(pixel / a.width);
            total++;
            if (x < a.width * 0.48) left++;
            else if (x > a.width * 0.52) right++;
            if (Math.abs(x - vessel.x) < 15 && Math.abs(y - vessel.y) < 12)
              vesselPixels++;
          }
          return { total, left, right, vesselPixels, largestDifference };
        },
        {
          images: [first, second].map((buf) => buf.toString("base64")),
          vessel: vesselAnchor,
        },
      );
    }
    const plateau = lungProfile.segments.at(-1).endKpa;
    const flat = await renderBlood(6.27, -0.1),
      arrival = await renderBlood(plateau, 0),
      middle = await renderBlood(plateau, 0.25),
      cooled = await renderBlood(plateau, 1);
    await writeFile(new URL("armstrong-blood-flat.png", output), flat.shot);
    await writeFile(
      new URL("armstrong-blood-arrival.png", output),
      arrival.shot,
    );
    await writeFile(
      new URL("armstrong-blood-cooling.png", output),
      middle.shot,
    );
    await writeFile(
      new URL("armstrong-blood-surface.png", output),
      cooled.shot,
    );
    assert.equal(flat.geometry.sampleVaporVisible, false);
    assert.equal(arrival.geometry.warmRelief, 1);
    assert.equal(arrival.geometry.coolRelief, 1);
    assert.equal(cooled.geometry.warmRelief, 1);
    assert.equal(cooled.geometry.coolRelief, 0);
    assert.equal(cooled.geometry.vesselPossible, false);
    assert.equal(cooled.geometry.vesselVaporInterfaces, 0);
    assert.ok(
      arrival.geometry.warmHeightMm > 0.1 && arrival.geometry.warmHeightMm < 1,
    );
    assert.ok(
      Math.abs(arrival.geometry.warmHeightMm - arrival.geometry.coolHeightMm) <
        1e-4,
    );
    assert.ok(
      middle.geometry.coolHeightMm > 0 &&
        middle.geometry.coolHeightMm < middle.geometry.warmHeightMm,
    );
    assert.ok(
      Math.abs(middle.geometry.warmHeightMm - arrival.geometry.warmHeightMm) <
        1e-6,
    );
    assert.equal(cooled.geometry.coolHeightMm, 0);
    assert.equal(cooled.geometry.profileSpanMm, 15);
    assert.ok(
      cooled.geometry.profileMetadataErrorMm < 0.025,
      "Native triangulated meridian agrees with the sampled Blender profile.",
    );
    const ascent = await differences(flat.mesh, arrival.mesh),
      terminal = await differences(arrival.mesh, cooled.mesh);
    const remaining = await differences(flat.mesh, cooled.mesh);
    assert.ok(
      ascent.left > 150 && ascent.right > 150,
      "Both physical free surfaces deform on ascent.",
    );
    assert.ok(
      Math.min(ascent.left, ascent.right) /
        Math.max(ascent.left, ascent.right) >
        0.8,
      "Matched viewing geometry resolves comparable changes.",
    );
    assert.ok(
      terminal.right > 150 && terminal.left === 0,
      "During cooling only the right 3D specimen changes.",
    );
    assert.ok(
      remaining.left > 150 && remaining.right === 0,
      "The cooled 3D surface returns to the original shape.",
    );
    assert.equal(ascent.vesselPixels, 0);
    assert.equal(terminal.vesselPixels, 0);
    const equal = await renderBlood(bloodAtPressure(plateau).bloodVaporKpa);
    assert.equal(equal.geometry.localRelief, 0);
    assert.equal(equal.geometry.sampleVaporVisible, false);
    const small = await renderBlood(
      bloodAtPressure(plateau).bloodVaporKpa - 0.001,
    );
    assert.ok(
      small.geometry.warmRelief > 0 && small.geometry.warmRelief < 0.03,
    );
    assert.deepEqual(
      (await renderBlood(plateau, undefined, 15.5, false)).geometry,
      arrival.geometry,
    );
    assert.ok(
      (await renderBlood(plateau, 0, 16.6)).mesh.equals(arrival.mesh),
      "An advancing presentation clock alone cannot alter the interface.",
    );
    const unknown = await renderBlood(undefined);
    assert.equal(unknown.geometry.available, false);
    assert.equal(unknown.geometry.vaporInterfaces, 0);
    const rewind = await renderBlood(plateau, 0);
    assert.ok(
      rewind.shot.equals(arrival.shot),
      "Reverse seek restores actual liquid geometry and both metric profiles.",
    );
    samples.find((s) => s.stage === 8).pressureCheck = {
      ascent,
      terminal,
      remaining,
      peakMm: arrival.geometry.warmHeightMm,
      profileMetadataErrorMm: cooled.geometry.profileMetadataErrorMm,
    };
    await page.evaluate(() => window.viewer.setLabelsVisible(true));
    await show(7, 0.5, 23);
    const embolic = await stats();
    await page.evaluate(() => window.viewer.setArterialRoute("none"));
    await show(7, 0.5, 23);
    assert.ok(
      (await stats()).triangles < embolic.triangles,
      "no-shunt comparator suppresses cerebral arterial track",
    );
    await page.evaluate(() => window.viewer.setArterialRoute("pfo"));
    await show(7, 0.84, 24);
    assert.ok(
      (await page.locator("svg").textContent()).includes("Posterolateral"),
    );
    await page.screenshot({
      path: join(fileURLToPath(output), "thoracic-section.png"),
    });
  }
  if (chapterCount > 4) {
    await show(3, 0.956, 59.34);
    const incoming = page.locator('canvas[aria-hidden="true"]');
    await page.waitForFunction(
      () =>
        Number(document.querySelector("canvas[aria-hidden]").style.opacity) >
        0.4,
    );
    const transitionHash = createHash("sha256")
      .update(await page.screenshot())
      .digest("hex");
    await page.screenshot({
      path: join(fileURLToPath(output), "body-to-knee.png"),
    });
    await show(4, 0.03, 60.45);
    await show(3, 0.956, 59.34);
    assert.equal(
      createHash("sha256")
        .update(await page.screenshot())
        .digest("hex"),
      transitionHash,
      "reversible landmark transition",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(
      () => document.querySelector("canvas[aria-hidden]").style.opacity === "0",
    );
    assert.equal(await incoming.getAttribute("aria-hidden"), "true");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
  await show(0, 0.34, 7);
  const hash = async () =>
    createHash("sha256")
      .update(await page.screenshot())
      .digest("hex");
  const initial = await hash();
  await show(0, 0.75, 15);
  assert.notEqual(await hash(), initial);
  await show(0, 0.34, 7);
  assert.equal(await hash(), initial, "seek restores particle transforms");
  await page.locator('canvas[tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => document.activeElement.blur());
  assert.notEqual(await hash(), initial, "keyboard inspection rotates");
  await page.evaluate(() => window.viewer.resetCamera());
  await page.waitForTimeout(120);
  assert.equal(await hash(), initial, "reset restores framing");
  await page.setViewportSize({ width: 375, height: 400 });
  if (chapterCount > 8) {
    const ambientKpa = lungProfile.segments.at(-1).endKpa;
    await show(8, 1, 216, {
      ambientKpa,
      bloodThermal: bloodThermalAt(ambientKpa, 1),
    });
    assert.ok((await stats()).blood.warmHeightMm > 0.39);
    assert.equal((await stats()).blood.coolHeightMm, 0);
    await page.screenshot({
      path: join(fileURLToPath(output), "armstrong-blood-mobile.png"),
    });
  }
  await show(1);
  assert.equal(Math.round((await stats()).width), 375);
  await page.evaluate(() => window.viewer.setVisible(false));
  const last = (await stats()).frames;
  await page.evaluate(() =>
    window.viewer.setFrame({ stage: 2, progress: 0.4, time: 4 }),
  );
  await page.waitForTimeout(130);
  assert.equal((await stats()).frames, last);
  await page.evaluate(() => window.viewer.setVisible(true));
  await page.waitForFunction(() =>
    document.querySelector("svg").textContent.includes("Subcutaneous"),
  );
  await page.evaluate(() => window.viewer.dispose());
  assert.equal(await page.locator("canvas").count(), 0);
  assert.deepEqual(errors, [], "browser errors");
  const results = {
    browser: browser.version(),
    gpuMode,
    gpu,
    samples,
    playback,
    errors,
  };
  await writeFile(
    new URL("metrics-" + gpuMode + ".json", output),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
  await server?.close();
}

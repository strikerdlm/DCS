import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { profiles, stateAt, extremeAscentMinute } from "../model/index.ts";

// Exercise the deployed bundle under a subpath, including local fonts and model files.
const root = fileURLToPath(new URL("../", import.meta.url));
const server = await preview({
  root,
  base: "/atlas/",
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
let browser;
const output = new URL("../.artifacts/browser/", import.meta.url);
const setSlider = (page, id, n) =>
  page.locator("#" + id).evaluate((e, v) => {
    e.value = String(v);
    e.dispatchEvent(new Event("input", { bubbles: true }));
  }, n);
try {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const errors = [],
    badResponses = [],
    glbs = new Set();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (r) => {
    if (r.status() >= 400) badResponses.push([r.status(), r.url()]);
    if (r.ok() && r.url().endsWith(".glb")) glbs.add(r.url().split("/").at(-1));
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator("#plate-img").evaluate((img) => img.decode());
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.title(), "Altitude decompression · Strata");
  assert.equal(await page.locator("#alt").innerText(), "0");
  assert.equal(await page.locator("#profile").inputValue(), "2");
  assert(await page.getByText("Author: Dr Diego Malpica - Aerospace Medicine",{exact:true}).first().isVisible());
  assert.equal(await page.locator(".chapter").count(), 9);
  assert.equal(await page.locator("#speed").innerText(), "2×");
  await setSlider(page,"tour",136);
  await page.locator("#plate-img").evaluate(img=>img.decode());
  assert.match(await page.locator("#plate-img").getAttribute("src"),/alveolar-interface\.webp/);
  assert.match(await page.locator("#lung-context").innerText(),/36,342 ft/);
  assert.match(await page.locator("#lung-flux").innerText(),/Blood → air/);
  await setSlider(page,"altitude-seek",63000);
  assert.match(await page.locator("#lung-context").innerText(),/water saturation/);
  assert.equal(await page.locator("#lung-flux").innerText(),"—");
  await page.locator("#relink").click();
  assert.equal(await page.locator("#profile option").count(), 5);
  assert.equal(await page.locator("#observed-context").isVisible(), false);
  await page.locator('[data-index="7"]').click();
  assert.match(await page.locator("#plate-img").getAttribute("src"), /neural-atlas\.webp/);
  await page.locator('[data-index="2"]').click();
  await setSlider(page, "altitude-seek", 63000);
  assert.match(await page.locator("#seed-radius").innerText(), /μm/);
  assert.match(await page.locator("#seed-phase").innerText(), /Growing/);
  await page.locator('[data-index="3"]').click();
  assert.equal(await page.locator("#study-count").innerText(), "3 / 20");
  await setSlider(page, "study-visit", 8);
  assert.equal(await page.locator("#study-count").innerText(), "10 / 20");
  await page.locator("#rest-group").selectOption("rest60");
  assert.equal(await page.locator("#study-count").innerText(), "8 / 20");
  await page.locator("#rest-group").selectOption("rest120");
  assert.equal(await page.locator("#study-count").innerText(), "6 / 20");
  await page.locator("#follow-study").click();
  assert.equal(await page.locator("#study-count").innerText(), "1 / 20");
  await page.locator("#rest-group").selectOption("rest0");
  await setSlider(page, "tour", 94);
  await page.screenshot({path: fileURLToPath(new URL("doppler.png", output)), fullPage: true});
  await page.locator("#relink").click();

  assert.deepEqual(await page.locator(".outcome b").allTextContents(), Array(4).fill("Unavailable"));
  await page.locator('[data-index="8"]').click();
  await page.locator("#plate-mode").click();
  await page.locator("#plate-img").evaluate(img => img.decode());
  await setSlider(page, "altitude-seek", 62754);
  assert.match(await page.locator("#water-state").innerText(), /Below/);
  await setSlider(page, "altitude-seek", 62755);
  assert.match(await page.locator("#water-state").innerText(), /possible/);
  const currentPlate = () => page.locator("#plate-img").getAttribute("src");

  const terminalSensitivity = page.locator("#terminal-pressure-sensitivity");
  await terminalSensitivity.locator("summary").click();
  assert(await terminalSensitivity.getByRole("table").isVisible());
  assert.match(await terminalSensitivity.locator("caption").innerText(), /margins in Pa/);
  assert.deepEqual(await terminalSensitivity.locator("tbody th").allTextContents(), ["−50", "0", "+50"]);
  const marginSigns = (await terminalSensitivity.locator("tbody td").allTextContents()).map(s => s[0]);
  assert.deepEqual(marginSigns, ["+", "+", "+", "−", "−", "−"]);
  assert.match(await terminalSensitivity.locator("p").innerText(), /84\.7 Pa/);
  await terminalSensitivity.locator("summary").click();

  for (const altitude of [62755, 62858, 62859, 62000, 63000]) {
    await setSlider(page, "altitude-seek", altitude);
    const possible = altitude >= 62859;
    assert.equal(await page.locator("#plate-img").getAttribute("data-thermal-state"),possible?"live":"baseline");
    assert.equal((await page.locator("#warm-gate").innerText()).includes("Surface vapor possible"), possible);
    if(possible) assert.ok(await page.locator("#thermal-cross").isVisible());
    assert.match(await page.locator("#blood-intact").innerText(), /above vapor pressure/);
  }
  await setSlider(page, "altitude-seek", 63000);
  assert.equal(await page.locator("#alt").innerText(), "63,000");
  assert.equal(await page.locator("#pressure").innerText(), "6.209");
  assert.equal(await page.locator("#water-margin").innerText(), "+0.074 kPa");
  await setSlider(page,"thermal-time",0.2);
  assert.equal(await page.locator("#cool-temp").innerText(),"36.950 °C");
  assert.equal(await page.locator("#warm-temp").innerText(),"37.000 °C");
  await page.waitForFunction(()=>{
    const warm=document.querySelector("#warm-section-line").getAttribute("d"),cool=document.querySelector("#cool-section-line").getAttribute("d");
    return warm?.length>200&&cool?.length>200&&warm!==cool;
  });
  await setSlider(page,"thermal-time",0.8);
  assert.equal(await page.locator("#cool-gate").innerText(),"Above vapor pressure");
  await setSlider(page,"thermal-time",1);
  assert.ok((await currentPlate()).endsWith("armstrong-thermal-endpoint.webp"));
  await page.locator("#thermal-film").click();
  assert.match(await page.locator("#dialog video").getAttribute("src"),/armstrong-thermal\.mp4/);
  assert.match(await page.locator("#dialog track").getAttribute("src"),/armstrong-thermal\.vtt/);
  await page.waitForFunction(()=>document.querySelector("#dialog video")?.videoWidth>=640);
  await page.locator("#close").click();
  const start=await page.evaluate(()=>{
    document.querySelector("#thermal-replay").click();
    const altitude=document.querySelector("#alt").textContent;
    document.querySelector("#play").click();
    return altitude;
  });
  assert.equal(start,"0");
  assert.equal(await page.locator("#tour").getAttribute("max"),"18");
  assert.equal(await page.locator("#speed").innerText(),"1×");
  const extreme=profiles.find(p=>p.id==="extreme_63000");
  const lastAscent=extremeAscentMinute(extreme,61000);
  for(const [second,minute] of [[0,extreme.ascentStartMin],[3,(extreme.ascentStartMin+lastAscent)/2],[6,lastAscent],[9,(lastAscent+extreme.arrivalMin)/2],[12,extreme.arrivalMin],[15,(extreme.arrivalMin+extreme.totalMin)/2],[18,extreme.totalMin]]){
    await setSlider(page,"tour",second);
    assert.equal(await page.locator("#pressure").textContent(),stateAt(extreme,minute).pressureKpa.toFixed(3));
    assert.equal(await page.locator("#alt").textContent(),Math.round(stateAt(extreme,minute).altitudeFt).toLocaleString("en-US"));
  }
  await page.locator("#thermal-return").click();
  assert.equal(await page.locator("#tour").getAttribute("max"),"216");
  assert.equal(await page.locator("#speed").innerText(),"2×");
  await setSlider(page,"thermal-time",1);
  await page.screenshot({path: fileURLToPath(new URL("armstrong.png", output)), fullPage: true});
  await setSlider(page, "tour", 216);
  assert.equal(await page.locator("#e-time").innerText(), "31:00.0");
  await page.locator('[data-index="0"]').click();
  await page.screenshot({
    path: fileURLToPath(new URL("desktop.png", output)),
    fullPage: true,
  });
  await page.locator("#watch-film").click();
  assert(await page.locator("dialog video").isVisible());
  const media = await page.locator("video").getAttribute("src");
  const header = await page.request.head(new URL(media, page.url()).href);
  assert.equal(header.status(), 200);
  assert.match(header.headers()["content-type"], /video\/mp4/);
  await page.waitForFunction(() => document.querySelector("video")?.duration === 108);
  const dimensions = await page.locator("video").evaluate(video => [video.videoWidth, video.videoHeight]);
  assert.deepEqual(dimensions, [1280, 720]);
  await page.locator("video").evaluate(video => {
    video.muted = true;
    video.currentTime = 102;
    return video.play();
  });
  await page.waitForFunction(() => document.querySelector("video").currentTime > 102.1);
  await page.locator("#switch-film").click();
  await page.waitForFunction(() => document.querySelector("video")?.duration === 48);
  assert.match(await page.locator("video").getAttribute("src"),/pulmonary-transit.mp4/);
  await page.keyboard.press("Escape");
  await page.locator("#profile").selectOption("0");
  assert.deepEqual(await page.locator(".outcome b").allTextContents(), ["19.1%", "58.7%", "33.4%", "Unavailable"]);
  await page.locator("#guide").click();
  assert(await page.locator("#dialog").isVisible());
  await page.keyboard.press("Escape");
  await page.locator("#nav-refs").click();
  assert((await page.locator("#dialog a").count()) >= 8);
  await page.locator("#close").click();
  await page.locator("#model-info").click();
  assert.match(await page.locator("#dialog-content").innerText(), /Henry/);
  await page.keyboard.press("Escape");
  await page.locator("#horizon").selectOption("now");
  assert.equal(
    await page.locator(".outcome b").first().innerText(),
    "Unavailable",
  );
  await setSlider(page, "exposure", 315);
  assert.equal(await page.locator(".outcome b").first().innerText(), "19.1%");
  await page.locator(".gas summary").click();
  await page.waitForFunction(() =>
    document.getElementById("gas-values").textContent.includes("2.4500"),
  );
  await page.locator(".gas summary").click();
  await page.locator('[data-index="5"]').click();
  assert.equal(await page.locator("#e-time").innerText(), "315.0 min");
  await page.locator("#relink").click();
  assert.notEqual(await page.locator("#e-time").innerText(), "315.0 min");
  for (let i = 0; i < 9; i++) {
    await page.locator('[data-index="' + i + '"]').click();
    await page.locator("#plate-img").evaluate((img) => img.decode());
    assert.equal(
      await page.locator("#scene-no").innerText(),
      String(i + 1).padStart(2, "0") + " / 09",
    );
  }
  await page.locator("#horizon").selectOption("end");
  await page.locator("#profile").selectOption("3");
  assert.deepEqual(await page.locator(".outcome b").allTextContents(), ["3.1%", "Unavailable", "Unavailable", "Unavailable"]);
  await setSlider(page, "exposure", 385);
  await page.locator('[data-index="2"]').click();
  assert.equal(await page.locator("#seed-phase").innerText(), "Dissolved");
  await page.locator("#profile").selectOption("4");
  assert.deepEqual(await page.locator(".outcome b").allTextContents(), ["22.7%", "61.2%", "36.0%", "Unavailable"]);
  await page.locator("#profile").selectOption("1");
  assert.match(await page.locator("#observed-context").innerText(), /1 \/ 148/);
  await page.locator("#group-method").click();
  assert.match(await page.locator("#dialog-content").innerText(), /Profile III/);
  await page.keyboard.press("Escape");
  assert.deepEqual(
    await page.locator(".outcome b").allTextContents(),
    Array(4).fill("Unavailable"),
  );
  await page.locator("#profile").selectOption("0");
  await page.locator("#three-mode").click();
  await page.locator("#play").click();
  await page.locator('#three canvas[tabindex="0"]').waitFor({ state: "visible" });
  await page.locator("#play").click();
  const paused = await page.locator("#tour").inputValue();
  await page.waitForTimeout(200);
  assert.equal(await page.locator("#tour").inputValue(), paused);
  await page.locator("#speed").click();
  assert.equal(await page.locator("#speed").innerText(), "0.5×");
  for (const [i, asset] of [
    [3, "body"],
    [4, "knee"],
    [5, "thorax"],
    [6, "thorax"],
    [7, "cns"],
    [8, "armstrong-blood"],
  ]) {
    await page.locator('[data-index="' + i + '"]').click();
    await page.waitForFunction(
      (key) =>
        performance
          .getEntriesByType("resource")
          .some(
            (r) => r.name.endsWith("/" + key + ".glb") && r.responseEnd > 0,
          ),
      asset,
    );
    if (i === 5) {
      await page.locator("#profile").selectOption("2");
      await setSlider(page,"tour",142.5);
      await page.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>r.name.endsWith("/alveolar.glb")&&r.responseEnd>0));
      assert.match(await page.locator("#lung-fates").innerText(),/24 entered.*0 passed/);
      await page.locator("#route").selectOption("fast-capillary");
      assert.match(await page.locator("#lung-fates").innerText(),/24 entered.*20 passed/);
      await page.locator("#route").selectOption("transpulmonary");
      assert.match(await page.locator("#lung-fates").innerText(),/24 entered.*4 passed/);
      await page.locator("#route").selectOption("none");
    }
    if (i === 6) {
      assert.equal(await page.locator("#route").inputValue(), "none");
      await page.locator("#route").selectOption("pfo");
      await page.locator("#route").selectOption("transpulmonary");
      assert.equal(await page.locator("#route").inputValue(), "transpulmonary");
    }
  }
  assert.deepEqual([...glbs].sort(), [
    "alveolar.glb",
    "armstrong-blood.glb",
    "body.glb",
    "cns.glb",
    "knee.glb",
    "thorax.glb",
  ]);
  await page.locator("#labels").click();
  assert.equal(
    await page.locator("#labels").getAttribute("aria-pressed"),
    "false",
  );
  await page.locator("#camera").click();
  await page.locator("#plate-mode").click();
  await page.locator("#labels").click();
  await page.locator('[data-index="0"]').click();
  await page.locator("#horizon").selectOption("end");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({
    path: fileURLToPath(new URL("mobile.png", output)),
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(badResponses, []);
  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2" || type === "webgl") return null;
      return context.call(this, type, ...args);
    };
  });
  await fallback.goto(server.resolvedUrls.local[0]);
  await fallback.locator("#three-mode").click();
  await fallback.waitForFunction(() =>
    document.getElementById("render-status").textContent.includes("unavailable")
  );
  assert(await fallback.locator("#plate-img").isVisible());
  await fallback.locator('[data-index="8"]').click();
  assert.equal(await fallback.locator("#scene-no").innerText(), "09 / 09");
  await setSlider(fallback,"thermal-time",.4);
  assert.equal(await fallback.locator("#thermal-cross").isVisible(),true);
  assert.equal(await fallback.locator("#plate-img").isVisible(),false);
  await fallback.waitForFunction(()=>document.querySelector("#warm-section-line")?.getAttribute("d")?.length>200);
  await fallback.setViewportSize({width:390,height:844});
  assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await fallback.locator("#viewer").screenshot({path:fileURLToPath(new URL("thermal-mobile.png",output))});
  await fallback.locator("#profile").selectOption("0");
  await fallback.locator('[data-index="8"]').click();
  assert.equal(await fallback.locator("#thermal-time").isVisible(),false);
  assert.equal(await fallback.locator("#cool-temp").innerText(),"37.000 °C");
  await fallback.close();
  const lungPage=await browser.newPage({viewport:{width:1440,height:1000}});
  await lungPage.goto(server.resolvedUrls.local[0]+"?chapter=lung");
  await lungPage.locator('#three canvas[tabindex="0"]').waitFor({state:"visible"});
  await lungPage.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>r.name.endsWith("/alveolar.glb")&&r.responseEnd>0));
  await lungPage.locator("#route").selectOption("fast-capillary");
  await setSlider(lungPage,"tour",135.822);
  await lungPage.waitForFunction(()=>document.querySelector("#three")?.textContent.includes("Dissolved N₂"));
  await lungPage.locator("#viewer").screenshot({path:fileURLToPath(new URL("pulmonary.png",output))});
  await lungPage.setViewportSize({width:390,height:844});
  assert.equal(await lungPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await lungPage.close();
  console.log(
    "PASS · production subpath, warm and cooling blood, mesh-registered live plate sections, three films, six 3D assets, five profiles, cohort comparison, Doppler visits, alveolar gas exchange and three transport conditions, CNS, ebullism, clocks, horizons, playback, mobile and fallback. Browser " +
      browser.version(),
  );
} finally {
  await browser?.close();
  await server.close();
}

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = fileURLToPath(new URL("../.artifacts/explorer/", import.meta.url));
await mkdir(out, { recursive: true });
const server = await createServer({
  root,
  base: "/atlas/",
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
});
await server.listen();
const address =
  "http://127.0.0.1:" + server.httpServer.address().port + "/atlas/";
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  chromium.executablePath(),
].find((x) => x && existsSync(x));
let browser;
const numeric = async (page, n) => {
  const e = page.locator("#dx-exact");
  await e.fill(String(n));
  await e.press("Enter");
};
const hidden = async (p, q) => !(await p.locator(q).isVisible());
try {
  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(address + "?chapter=armstrong");
  await page.waitForFunction(
    () => document.querySelector("#alt")?.textContent === "63,000",
  );
  assert.match(
    await page.locator("#plate-img").getAttribute("src"),
    /armstrong-thermal-endpoint/,
  );
  assert.match(
    await page.locator("#blood-intact").innerText(),
    /above vapor pressure/,
  );
  assert.equal(
    await page.locator("main>footer .author-credit").innerText(),
    "Author: Dr Diego Malpica - Aerospace Medicine",
  );
  await page.locator("#expand-plot").click();
  await page.waitForFunction(() =>
    document.querySelector("#data-explorer")?.classList.contains("dx-wide"),
  );
  await page.waitForFunction(
    () => document.fullscreenElement?.id === "dx-surface",
  );
  assert.equal(await page.locator("#dx-metric").inputValue(), "margin");
  assert.equal(await page.locator("#dx-window").inputValue(), "plateau");
  assert.equal(await page.locator("#dx-clock").inputValue(), "1");
  assert.match(
    await page.locator("#dx-values").innerText(),
    /Thermodynamically possible/,
  );
  assert.equal(
    await page.locator("#dx-foot,.dx-foot").innerText(),
    "Author: Dr Diego Malpica - Aerospace Medicine",
  );
  assert.ok(
    (await page.locator("#dx-plot").evaluate((e) => e.clientWidth)) > 740,
  );
  await page.screenshot({ path: out + "/desktop.png" });
  await page.locator("#dx-metric").selectOption("temperature");
  assert.match(await page.locator("#dx-legend").innerText(), /36.75/);
  assert.match(await page.locator("#dx-evidence").innerText(), /prescribed/i);
  await numeric(page, 0.25);
  assert.ok(
    Math.abs(
      parseFloat(await page.locator("#cool-temp").textContent()) - 36.9375,
    ) < 0.00051,
  );
  await page.locator("#dx-metric").selectOption("vapor");
  assert.match(
    await page.locator("#dx-legend").innerText(),
    /absolute pressure/,
  );
  await page.locator("#dx-size").click();
  await page.waitForFunction(
    () =>
      !document.fullscreenElement &&
      !document.querySelector("#data-explorer").classList.contains("dx-wide"),
  );
  await page.locator("#dx-tab-exposure").click();
  await page.locator("#dx-window").selectOption("all");
  await numeric(page, 30.2);
  assert.ok(
    Math.abs(Number(await page.locator("#exposure").inputValue()) - 30.2) <
      0.001,
  );
  assert.match(
    await page.locator("#plate-img").getAttribute("src"),
    /armstrong-thermal-baseline\.webp/,
  );
  await page.locator("#dx-plot").focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(Number(await page.locator("#exposure").inputValue()) > 30.2);
  for (const value of ["0", "3", "4", "1", "2"]) {
    await page.locator("#dx-profile").selectOption(value);
    assert.equal(await page.locator("#profile").inputValue(), value);
    await page.locator("#dx-tab-group").click();
    await page.locator("#dx-plot").focus();
    await page.keyboard.press("End");
    const fills = await page.locator("#dx-values").innerText();
    if (value === "1") assert.match(fills, /1 \/ 148/);
    if (value === "0") assert.match(fills, /19.13%/);
    if (value === "3") assert.match(fills, /3.10%/);
    if (value === "4") assert.match(fills, /22.72%/);
    if (value === "2")
      assert.ok(await page.locator(".dx-no-values").isVisible());
    await page.locator("#dx-tab-exposure").click();
  }
  await page.locator("#dx-tab-doppler").click();
  assert.equal(await page.locator("#dx-profile").isDisabled(), true);
  await page.locator("#dx-arm").selectOption("rest0");
  await numeric(page, 90);
  assert.match(await page.locator("#dx-values").innerText(), /10 \/ 20/);
  assert.equal(await page.locator("#study-visit").inputValue(), "6");
  const paired = page.locator("#dx-paired");
  const summary = paired.locator("summary");
  await numeric(page, 60);
  await summary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await paired.getAttribute("open"), "");
  const pairedTable = paired.getByRole("table");
  assert.match(await pairedTable.locator("caption").innerText(), /60 min.*20 paired participants/);
  assert.deepEqual(
    await pairedTable.getByRole("row", { name: /^60 min rest vs 120 min rest / })
      .getByRole("cell").allTextContents(),
    ["3", "2", "2", "13", "0"],
  );
  assert.equal(await pairedTable.getByRole("columnheader", { name: "95% CI (pp)" }).count(), 0);
  await numeric(page, 105);
  assert.match(await pairedTable.locator("caption").innerText(), /105 min/);
  assert.ok(await hidden(page, "#dx-paired-ci-note"));
  await numeric(page, 120);
  assert.match(await pairedTable.locator("caption").innerText(), /120 min.*20 paired participants/);
  assert.deepEqual(
    await pairedTable.getByRole("row", { name: /^Immediate decompression vs 120 min rest / })
      .getByRole("cell").allTextContents(),
    ["6", "4", "0", "10", "+20", "-0.07 to 37.41"],
  );
  assert.ok(await page.locator("#dx-paired-ci-note").isVisible());
  assert.ok(await pairedTable.getByRole("columnheader", { name: "95% CI (pp)" }).isVisible());
  await numeric(page, 105);
  assert.ok(await hidden(page, "#dx-paired-ci-head"));
  assert.ok(await hidden(page, "#dx-paired-ci-note"));
  await numeric(page, 120);
  const held = await page.locator("#exposure").inputValue();
  await page.locator("#dx-tab-lung").click();
  assert.ok(await hidden(page, "#dx-paired"));
  await page.locator("#dx-metric").selectOption("fates");
  await numeric(page, 6);
  assert.equal(await page.locator("#exposure").inputValue(), held);
  await page.locator("#dx-tab-exposure").click();
  await numeric(page, 30.816420733619367);
  await page.locator("#dx-tab-lung").click();
  await page.locator("#dx-route").selectOption("fast-capillary");
  await numeric(page, 8);
  assert.match(await page.locator("#dx-legend").innerText(), /Passed\s+20/);
  await page.locator("#dx-metric").selectOption("radius");
  await page.locator("#dx-seed").selectOption({ value: "1" });
  assert.match(await page.locator("#dx-values").innerText(), /Tracer 2/);
  await page.locator("#dx-close").click();
  assert.ok(await hidden(page, "#data-explorer"));
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "expand-plot",
  );
  await page.locator("#plate-mode").click();
  await page.locator("#thermal-time").evaluate((slider) => {
    slider.value = "0.4";
    slider.dispatchEvent(new Event("input"));
  });
  await page.waitForFunction(
    () =>
      document.querySelector("#warm-section-line")?.getAttribute("d")?.length >
      200,
  );
  await page
    .locator(".dashboard")
    .screenshot({ path: out + "/thermal-live.png" });
  await page.locator("#thermal-time").press("End");
  await page.locator("#plate-img").evaluate((image) => image.decode());
  await page
    .locator(".dashboard")
    .screenshot({ path: out + "/thermal-endpoint.png" });
  const replayStart = await page.evaluate(() => {
    document.getElementById("thermal-replay").click();
    const altitude = document.getElementById("alt").textContent;
    document.getElementById("play").click();
    return altitude;
  });
  assert.equal(replayStart, "0");
  const replay = page.locator("#tour");
  assert.equal(await replay.getAttribute("max"), "18");
  for (const [second, altitude, temp] of [
    [6, "61,000", "37.000 °C"],
    [12, "63,000", "37.000 °C"],
    [15, "63,000", "36.875 °C"],
    [18, "63,000", "36.750 °C"],
  ]) {
    await replay.evaluate((e, s) => {
      e.value = String(s);
      e.dispatchEvent(new Event("input"));
    }, second);
    assert.equal(await page.locator("#alt").textContent(), altitude);
    assert.equal(await page.locator("#cool-temp").textContent(), temp);
  }
  await page.locator("#thermal-return").click();
  assert.equal(await replay.getAttribute("max"), "216");
  assert.equal(await replay.inputValue(), "216");
  await page.locator("#thermal-replay").click();
  await page.locator("#profile").selectOption("0");
  assert.equal(await replay.getAttribute("max"), "216");
  assert.equal(await page.locator("#thermal-time").isVisible(), false);
  await page.locator("#profile").selectOption("2");
  await page.locator("#watch-film").click();
  assert.match(
    await page
      .getByRole("link", { name: /Previous edition/ })
      .getAttribute("href"),
    /oral-edition\/armstrong-line.mp4#t=96$/,
  );
  await page.locator("#close").click();
  await page.locator('.chapter[data-index="5"]').click();
  await page.locator("#expand-plot").click();
  await page.locator("#dx-tab-lung").click();
  await page.locator("#dx-route").selectOption("fast-capillary");
  await numeric(page, 4);
  assert.equal(await page.locator("#route").inputValue(), "fast-capillary");
  assert.match(await page.locator("#lung-clock").textContent(), /4\.0/);
  await page.locator("#dx-close").click();
  const small = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await small.addInitScript(() => {
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: () => Promise.reject(new Error("Fullscreen unavailable")),
    });
  });
  await small.goto(address);
  await small.locator("#expand-plot").click();
  await small.waitForFunction(() =>
    document.querySelector("#data-explorer").classList.contains("dx-wide"),
  );
  assert.equal(await small.evaluate(() => document.fullscreenElement), null);
  assert.ok(
    await small.locator("#data-explorer").evaluate((e) => e.clientWidth >= 385),
  );
  assert.ok(
    await small
      .locator("#dx-surface")
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
  );
  await small.locator("#dx-tab-doppler").click();
  await small.locator("#dx-paired summary").click();
  assert.ok(await small.locator("#dx-paired table").isVisible());
  assert.ok(await small.locator("#dx-surface").evaluate((e) => e.scrollWidth <= e.clientWidth));
  await small.screenshot({ path: out + "/mobile.png" });
  await small.locator("#dx-close").click();
  await small.locator("#expand-plot").click();
  await small.keyboard.press("Escape");
  assert.ok(await hidden(small, "#data-explorer"));
  assert.deepEqual(errors, []);
  console.log(
    "Desktop full screen, mobile fallback, keyboard and return focus, five profile scopes, both local clocks, blood comparison and archive link passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}

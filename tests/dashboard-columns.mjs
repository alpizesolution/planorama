// Run with node tests/dashboard-columns.mjs against a local server on port 3000.
// Requires Chrome and Playwright available locally or through NODE_PATH.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.setDefaultTimeout(10000);
  await page.goto("http://localhost:3000/app?view=dashboard");
  const gear = page.locator("#dashboard-customize-btn");
  const dialog = page.getByRole("dialog", { name: "Customize Dashboard" });
  async function checkGear() {
    await gear.waitFor();
    const box = await gear.boundingBox();
    assert.equal(box.width, 44);
    assert.equal(box.height, 44);
    const rail = await page.locator(".calendar-sidebar-rail").boundingBox();
    const nav = await page.locator(".mobile-bottom-nav").boundingBox();
    const right = page.viewportSize().width - box.x - box.width;
    const bottom = (nav?.y ?? page.viewportSize().height) - box.y - box.height;
    console.log(page.viewportSize(), { right, bottom, rail: rail.width });
    assert.equal(right, nav ? 16 : 24);
    assert.equal(bottom, nav ? 16 : 24);
    await gear.click({ trial: true });
  }
  const grid = page.locator(".dashboard-widgets-grid");
  async function checkColumns(value) {
    await page.locator(".dashboard-widgets-grid.dashboard-columns-" + value).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("planorama.dashboard.columns")), value);
    const renderedColumns = await grid.evaluate(element =>
      getComputedStyle(element).gridTemplateColumns.split(" ").length
    );
    assert.equal(renderedColumns, Number(value));
    const physicalColumns = await grid.locator(".dashboard-grid-item").evaluateAll(items =>
      new Set(items.map(item => Math.round(item.getBoundingClientRect().x))).size
    );
    assert.ok(physicalColumns >= Math.min(Number(value), await grid.locator(".dashboard-grid-item").count()));
    const actual = await grid.locator(".dashboard-masonry-column").evaluateAll(columns =>
      columns.map(column => [...column.querySelectorAll(".dashboard-grid-item")].map(item =>
        item.className.match(/item-([a-z-]+)/)?.[1]
      ))
    );
    if (await grid.locator(".dashboard-grid-item").count() === 6) {
      const savedOrder = [
        "daily-overview",
        "todays-focus",
        "daily-habits",
        "upcoming",
        "mini-calendar",
        "weekly-progress",
      ];
      assert.deepEqual(
        actual,
        Array.from({ length: Number(value) }, (_, column) =>
          savedOrder.filter((_, index) => index % Number(value) === column)
        )
      );
    }
  }

  for (const width of [1366, 1600]) {
    await page.setViewportSize({ width, height: width === 1366 ? 768 : 900 });
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(350);
      await checkGear();
      if (process.env.DASHBOARD_SCREENSHOTS && i === 0) {
        await page.screenshot({ path: `${process.env.DASHBOARD_SCREENSHOTS}/right-gear-${width}.png` });
      }
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      await checkGear();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.locator(".sidebar-edge-toggle-btn").click();
    }
  }
  await page.waitForTimeout(350);
  await gear.focus();
  await page.keyboard.press("Enter");
  await dialog.waitFor();
  await page.waitForSelector(".dashboard-modal-close-btn:focus");
  const options = page.getByRole("group", { name: "Desktop dashboard columns" });
  for (const value of ["4", "1", "3", "2"]) {
    const button = options.getByRole("button", { name: value, exact: true });
    await button.click();
    await checkColumns(value);
    assert.equal(await button.getAttribute("aria-pressed"), "true");
  }
  await dialog.getByTitle("Hide Upcoming", { exact: true }).click();
  await dialog.getByLabel("Move Daily Overview down").click();
  await page.keyboard.press("Escape");
  await page.waitForSelector("#dashboard-customize-btn:focus");
  await page.reload();
  await checkColumns("2");
  await grid.locator(".item-todays-focus:first-child").waitFor();
  assert.equal(await grid.locator(".item-upcoming").count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  await checkGear();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await checkGear();
  await gear.click();
  await dialog.getByRole("tab", { name: "Mobile Layout" }).click();
  await dialog.getByLabel("Mobile widget preferences").waitFor();
  console.log("Gear, keyboard, columns, ordering, visibility, reload and mobile passed.");
} finally {
  await browser.close();
}

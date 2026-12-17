// Captures landing page images and a short video from the live demo (no sign-in, no Onshape API calls).
// Runs in GitHub Actions (see .github/workflows/screens.yml); results go to ./out.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const SITE = process.env.SITE ?? "https://cadstream-omega.vercel.app";
const OUT = "out";
mkdirSync(`${OUT}/frames`, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => log("PAGEERR", e.message));
await page.addInitScript(() => {
  localStorage.setItem("cadstream-cookie-notice-v1", "1");
  localStorage.setItem("cadstream-part-preview", "on");
});
page.setDefaultTimeout(600_000);

await page.goto(`${SITE}/demo`);
log("waiting for the model");
await page.waitForSelector("text=Parts", { timeout: 600_000 });
await page.waitForFunction(() => !document.body.innerText.includes("Preparing 3D view") && !document.body.innerText.includes("Downloading"), null, { timeout: 600_000 });
await page.waitForFunction(() => !document.body.innerText.includes("Drawing edges"), null, { timeout: 600_000 });
await page.waitForTimeout(3000);

const card = page.locator("section.card").first();
const box = await card.boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
await card.screenshot({ path: `${OUT}/robot.png` });
log("robot.png");

// CAD tools: pick a part near the middle, open the part tree
for (const [dx, dy] of [[0, 0], [30, 20], [-40, 10], [20, -40], [-20, 40]]) {
  await page.mouse.click(cx + dx, cy + dy);
  await page.waitForTimeout(2500);
  if (await page.locator("text=Hide 3D").count()) break;
}
await page.click("text=☰ Parts");
await page.waitForTimeout(4000);
await card.screenshot({ path: `${OUT}/tools.png` });
log("tools.png");
await page.click("text=☰ Parts");
await page.keyboard.press("Escape");
await page.waitForTimeout(1500);

// Field
await page.click("text=Field");
log("waiting for the field");
await page.waitForTimeout(45_000);
await card.screenshot({ path: `${OUT}/field.png` });
log("field.png");

// Video: drag the robot around the field, one frame per step
await page.click("text=Move robot");
await page.waitForTimeout(1500);
const frame = async (i) => card.screenshot({ path: `${OUT}/frames/f${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 85 });
let i = 0;
for (let k = 0; k < 8; k++) await frame(i++); // hold
await page.mouse.move(cx, cy);
await page.mouse.down();
const N = 70;
for (let s = 1; s <= N; s++) {
  const t = s / N;
  await page.mouse.move(cx + Math.sin(t * Math.PI * 2) * 260, cy + Math.sin(t * Math.PI * 4) * 70, { steps: 2 });
  await page.waitForTimeout(250);
  await frame(i++);
}
await page.mouse.up();
// Turn on the spot with the arrow keys
for (let k = 0; k < 24; k++) {
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(120);
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(250);
  await frame(i++);
}
for (let k = 0; k < 8; k++) await frame(i++);
log("frames", i);
await browser.close();

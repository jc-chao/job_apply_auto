// Renders the extension icons and every Chrome Web Store image from the
// HTML/SVG sources in store/src/ using headless Chrome:
//   extension/icons/icon-{16,32,48,128}.png
//   store/assets/{screenshot-*,promo-*}.png
// Usage: npm run assets   (set CHROME=/path/to/chrome if it isn't auto-found)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "store", "src");
const BUILD = path.join(ROOT, "store", "build");
const ASSETS = path.join(ROOT, "store", "assets");
const ICONS = path.join(ROOT, "extension", "icons");

const CHROME_CANDIDATES = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("Chrome not found; set CHROME=/path/to/chrome");

const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "form-autofill-assets-"));

// Branded Chrome sometimes lingers after writing the screenshot (updater /
// crashpad housekeeping), so wait for the file instead of the process exit.
async function render(htmlFile, outFile, width, height, scale = 1) {
  fs.rmSync(outFile, { force: true });
  const proc = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--allow-file-access-from-files",
    `--force-device-scale-factor=${scale}`,
    "--default-background-color=00000000",
    "--virtual-time-budget=3000",
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--screenshot=${outFile}`,
    pathToFileURL(htmlFile).href,
  ], { stdio: "ignore" });
  let exited = false;
  proc.on("exit", () => (exited = true));
  const deadline = Date.now() + 30_000;
  let lastSize = -1;
  for (;;) {
    await new Promise((r) => setTimeout(r, 250));
    const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
    if (size > 0 && (exited || size === lastSize)) break;
    if (exited || Date.now() > deadline) {
      proc.kill();
      throw new Error(`Chrome produced no screenshot for ${path.basename(htmlFile)}`);
    }
    lastSize = size;
  }
  if (!exited) proc.kill();
  console.log(`${path.relative(ROOT, outFile)}  ${width * scale}x${height * scale}`);
}

// The real popup/options pages, re-based onto extension/ and with the
// chrome.* API stub injected, so screenshots show the actual UI.
function stubPage(name, extraScript = "") {
  const html = fs.readFileSync(path.join(ROOT, "extension", name), "utf8").replace(
    "<head>",
    `<head>
    <base href="../../extension/" />
    <script src="../store/src/demo-profile.js"></script>
    <script>${extraScript}</script>
    <script src="../store/src/demo-harness.js"></script>`,
  );
  fs.writeFileSync(path.join(BUILD, name), html);
}

for (const dir of [BUILD, ASSETS, ICONS]) fs.mkdirSync(dir, { recursive: true });

// The icon SVG is inlined (not an <img>) so there's no load to race the
// screenshot; the window size sets the rendered icon size.
fs.writeFileSync(
  path.join(BUILD, "icon.html"),
  `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>
  ${fs.readFileSync(path.join(SRC, "icon.svg"), "utf8")}`,
);

stubPage("popup.html");
stubPage(
  "options.html",
  `DEMO.learnedFields = { "riverside-makers.example": {
    "how did you hear about us heard": "A friend at work",
    "dietary requirements diet": "Vegetarian" } };`,
);

try {
  for (const size of [16, 32, 48]) {
    await render(path.join(BUILD, "icon.html"), path.join(ICONS, `icon-${size}.png`), size, size);
  }
  // Headless Chrome writes a blank image for a 128x128 window specifically,
  // so the 128px icon is a 64px window at 2x device scale.
  await render(path.join(BUILD, "icon.html"), path.join(ICONS, "icon-128.png"), 64, 64, 2);
  await render(path.join(SRC, "screenshot-1-fill.html"), path.join(ASSETS, "screenshot-1-fill.png"), 1280, 800);
  await render(path.join(SRC, "screenshot-2-profile.html"), path.join(ASSETS, "screenshot-2-profile.png"), 1280, 800);
  await render(path.join(SRC, "screenshot-3-checkout.html"), path.join(ASSETS, "screenshot-3-checkout.png"), 1280, 800);
  await render(path.join(SRC, "promo-tile.html"), path.join(ASSETS, "promo-small-440x280.png"), 440, 280);
  await render(path.join(SRC, "promo-tile.html"), path.join(ASSETS, "promo-marquee-1400x560.png"), 1400, 560);
  fs.copyFileSync(path.join(ICONS, "icon-128.png"), path.join(ASSETS, "store-icon-128.png"));
} finally {
  fs.rmSync(profileDir, { recursive: true, force: true });
}

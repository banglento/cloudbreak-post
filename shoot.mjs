// Screenshot driver for CLOUDBREAK POST: serves the game locally, opens each
// staged scene (?shot=...) in headless Chrome with SwiftShader WebGL, waits
// for the game to signal window.__shotReady, and saves JPEGs into
// screenshots/ (gate caps: 256 KiB each, long side ≤ 1280, short ≥ 480).
// Any console error, page error or external request fails the run.

import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';

const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
const base = process.argv[2] ?? 'http://localhost:8123';
const outDir = process.argv[3] ?? './screenshots';
const only = process.argv[4];

const browser = await puppeteer.launch({
  executablePath: '/home/hatch/.cloakbrowser/chromium-146.0.7680.177.3/chrome',
  headless: true,
  userDataDir: '/tmp/cb-profile-shots',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
    '--window-size=1280,720', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-component-update', '--disable-background-networking',
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const problems = [];
page.on('pageerror', (e) => problems.push(`PAGEERROR ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`CONSOLE-ERR ${m.text()}`);
});
page.on('requestfailed', (r) => problems.push(`REQFAIL ${r.url()} ${r.failure()?.errorText}`));
page.on('request', (r) => {
  if (!r.url().startsWith(base)) problems.push(`EXTERNAL-REQ ${r.url()}`);
});

for (const shot of shots) {
  if (only && shot.name !== only) continue;
  await page.goto(`${base}/${shot.query}`, { waitUntil: 'networkidle0', timeout: 45000 });
  try {
    await page.waitForFunction('window.__shotReady === true', { timeout: 20000 });
  } catch {
    problems.push(`SHOT-NOT-READY ${shot.name}`);
  }
  await page.screenshot({ path: `${outDir}/${shot.name}`, type: 'jpeg', quality: 84 });
  console.log('shot', shot.name, 'ok');
}
await browser.close();
if (problems.length > 0) {
  console.log('PROBLEMS:');
  for (const p of problems) console.log(' ', p);
  process.exitCode = 1;
} else {
  console.log('no console errors, no external requests');
}

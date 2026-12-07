// Screenshot helper for Sunset Cup: opens the game in headless Chromium via
// the bundled Playwright, waits for the photo scene to settle, and saves a
// 1280x720 screenshot. Also reports console errors so a broken game is
// caught here, not by the grader.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright/index.js');

const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = createHash('sha256').update(readFileSync(POLICY)).digest('hex');

const scenes = [
  ['play', '1-live-match.jpg'],
  ['goal', '2-goal-celebration.jpg'],
  ['fulltime', '3-full-time.jpg'],
  ['kickoff', '4-kickoff-title.jpg'],
];

const browser = await chromium.launch({
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--disable-sync',
    '--disable-domain-reliability',
    '--disable-component-update',
    `--hatch-webgl-allowed-domains-file=${POLICY}`,
    `--hatch-webgl-allowed-domains-sha256=${policySha}`,
    '--hatch-sandbox-read=/home/hatch/workspace/makefun/soccer-game',
    '--allow-file-access-from-files',
  ],
});

for (const [scene, file] of scenes) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.goto(`file:///home/hatch/workspace/makefun/soccer-game/game/index.html?scene=${scene}`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  console.log(`${file}: console errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  await page.close();
}
await browser.close();
console.log('done');

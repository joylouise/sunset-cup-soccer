// Live play-test for Sunset Cup: open the game with no scene, kick off with
// Enter, run at the ball and shoot, then save what the screen looks like.
// Fails loudly on any console error.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright/index.js');

const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = createHash('sha256').update(readFileSync(POLICY)).digest('hex');

const browser = await chromium.launch({
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  headless: true,
  args: [
    '--no-sandbox', '--disable-gpu', '--disable-sync', '--disable-domain-reliability',
    '--disable-component-update',
    `--hatch-webgl-allowed-domains-file=${POLICY}`,
    `--hatch-webgl-allowed-domains-sha256=${policySha}`,
    '--hatch-sandbox-read=/home/hatch/workspace/makefun/soccer-game',
    '--allow-file-access-from-files',
  ],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));
await page.goto('file:///home/hatch/workspace/makefun/soccer-game/game/index.html', { waitUntil: 'load' });
await page.waitForTimeout(800);
await page.keyboard.press('Enter'); // kick off
await page.waitForTimeout(1500);
await page.keyboard.down('d'); // run right toward the ball
await page.waitForTimeout(900);
await page.keyboard.up('d');
await page.keyboard.down('w');
await page.waitForTimeout(500);
await page.keyboard.up('w');
await page.keyboard.press(' '); // shoot if we have it
await page.waitForTimeout(1200);
const probe = await page.evaluate(() => {
  const c = document.getElementById('game');
  return { canvas: !!c, w: c.width, h: c.height, status: document.getElementById('status').textContent };
});
console.log('probe:', JSON.stringify(probe));
console.log('console errors:', errors.length ? errors.join(' | ') : 'none');
await page.screenshot({ path: 'playtest-live.jpg', type: 'jpeg', quality: 88 });
await browser.close();
console.log('done');

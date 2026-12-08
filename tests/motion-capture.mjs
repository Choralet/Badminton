// One-off motion evidence: drives the app against the emulators, slows every animation 20x
// (CDP Animation.setPlaybackRate) and screenshots a region through each transition.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
process.env.VITE_EMULATORS = '1';
const { createServer } = await import('vite');
const server = await createServer({ server: { port: 5199, host: '127.0.0.1', strictPort: true }, logLevel: 'warn' });
await server.listen();
const BASE = 'http://127.0.0.1:5199/';
const OUT = process.argv[2];
const REDUCED = process.argv[3] === 'reduced';
const RATE = 0.05;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: REDUCED ? 'reduce' : 'no-preference' });
const A = await ctx.newPage();
A.on('pageerror', (e) => console.log('[pageerror]', e.message));
const cdp = await ctx.newCDPSession(A);
await cdp.send('Animation.enable');
const slow = (r) => cdp.send('Animation.setPlaybackRate', { playbackRate: r });

/** Trigger, then screenshot `region` for `animMs` of animation time. */
async function film(name, trigger, region, animMs, frames = 10, rate = RATE) {
  const dir = `${OUT}/${name}`;
  mkdirSync(dir, { recursive: true });
  const clip = async () => {
    const b = await A.locator(region).first().boundingBox();
    return b && { x: Math.max(0, b.x - 6), y: Math.max(0, b.y - 6), width: b.width + 12, height: b.height + 12 };
  };
  const c0 = await clip();
  await A.screenshot({ path: `${dir}/00-before.png`, clip: c0 });
  await slow(rate);
  const t0 = Date.now();
  await trigger();
  const real = animMs / rate;
  const times = [];
  for (let i = 1; i <= frames; i++) {
    const target = (real * i) / frames;
    const wait = t0 + target - Date.now();
    if (wait > 0) await sleep(wait);
    const t = Math.round((Date.now() - t0) * rate);
    times.push(t);
    await A.screenshot({ path: `${dir}/${String(i).padStart(2, '0')}-${t}ms.png`, clip: (await clip()) ?? c0 });
  }
  await slow(1);
  await sleep(400);
  await A.screenshot({ path: `${dir}/99-settled.png`, clip: (await clip()) ?? c0 });
  writeFileSync(`${dir}/times.json`, JSON.stringify(times));
  console.log('filmed', name, times.join(','));
}

await A.goto(BASE);
await A.getByRole('button', { name: /English/ }).click();
await A.getByRole('button', { name: /Court green/ }).click();
await A.getByRole('button', { name: 'Get started' }).click();
await A.getByLabel('Your nickname').fill('Arch');
await A.getByRole('button', { name: 'Start a party' }).click();
await A.waitForURL(/players/);
for (const n of ['Ton', 'Boss', 'Bank', 'Ploy']) {
  await A.getByPlaceholder('Add a player').fill(n);
  await A.getByRole('button', { name: 'Add', exact: true }).click();
}
await A.getByText('Ploy').waitFor();
await A.getByRole('button', { name: 'Courts' }).click();
await A.getByRole('button', { name: 'Start a match on Court 1' }).click();
await A.waitForURL(/setup/);
await sleep(500);

// Setup: a tapped name flies into its team card.
await film('setup-fly', () => A.locator('.ro .n', { hasText: 'Boss' }).click(), '.teams', 400, 8);
await A.locator('.ro .n', { hasText: 'Bank' }).click();
await A.locator('.ro .n', { hasText: 'Ton' }).click();
await A.locator('.ro .n', { hasText: 'Ploy' }).click();
await sleep(500);
await film('setup-swap', () => A.getByRole('button', { name: 'Swap teams' }).click(), '.teams', 400, 8);
await A.getByRole('button', { name: 'Swap teams' }).click();
await A.getByRole('button', { name: 'Change' }).click();
for (let i = 0; i < 20 && Number(await A.locator('.tv').textContent()) > 7; i++) await A.getByRole('button', { name: '−1' }).click();
await A.locator('.startbar .btn').click();
await A.waitForURL(/\/m\//);
await A.setViewportSize({ width: 844, height: 390 });
await sleep(800);

// The point: split-flap turn on the tapped side.
await film('flip', () => A.locator('.tap[data-team="0"]').click(), '.tap[data-team="0"] .flip', 420, 12);
await sleep(1200);
// Serving side scores again: its players swap service boxes on the strip.
await film('strip', () => A.locator('.tap[data-team="0"]').click(), '.court-row', 420, 10);
await sleep(1200);
await film('service-over', () => A.locator('.tap[data-team="1"]').click(), '.court-row', 320, 8);
await sleep(1200);
await A.locator('.tap[data-team="0"]').click(); await sleep(1100); // 3-0
// 4th point = interval at 4 for a 7-point game: change of ends.
await film('ends', () => A.locator('.tap[data-team="0"]').click(), '.halves', 560, 12);
await sleep(1500);
// Play out the game to see the match-over panel.
for (let i = 0; i < 2; i++) { await A.locator('.tap[data-team="0"]').click(); await sleep(1100); }
await film('done', () => A.locator('.tap[data-team="0"]').click(), '.halves', 620, 10);
await sleep(1000);
await A.setViewportSize({ width: 390, height: 844 });
await A.getByRole('button', { name: 'See summary' }).click();
await A.locator('.lc-plot svg').first().waitFor();
const sumUrl = A.url();
const lobbyUrl = sumUrl.replace(/\/r\/.*/, '');
await A.goto(lobbyUrl);
await A.getByRole('button', { name: 'End party' }).waitFor();
await film('chart', () => A.goto(sumUrl), '.page', 760, 10);
// Lobby sheet open / close.
await A.goto(lobbyUrl);
await A.getByRole('button', { name: 'End party' }).waitFor();
await film('sheet-open', () => A.getByRole('button', { name: 'End party' }).click(), 'body', 360, 8);
await sleep(300);
await film('sheet-close', () => A.getByRole('button', { name: 'Keep playing' }).click(), 'body', 200, 6, 0.5);
await browser.close();
await server.close();
process.exit(0);

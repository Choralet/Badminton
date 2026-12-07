// Two-phone end-to-end check against the local emulators.
// Run: npm run e2e   (starts the emulators, and Vite inside this script)
// Or, with both already running: node tests/e2e.mjs [baseUrl] [shotDir]
import { createRequire } from 'node:module';
// Uses a globally installed Playwright (require honours NODE_PATH; ESM import doesn't).
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

// With no URL, start Vite here, pointed at the emulators.
let server = null;
if (!process.argv[2]) {
  process.env.VITE_EMULATORS = '1';
  const { createServer } = await import('vite');
  server = await createServer({ server: { port: 5199, host: '127.0.0.1', strictPort: true }, logLevel: 'warn' });
  await server.listen();
}
const BASE = process.argv[2] || 'http://127.0.0.1:5199/';
const SHOTS = process.argv[3] || 'tests/screens';
mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const ctxA = await browser.newContext(phone);
const ctxB = await browser.newContext(phone);
const A = await ctxA.newPage();
const B = await ctxB.newPage();
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', (e) => console.log(`[${n} pageerror]`, e.message));
  p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !/INTERNET_DISCONNECTED/.test(m.text()) && console.log(`[${n} console]`, m.text().slice(0, 200)));
}
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` });

/** Score of each team (team 0 first), whichever end each team is at. */
async function scores(p) {
  const read = async (t) => Number(/\((\d+)\)$/.exec(await p.locator(`.tap[data-team="${t}"]`).getAttribute('aria-label'))[1]);
  return [await read(0), await read(1)];
}
async function waitScores(p, want, ms = 5000) {
  const end = Date.now() + ms;
  let got;
  while (Date.now() < end) {
    got = await scores(p);
    if (got[0] === want[0] && got[1] === want[1]) return got;
    await sleep(100);
  }
  return got;
}

// Phone A: first run (English, Green), create a party.
await A.goto(BASE);
await A.getByRole('button', { name: /English/ }).click();
await A.getByRole('button', { name: /Court green/ }).click();
await shot(A, '01-first-run');
await A.getByRole('button', { name: 'Get started' }).click();
await A.getByLabel('Your nickname').fill('Arch');
await shot(A, '02-home');
await A.getByRole('button', { name: 'Start a party' }).click();
await A.waitForURL(/#\/p\/[A-Z0-9]{4}\/players/);
const code = /#\/p\/([A-Z0-9]{4})/.exec(A.url())[1];
check('party created', /^[A-HJ-NP-Z2-9]{4}$/.test(code), code);

// Add today's players (most friends won't open the app).
for (const n of ['Ton', 'Bank', 'Ploy', 'Boss', 'Ping']) {
  await A.getByPlaceholder('Add a player').fill(n);
  await A.getByRole('button', { name: 'Add', exact: true }).click();
}
await A.getByText('Ping').waitFor();
check('players added', (await A.locator('.pl-row').count()) === 5);
await shot(A, '03-players');

// Phone B: opens the invite link, first run in Thai + Light, joins.
await B.goto(`${BASE}#/p/${code}`);
await B.getByRole('button', { name: /ไทย/ }).click();
await B.getByRole('button', { name: /สว่าง/ }).click();
await B.getByRole('button', { name: 'เริ่มใช้งาน' }).click();
await B.getByLabel('ชื่อเล่นของคุณ').fill('Mew');
await shot(B, '04-join');
await B.getByRole('button', { name: 'เข้าร่วม' }).click();
await B.locator('.ph h1').filter({ hasText: /badminton|ก๊วน/ }).waitFor();
check('B joined by link', true);

// A: invite sheet renders a QR.
await A.getByRole('button', { name: new RegExp(`Invite ${code}`) }).click();
check('invite QR shown', await A.locator('.qr svg path').count() === 1);
await shot(A, '05-invite');
await A.getByRole('button', { name: 'Close' }).click();

// A: courts tab → free court → setup, then pick the teams by tapping a team next to each name.
await A.getByRole('button', { name: 'Courts' }).click();
await shot(A, '06-lobby-empty');
await A.getByRole('button', { name: 'Start a match on Court 1' }).click();
await A.waitForURL(/setup\/1/);
const startBtn = A.locator('.startbar .btn');
// Tapping names fills whichever team needs a player.
await A.locator('.ro .n', { hasText: 'Ton' }).click();
await A.locator('.ro .n', { hasText: 'Bank' }).click();
check('tap names: 1 vs 1 → singles', (await startBtn.textContent()).startsWith('Start singles · Ton vs Bank'), await startBtn.textContent());
await A.getByRole('button', { name: 'Boss → Yellow' }).click();
check('uneven teams blocked', await startBtn.isDisabled());
await A.locator('.ro .n', { hasText: 'Ploy' }).click();
check('tap name fills the short team → doubles', (await startBtn.textContent()) === 'Start doubles · Ton + Boss vs Bank + Ploy', await startBtn.textContent());
check('third player blocked from a full team', await A.getByRole('button', { name: 'Ping → Yellow' }).isDisabled());
await A.getByRole('button', { name: 'Swap teams' }).click();
check('swap teams', (await A.locator('.team').first().textContent()).includes('Bank'));
await A.getByRole('button', { name: 'Shuffle' }).click();
check('shuffle keeps 2 vs 2', (await startBtn.textContent()).startsWith('Start doubles'));
await A.getByRole('button', { name: 'Clear' }).click();
check('clear', await startBtn.isDisabled());
for (const n of ['Ton → Yellow', 'Boss → Yellow', 'Bank → Sky', 'Ploy → Sky']) await A.getByRole('button', { name: n }).click();
await A.getByPlaceholder('Add a player').fill('Nat');
await A.getByRole('button', { name: 'Add', exact: true }).click();
await A.getByRole('button', { name: 'Nat → Yellow' }).waitFor();
check('add a player from setup', true);
check('rules folded to one line', (await A.locator('.rules-h').textContent()).startsWith('21 points · 1 game · Yellow serves first'));
await A.locator('.rules-h').click();
await A.getByRole('button', { name: '11', exact: true }).click();
for (let i = 0; i < 4; i++) await A.getByRole('button', { name: '−1' }).click();
check('target stepper to 7', (await A.locator('.tv').textContent()) === '7');
check('cap shown for 7', /capped at 16/.test(await A.locator('.tm .small').last().textContent()));
await A.screenshot({ path: `${SHOTS}/07-setup.png`, fullPage: true });
await startBtn.click();
await A.waitForURL(/\/m\//);
await A.locator('.tap').first().waitFor();
await A.setViewportSize({ width: 844, height: 390 });

// B: sees Court 1 live in the lobby, opens it.
await B.locator('.ct').first().waitFor({ timeout: 8000 });
check('B lobby shows live court', true);
await B.locator('.ct').first().click();
await B.locator('.tap').first().waitFor();
await B.setViewportSize({ width: 844, height: 390 });

// A scores two rallies for the left team; B sees them.
await A.locator('.tap[data-team="0"]').click();
await sleep(750);
await A.locator('.tap[data-team="0"]').click();
check('B sees A taps', String(await waitScores(B, [2, 0])) === '2,0', String(await scores(B)));
await shot(A, '08-scoreboard-green');
await shot(B, '09-scoreboard-light-th');

// Double tap on the same phone within 650 ms counts once.
await sleep(750);
await A.locator('.tap[data-team="1"]').click();
await A.locator('.tap[data-team="1"]').click();
await sleep(300);
check('double tap counted once', String(await waitScores(A, [2, 1])) === '2,1', String(await scores(A)));
check('double-tap toast', (await A.locator('.toast.on').textContent()) === 'Double tap · counted once');

// Race, made deterministic: B is offline (bad gym Wi-Fi) while both score the same rally.
// Same team → counted once, B told so.
await waitScores(B, [2, 1]);
await sleep(750);
await ctxB.setOffline(true);
await B.locator('.offline').waitFor({ timeout: 3000 });
check('offline banner', true);
await B.locator('.tap[data-team="0"]').click();
await A.locator('.tap[data-team="0"]').click();
await waitScores(A, [3, 1]);
await shot(B, '10-offline');
await ctxB.setOffline(false);
await B.locator('.toast.on').filter({ hasText: 'อีกเครื่องกดแต้มนี้แล้ว' }).waitFor({ timeout: 15000 });
const afterDup = [await waitScores(A, [3, 1]), await waitScores(B, [3, 1])];
check('same rally from two phones counts once', afterDup.every((s) => String(s) === '3,1'), JSON.stringify(afterDup));

// Different teams → B is asked who really won it.
await sleep(750);
await ctxB.setOffline(true);
await B.locator('.tap[data-team="1"]').click();
await A.locator('.tap[data-team="0"]').click();
await waitScores(A, [4, 1]);
await ctxB.setOffline(false);
await B.locator('dialog.sheet[open]').waitFor({ timeout: 15000 });
check('conflict prompt on the late phone', (await A.locator('dialog.sheet[open]').count()) === 0);
await shot(B, '11-conflict');
// B says its own call was right: the rally moves to the right-hand team.
await B.locator('dialog.sheet[open] .btn.sec').click();
const s1 = await waitScores(A, [3, 2]);
check('conflict corrected on both phones', String(s1) === '3,2' && String(await waitScores(B, [3, 2])) === '3,2', String(s1));

// Undo on B removes the last rally on both phones.
await B.getByRole('button', { name: 'ย้อน' }).click();
const s2 = [s1[0] + s1[1] - 1];
await sleep(800);
const a2 = await scores(A);
check('undo syncs', a2[0] + a2[1] === s2[0] && String(await waitScores(B, a2)) === String(a2), String(a2));

// Play team 0 to 7 from A (they change ends at 4: the deciding game's interval).
for (let guard = 0; guard < 12; guard++) {
  await sleep(700);
  if ((await A.locator('.done').count()) || (await scores(A))[0] >= 7) break;
  await A.locator('.tap[data-team="0"]').click();
}
await A.locator('.done').waitFor({ timeout: 5000 });
check('ends changed at the interval', (await A.locator('.tap').first().getAttribute('data-team')) === '1');
check('match over overlay', /wins 1–0/.test(await A.locator('.done h2').textContent()));
await shot(A, '12-match-over');
await B.locator('.done').waitFor({ timeout: 5000 });
check('B sees match over', true);

// Summary from the match-over panel.
const final = await scores(A);
await A.getByRole('button', { name: 'See summary' }).click();
await A.setViewportSize({ width: 390, height: 844 });
await A.locator('.res h1').waitFor({ timeout: 8000 });
check('summary names the winners', (await A.locator('.res h1').textContent()) === 'Ton + Boss');
await A.locator('.lc-line').waitFor({ timeout: 8000 });
const rallies = Number(await A.locator('.facts > div').nth(2).locator('b').textContent());
check('summary rally count', rallies === final[0] + final[1], `${rallies} vs ${final}`);
const runText = await A.locator('.facts > div').nth(0).textContent();
check('longest run shown', /^\d+Longest run · (Yellow|Sky)$/.test(runText), runText);
const plot = A.locator('.lc-plot');
const box = await plot.boundingBox();
await A.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
check('chart tooltip on hover', /^\d+–\d+/.test(await A.locator('.lc-tip').textContent()), await A.locator('.lc-tip').textContent());
await shot(A, '13-summary');
await A.locator('details.rl summary').click();
check('rally list (text view)', (await A.locator('details.rl p').textContent()).includes(`${final[0]}–${final[1]}`));
check('next match offered', (await A.getByRole('button', { name: 'Start next match on Court 1' }).count()) === 1);

// B opens the same summary from the lobby's recent results, in Thai.
await B.getByRole('button', { name: 'กลับไปหน้าคอร์ด' }).click();
await B.setViewportSize({ width: 390, height: 844 });
await B.locator('.res-row').first().click();
await B.locator('.res h1').waitFor({ timeout: 8000 });
await B.locator('.lc-line').waitFor({ timeout: 8000 });
check('B summary from lobby', (await B.locator('.res p').textContent()).startsWith('ชนะ'));
await shot(B, '14-summary-light-th');

// Back to the lobby: result recorded, court free, table filled.
await A.getByRole('button', { name: 'Back' }).click();
await A.locator('.res-row').first().waitFor({ timeout: 5000 });
check('result in recent matches', (await A.locator('.res-row').count()) === 1);
check('court 1 free again', (await A.getByRole('button', { name: 'Start a match on Court 1' }).count()) >= 1);
await shot(A, '15-lobby-after');
await A.getByRole('button', { name: 'Table' }).click();
check('table has the 4 who played', (await A.locator('tbody tr').count()) === 4);
await shot(A, '16-table');

// A player added in the Players tab shows up in setup; "same teams as last time" refills the teams.
await A.getByRole('button', { name: 'Players' }).click();
await A.getByPlaceholder('Add a player').fill('Oat');
await A.getByRole('button', { name: 'Add', exact: true }).click();
await A.getByRole('button', { name: 'Courts' }).click();
await A.getByRole('button', { name: 'Start a match on Court 2' }).click();
await A.locator('.ro .n', { hasText: 'Oat' }).waitFor({ timeout: 5000 });
check('player from Players tab is in setup', true);
await A.screenshot({ path: `${SHOTS}/07b-setup-empty.png` });
await A.getByRole('button', { name: 'Same teams as last time' }).click();
check('same teams as last time', (await startBtn.textContent()) === 'Start doubles · Ton + Boss vs Bank + Ploy', await startBtn.textContent());
await A.getByRole('button', { name: 'Back' }).click();

// Remove a player: gone from the list (and from B), Undo brings them back, re-adding the name restores their results.
await A.getByRole('button', { name: 'Players' }).click();
await A.getByRole('button', { name: 'Remove Oat' }).click();
await A.locator('.undo-bar').waitFor({ timeout: 3000 });
await A.locator('.pl-row .n', { hasText: 'Oat' }).waitFor({ state: 'detached', timeout: 3000 });
check('removed player leaves the list', true);
await shot(A, '17-removed');
await A.getByRole('button', { name: 'Undo' }).click();
await A.locator('.pl-row .n', { hasText: 'Oat' }).waitFor({ timeout: 3000 });
check('undo brings the player back', true);
await A.getByRole('button', { name: 'Remove Ton' }).click();
await A.getByRole('button', { name: 'Table' }).click();
check('removed player leaves the table', (await A.locator('tbody tr').count()) === 3);
await B.goto(`${BASE}#/p/${code}/players`);
await B.locator('.pl-row').first().waitFor({ timeout: 5000 });
await B.waitForFunction(() => ![...document.querySelectorAll('.pl-row .n')].some((e) => e.textContent === 'Ton'), null, { timeout: 5000 });
check('B sees the removal', true);
await A.getByRole('button', { name: 'Players' }).click();
await A.getByPlaceholder('Add a player').fill('ton');
await A.getByRole('button', { name: 'Add', exact: true }).click();
await A.locator('.pl-row .n', { hasText: 'Ton' }).waitFor({ timeout: 3000 });
check('re-adding the name restores, no duplicate', (await A.locator('.pl-row').count()) === 7);
await A.getByRole('button', { name: 'Table' }).click();
check('restored player is back in the table', (await A.locator('tbody tr').count()) === 4);

// Reload keeps the session (anonymous auth + prefs persist).
await A.reload();
await A.locator('tbody tr').first().waitFor({ timeout: 8000 });
check('reload stays in the party', true);

// Dark theme check via settings.
await A.getByRole('button', { name: 'Settings' }).click();
await A.getByRole('button', { name: /Dark/ }).click();
await A.getByRole('button', { name: 'Done' }).click();
check('dark theme applied', (await A.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
await A.getByRole('button', { name: 'Courts' }).click();
await shot(A, '17-lobby-dark');

// End the party while a match is live on Court 2 (B is watching that scoreboard).
await A.getByRole('button', { name: 'Start a match on Court 2' }).click();
await A.getByRole('button', { name: 'Same teams as last time' }).click();
await startBtn.click();
await A.waitForURL(/\/m\//);
await A.locator('.tap[data-team="0"]').click();
await sleep(1200);
await A.getByRole('button', { name: 'Back' }).click();
await B.goto(`${BASE}#/p/${code}`);
await B.locator('.ct').first().click();
await B.waitForURL(/\/m\//);
await B.locator('.tap').first().waitFor();
await A.getByRole('button', { name: 'End party' }).click();
check('end party warns about the live match', (await A.locator('dialog.sheet[open] .warn').textContent()) === 'The match on Court 2 will stop without a result.');
await shot(A, '18-end-party');
await A.locator('dialog.sheet[open]').getByRole('button', { name: 'End party' }).click();
await A.locator('.ended h2').waitFor({ timeout: 5000 });
check('party ended banner', (await A.locator('.ended h2').textContent()).startsWith('Party ended'));
check('no courts or new matches when ended', (await A.getByRole('button', { name: /Start a match/ }).count()) === 0);
check('results kept', (await A.locator('.res-row').count()) === 1);
await shot(A, '19-ended');
await B.locator('.tap').first().click();
await B.getByText('แมตช์นี้ถูกยกเลิก').waitFor({ timeout: 8000 }).catch(() => {});
check('scoring phone sees its match was stopped', (await B.locator('.center.stack p').count()) === 1, await B.locator('.center.stack p').textContent().catch(() => 'none'));
await B.goto(`${BASE}#/p/${code}/setup/1`);
await B.locator('.ended').waitFor({ timeout: 5000 });
check('setup link goes to the ended lobby', B.url().endsWith(`#/p/${code}`) || /courts|\/p\/[A-Z0-9]{4}$/.test(B.url()), B.url());
await A.getByRole('button', { name: 'Players' }).click();
check('players read-only when ended', (await A.getByPlaceholder('Add a player').count()) === 0 && (await A.locator('.pl-row .rm').count()) === 0);
await A.goto(`${BASE}#/`);
await A.locator('.it').first().waitFor();
check('home marks the party ended', (await A.locator('.it .chip', { hasText: 'Ended' }).count()) === 1);
await A.locator('.it').first().click();
await A.getByRole('button', { name: 'Courts' }).click();
await A.getByRole('button', { name: 'Reopen' }).click();
await A.getByRole('button', { name: 'Start a match on Court 1' }).waitFor({ timeout: 5000 });
check('reopen brings the courts back', (await A.getByRole('button', { name: 'Start a match on Court 2' }).count()) === 1);

await browser.close();
await server?.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

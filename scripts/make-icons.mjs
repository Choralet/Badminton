// Writes every app icon from scripts/logo.mjs into public/. Run: node scripts/make-icons.mjs
// PNGs are rendered with the Chromium that Playwright drives (require honours NODE_PATH).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { logoSvg } from './logo.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../public/', import.meta.url);

writeFileSync(new URL('favicon.svg', out), logoSvg({ rounded: true }));

const pngs = [
  // iOS rounds the corners itself, so its icon is a full square.
  { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 1 },
  { file: 'icon-192.png', size: 192, rounded: true, scale: 1 },
  { file: 'icon-512.png', size: 512, rounded: true, scale: 1 },
  // Android crops maskable icons to a circle or squircle: keep the shuttle in the middle 80%.
  { file: 'icon-maskable-512.png', size: 512, rounded: false, scale: 0.8 },
  { file: 'favicon-32.png', size: 32, rounded: true, scale: 1 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const p of pngs) {
  await page.setViewportSize({ width: p.size, height: p.size });
  await page.setContent(`<body style="margin:0;background:transparent">${logoSvg(p).replace('<svg ', `<svg width="${p.size}" height="${p.size}" `)}</body>`);
  await page.screenshot({ path: new URL(p.file, out).pathname, omitBackground: true, clip: { x: 0, y: 0, width: p.size, height: p.size } });
  console.log('wrote', p.file);
}
await browser.close();

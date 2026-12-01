// Renders public/favicon.svg into the PNG icons the manifest and iOS need.
// Run with `node scripts/generate-icons.mjs`; the output is committed.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const out = (p) => new URL(`../public/${p}`, import.meta.url).pathname;

/** `pad` is the share of the canvas left around the mark (maskable icons need a safe zone). */
const targets = [
  { file: 'icons/icon-192.png', size: 192, pad: 0, bg: 'transparent' },
  { file: 'icons/icon-512.png', size: 512, pad: 0, bg: 'transparent' },
  { file: 'icons/maskable-512.png', size: 512, pad: 0.2, bg: '#ff7a59' },
  { file: 'apple-touch-icon.png', size: 180, pad: 0.08, bg: '#ff7a59' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const t of targets) {
  const inner = Math.round(t.size * (1 - t.pad * 2));
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;display:grid;place-items:center;width:${t.size}px;height:${t.size}px;background:${t.bg}">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div>
    </body></html>`,
  );
  await page.screenshot({ path: out(t.file), omitBackground: t.bg === 'transparent' });
  console.log('wrote', t.file);
}
await browser.close();

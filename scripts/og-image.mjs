/**
 * Render the social preview image (public/og.png, 1200 by 630) with the site's own
 * fonts and tokens. Run by hand with `npm run og` when the design changes; the PNG is
 * committed. Needs Playwright's Chromium, like the e2e suite.
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(resolve('node_modules/@fontsource', pkg, 'files', file)).toString('base64')}`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Barlow Condensed'; font-weight: 600; src: url(${font('barlow-condensed', 'barlow-condensed-latin-600-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'IBM Plex Sans'; font-weight: 400; src: url(${font('ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'JetBrains Mono'; font-weight: 500; src: url(${font('jetbrains-mono', 'jetbrains-mono-latin-500-normal.woff2')}) format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background-color: #05070a; color: #e6edf3; font-family: 'IBM Plex Sans';
  background-image: linear-gradient(rgba(34,211,238,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.08) 1px, transparent 1px); background-size: 48px 48px; }
.panel { position: absolute; inset: 48px; background: #0a0e14; border: 1px solid rgba(34,211,238,0.18); padding: 44px 56px; display: flex; flex-direction: column; }
.panel::before, .panel::after { content: ''; position: absolute; width: 22px; height: 22px; border: 2px solid #22d3ee; }
.panel::before { top: -1px; left: -1px; border-right: 0; border-bottom: 0; }
.panel::after { bottom: -1px; right: -1px; border-left: 0; border-top: 0; }
.label { font-family: 'JetBrains Mono'; font-size: 22px; letter-spacing: 0.16em; color: #22d3ee; }
h1 { font-family: 'Barlow Condensed'; font-weight: 600; font-size: 82px; line-height: 1; letter-spacing: 0.05em; text-transform: uppercase; margin-top: 22px; }
p { font-size: 25px; line-height: 1.4; color: #9aa7b4; margin-top: 22px; max-width: 940px; }
.row { margin-top: auto; display: flex; gap: 34px; font-family: 'JetBrains Mono'; font-size: 18px; letter-spacing: 0.12em; white-space: nowrap; }
.c { color: #22d3ee; } .a { color: #f5b625; } .r { color: #ff4d4f; } .dim { color: #9aa7b4; margin-left: auto; }
</style></head><body><div class="panel">
<div class="label">EPOCH // ATLAS</div>
<h1>Human technological advancement, in three movements</h1>
<p>Technological history from the first stone tools to the present, a multi-model AGI forecast, and projections to 2126.</p>
<div class="row"><span class="c">01 // THE RECORD</span><span class="a">02 // THE THRESHOLD</span><span class="r">03 // THE HORIZON</span><span class="dim">3.3 MYA TO 2126</span></div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/og.png', type: 'png' });
await browser.close();
console.log('wrote public/og.png');

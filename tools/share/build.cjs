// Makes the picture a link to each page unfolds into, 1200 × 630. A case study's (assets/img/share/<project>.jpg)
// is drawn by card.html with the site's own fonts and screenshots. The front page's (assets/img/og.jpg) is its
// opening on a winter evening, drawn by tools/day/view.html, over the words a small picture can carry. The site
// must be served; SITE_URL overrides the default. Usage: node build.cjs [out-dir]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const out = process.argv[2] || path.join(__dirname, '../../assets/img/share');
const front = process.argv[2] ? path.join(out, 'og.jpg') : path.join(__dirname, '../../assets/img/og.jpg');

// The name and the line under it are the ones each case study opens with. A screenshot is drawn 900 px wide and
// runs off the card; width draws it smaller where more of it should show.
const CARDS = [
  { project: 'caduceus', title: 'Caduceus', kind: 'An AI agent for insurance approvals that keeps patient data inside the clinic', shots: ['assets/img/caduceus/fax-check.webp'] },
  { project: 'ensemble', title: 'Ensemble', kind: 'A team of AI agents that writes software and isn’t allowed to grade its own work', shots: ['assets/img/ensemble/run.webp'] },
  { project: 'switchyard', title: 'Switchyard', kind: 'An LLM gateway that records what every call costs and tests which model the work needs', shots: ['assets/img/switchyard/models.webp'], width: 800 },
  { project: 'overtrained', title: '0VERTRAINED', kind: 'A training app for people who lift and race, designed and built alone', shots: ['assets/img/overtrained/today.webp', 'assets/img/overtrained/recovery.webp', 'assets/img/overtrained/session.webp'] },
  { project: 'lattice', title: 'Lattice', kind: 'Software that keeps a robot’s mission going when the route is blocked or the robot changes', shots: ['assets/img/lattice/tour-opening-poster.webp'], width: 770 },
];

// The range and the wall in the last of the sun, half an hour before it sets.
const EVENING = '2026-12-26T16:24:00-07:00';
const FRONT = { width: 1200, height: 630, scale: 40, parapet: 396, horizon: 300, word: 'RAMI', cap: 186 };
const FRONT_CSS = `
  @font-face { font-family: "Archivo"; src: url("${SITE}assets/fonts/archivo.woff2") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
  .words { position: absolute; left: 64px; top: 446px; color: #141a21; }
  .words p { margin: 0; font: 680 59px/1.06 "Archivo"; font-stretch: 106%; letter-spacing: -0.014em; }
  .words p + p { margin-top: 18px; font: 560 30px/1.2 "Archivo"; font-stretch: 102%; letter-spacing: 0; }
`;

/** The opening of the front page, with its name larger and fewer words. */
async function drawFront(page) {
  await page.goto(`${SITE}tools/day/view.html`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  await page.addStyleTag({ content: FRONT_CSS });
  await page.evaluate(async (options) => {
    document.body.insertAdjacentHTML('beforeend', '<div class="words"><p>I build AI that has to show its work.</p><p>Rami Martinez, full-stack AI engineer</p></div>');
    await document.fonts.load('680 59px "Archivo"');
    await window.view(options);
  }, { ...FRONT, at: EVENING });
  await page.screenshot({ path: front, type: 'jpeg', quality: 88 });
  console.log(front, `${Math.round(fs.statSync(front).size / 1024)} KB`);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // The hero is drawn in WebGL 2, in software where there is no graphics card.
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    for (const card of CARDS) {
      const query = new URLSearchParams({ title: card.title, kind: card.kind, shots: card.shots.join(',') });
      if (card.width) query.set('width', card.width);
      await page.goto(`${SITE}tools/share/card.html?${query}`, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => image.decode()));
      });
      const file = path.join(out, `${card.project}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
      console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
    await drawFront(page);
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error.message); process.exit(1); });

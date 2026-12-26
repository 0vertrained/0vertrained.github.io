// Makes the picture a link to each page unfolds into, 1200 × 630. A case study's (assets/img/share/<project>.jpg)
// is drawn by card.html with the site's own fonts and screenshots. The front page's (assets/img/og.jpg) is its
// hero on a November evening, with the words a small picture can carry. The site must be served; SITE_URL
// overrides the default. Usage: node build.cjs [out-dir]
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

// The front page's hero at twenty to five on a November evening, the light the picture has always had.
const EVENING = '2026-11-10T16:40:00-07:00';
const FRONT_CSS = `
  .hero__nav, .hero__name, .hero__open, .sunpath { display: none !important; }
  .hero__label { max-width: none; }
  .hero__headline { font-size: 53px; }
  .hero__line { margin-top: 14px; color: var(--hero-ink); font-size: 28px; font-weight: 600; }
`;

/** The hero, with its words swapped for a picture's and its name laid out again above them. */
async function drawFront(page) {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${SITE}?at=${EVENING}&still`, { waitUntil: 'load' });
  await page.addStyleTag({ content: FRONT_CSS });
  await page.evaluate(() => { document.querySelector('.hero__line').textContent = 'Rami Martinez, full-stack AI engineer'; });
  await page.waitForSelector('.hero--relief[data-land="ready"]', { timeout: 60000 });
  await page.setViewportSize({ width: 1200, height: 630 }); // a change this large lays the scene out again
  await page.waitForTimeout(4000);
  await page.screenshot({ path: front, type: 'jpeg', quality: 86 });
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

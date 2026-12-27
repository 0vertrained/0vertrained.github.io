// Makes the picture a link to each page unfolds into, 1200 × 630. A case study's (assets/img/share/<project>.jpg) is its
// own first screen, with the finding large and the words about it left out, a post's is its title, and the film's is a
// frame of it. The front page's (assets/img/og.jpg) is its opening on a winter evening, drawn by tools/day/view.html, over
// the words a small picture can carry. The site must be served; SITE_URL overrides the default.
// Usage: node build.cjs [out-dir] [project ...]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const out = process.argv[2] || path.join(__dirname, '../../assets/img/share');
const only = process.argv.slice(3);
const front = process.argv[2] ? path.join(out, 'og.jpg') : path.join(__dirname, '../../assets/img/og.jpg');

const pagesIn = (folder, at) => fs.readdirSync(path.join(__dirname, '../../site', folder)).map((file) => [path.basename(file, '.html'), at]);
const PAGES = [...pagesIn('pages', 'work'), ...pagesIn('writing', 'writing')].filter(([page]) => page !== 'film');
const CARD = `
  .top, .lead__words { display: none !important; }
  .lead { grid-template-columns: 500px minmax(0, 1fr) !important; gap: 0 56px !important; }
  .lead h1 { max-width: none; margin: 0; font-size: 66px !important; line-height: 1.02 !important; }
  .lead__show { grid-area: 1 / 2 / 3 / 3 !important; }
  .lead:has(.tubes) { grid-template-columns: 410px minmax(0, 1fr) !important; gap: 0 40px !important; }
  .study:has(.essay__head) { --parapet: 292px !important; --below: 48px !important; }
  .essay__head { display: block !important; }
  .essay__head h1 { max-width: 1060px !important; font-size: 78px !important; line-height: 1.03 !important; }
  .essay__stand, .essay__by, .essay { display: none !important; }
  .by { position: absolute; left: 48px; top: 560px; margin: 0; color: var(--ink); font: 620 30px/1.2 var(--sans); }
`;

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

/** The film: its own still, as a player would show it, with what a click does written on it. */
async function drawFilm(page) {
  await page.goto(`${SITE}404.html?still`); // any page with the site's type
  await page.evaluate(async (still) => {
    document.head.querySelectorAll('style, link[rel=stylesheet]').forEach((sheet) => sheet.remove());
    document.body.innerHTML = `<style>
      @font-face { font-family: "Archivo"; src: url("/assets/fonts/archivo.woff2") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
      html, body { margin: 0; background: #0a0e1a; }
      img { position: absolute; left: 0; top: -20px; width: 1200px; height: 675px; }
      p { position: absolute; left: 69px; top: 484px; display: flex; align-items: center; gap: 16px; margin: 0; padding: 0 28px 0 24px; height: 76px; border-radius: 5px; background: #eef1ec; color: #0a0e1a; font: 680 33px/1 "Archivo"; font-stretch: 103%; }
      i { border: 13px solid transparent; border-left: 22px solid; border-right: 0; }
    </style><img src="${still}" alt=""><p><i></i>39 seconds</p>`;
    await document.querySelector('img').decode();
    await document.fonts.load('680 33px "Archivo"');
  }, `${SITE}assets/img/film/film.webp`);
  const file = path.join(out, 'film.jpg');
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  // The hero is drawn in WebGL 2, in software where there is no graphics card.
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  try {
    // Without motion every part is at once where it has something to show.
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    for (const [project, at] of PAGES) {
      if (only.length && !only.includes(project)) continue;
      await page.goto(`${SITE}${at}/${project}/?live&still`);
      await page.addStyleTag({ content: CARD });
      await page.evaluate(() => {
        document.body.insertAdjacentHTML('beforeend', '<p class="by">Rami Martinez</p>');
        dispatchEvent(new Event('resize'));
      });
      await page.waitForSelector('html.drawn', { timeout: 60000 });
      await page.waitForTimeout(5000); // until the part is laid out, and the wall drawn in full
      const file = path.join(out, `${project}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
    if (!only.length || only.includes('film')) await drawFilm(page);
    if (!only.length || only.includes('front')) await drawFront(page);
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error.message); process.exit(1); });

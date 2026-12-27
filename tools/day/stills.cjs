// Makes the stills that stand in for the live light where it can't run: without JavaScript, without WebGL 2, or on a
// computer that would have to draw it in software. One for each scene of the front page and of site/site.json, at the
// scene's own hour, wide and narrow, to assets/img/day/. The site must be served; SITE_URL overrides the default.
// Usage: node stills.cjs [out-dir] [name ...]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const out = process.argv[2] || path.join(__dirname, '../../assets/img/day');
const only = process.argv.slice(3);

// The opening's still is of the evening, when the range is at its best. The others keep the hours in index.html.
const OPENING = '2026-12-26T16:24:00-07:00';
const SHAPES = [
  { suffix: '', width: 1440, dock: 288, open: 492, below: 48, scale: 40.4, cap: 82, openCap: 170, share: 0.75, openShare: 0.62, turn: 2.2, ratio: 1.5 },
  { suffix: '-narrow', width: 430, dock: 198, open: 360, below: 40, scale: 21.5, cap: 33, openCap: 80, share: 0.86, openShare: 0.86, turn: 10, ratio: 2.5 },
];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  try {
    const reader = await browser.newPage({ javaScriptEnabled: false });
    await reader.goto(SITE);
    const scenes = await reader.locator('[data-scene]').evaluateAll((all) => all.map((s, i) => ({ id: i ? s.querySelector('.wall').id : s.id, word: s.dataset.word, at: s.dataset.at, pan: Number(s.dataset.pan) })));
    // The front page has the case studies' scenes, but for the two that share an evening there.
    const { scenes: studies } = JSON.parse(fs.readFileSync(path.join(__dirname, '../../site/site.json'), 'utf8'));
    for (const { still, word, at, pan } of Object.values(studies)) if (!scenes.some((s) => s.id === still)) scenes.push({ id: still, word, at, pan });
    for (const shape of SHAPES) {
      const page = await browser.newPage({ viewport: { width: shape.width, height: 640 }, deviceScaleFactor: shape.ratio });
      page.on('pageerror', (e) => { throw e; });
      await page.goto(`${SITE}tools/day/view.html`);
      await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
      for (const [i, s] of scenes.entries()) {
        if (only.length && !only.includes(s.id)) continue;
        const parapet = i ? shape.dock : shape.open;
        const height = parapet + shape.below;
        await page.evaluate((options) => window.view(options), {
          at: s.at || OPENING,
          width: shape.width,
          height,
          scale: shape.scale,
          az: 60 + s.pan * shape.turn,
          parapet,
          horizon: i ? parapet + 3 : parapet - Math.min((shape.open - shape.dock) * 0.52, shape.scale * 3.1),
          word: s.word,
          cap: i ? shape.cap : shape.openCap,
          most: shape.width * (i ? shape.share : shape.openShare),
        });
        const png = await page.screenshot({ clip: { x: 0, y: 0, width: shape.width, height }, scale: 'device' });
        const file = path.join(out, `${s.id}${shape.suffix}.webp`);
        const webp = await page.evaluate(async (base64) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
          const canvas = new OffscreenCanvas(image.width, image.height);
          canvas.getContext('2d').drawImage(image, 0, 0);
          const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let text = '';
          for (const byte of bytes) text += String.fromCharCode(byte);
          return btoa(text);
        }, png.toString('base64'));
        fs.writeFileSync(file, Buffer.from(webp, 'base64'));
        console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });

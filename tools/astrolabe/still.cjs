// Photographs the two parts of Astrolabe's case study for where scripts don't run: the question, on the opened phone and on
// the folded one, and the sky in its brass ring a month from now. The site must be served; SITE_URL overrides the default.
// Usage: node still.cjs [out-dir]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const out = process.argv[2] || path.join(__dirname, '../../assets/img/astrolabe');
const BARE = 'html, body, .day, .page, .scene, .wall { background: none !important } .stage, .front, .still, .top { display: none !important }';

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  const keep = async (page, target, name, options = {}) => {
    const png = await target.screenshot({ scale: 'device', ...options });
    const webp = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext('2d').drawImage(image, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer());
      return [image.width, image.height, btoa(bytes.reduce((text, b) => text + String.fromCharCode(b), ''))];
    }, png.toString('base64'));
    const file = path.join(out, `${name}.webp`);
    fs.writeFileSync(file, Buffer.from(webp[2], 'base64'));
    console.log(`${path.relative(process.cwd(), file)}  ${webp[0]} × ${webp[1]}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
  };
  try {
    for (const [name, width, height] of [['opened', 1440, 1000], ['folded', 390, 1000]]) {
      // Without motion everything is at once where it goes.
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
      page.on('pageerror', (e) => { throw e; });
      await page.goto(`${SITE}work/astrolabe/?live&still`);
      await page.waitForSelector('.star--live', { timeout: 60000 });
      await page.addStyleTag({ content: '.duo__glass { border-radius: 0 !important } .blank:focus-visible { outline: 0 !important }' });
      await page.click('.sheet__go');
      await page.waitForTimeout(1200);
      await keep(page, page.locator('[data-star-glass]'), name);
      if (name === 'opened') {
        await page.addStyleTag({ content: `${BARE} .fade__plate::before { display: none !important }` });
        await page.locator('[data-fade]').scrollIntoViewIfNeeded();
        await page.waitForSelector('.fade--live');
        await page.waitForTimeout(2500);
        await keep(page, page.locator('.fade__plate'), 'ring', { omitBackground: true });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();

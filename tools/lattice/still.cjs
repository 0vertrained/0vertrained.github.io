// Photographs the hall of Lattice's case study for where it can't be drawn: the detour planned, and waiting for a yes.
// One picture for a wide window and one for a phone. The site must be served; SITE_URL overrides the default.
// Usage: node still.cjs [out-dir]
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const out = process.argv[2] || path.join(__dirname, '../../assets/img/lattice');

(async () => {
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  try {
    for (const [name, width, height, deviceScaleFactor] of [['hall', 1280, 1000, 2], ['hall-narrow', 430, 900, 2]]) {
      // Without motion the story is at once where the reader has to decide.
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' });
      page.on('pageerror', (e) => { throw e; });
      await page.goto(`${SITE}work/lattice/?live&still`);
      await page.waitForFunction(() => document.querySelector('[data-act]')?.getAttribute('aria-disabled') === 'false', null, { timeout: 60000 });
      await page.addStyleTag({ content: '.floor__window::after { display: none } .floor__plate { visibility: hidden }' });
      await page.waitForTimeout(1500);
      const png = await page.locator('[data-hall]').screenshot({ scale: 'device' });
      const webp = await page.evaluate(async (base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const canvas = new OffscreenCanvas(image.width, image.height);
        canvas.getContext('2d').drawImage(image, 0, 0);
        const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 })).arrayBuffer());
        return btoa(bytes.reduce((text, b) => text + String.fromCharCode(b), ''));
      }, png.toString('base64'));
      const file = path.join(out, `${name}.webp`);
      fs.writeFileSync(file, Buffer.from(webp, 'base64'));
      console.log(`${path.relative(process.cwd(), file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();

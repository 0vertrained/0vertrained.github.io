// Films one star being lit in Astrolabe's case study, as a silent loop for the front page: the page itself, with its clock
// moved on one frame at a time, and somebody's finger on the keys. The site must be served; SITE_URL overrides the default.
// Needs ffmpeg.
// Usage: node film.cjs [film.mp4] [poster.webp]
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const film = process.argv[2] || path.join(__dirname, '../../assets/video/astrolabe-star.mp4');
const poster = process.argv[3] || path.join(__dirname, '../../assets/img/astrolabe/star.webp');
const [WIDTH, HEIGHT, RATE] = [704, 440, 30];
const LARGER = 1280 / WIDTH;
const FADE = 0.6; // seconds in which the end goes over into the beginning

// What the finger does, and how long the picture stays before it, in seconds.
const TOUCHES = [[1.5, '.sheet--night .sheet__go'], [3.1, "[data-key='1']"], [0.34, "[data-key='9']"], [0.62, '.sheet--night .sheet__go'], [1.1, "[data-key='4']"], [0.62, '.sheet--night .sheet__go'], [4.4, null]];

(async () => {
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  const raw = `${film}.raw.mp4`;
  const encoder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(RATE), '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', raw], { stdio: ['pipe', 'inherit', 'inherit'] });
  const written = new Promise((done, failed) => encoder.on('close', (code) => (code ? failed(new Error(`ffmpeg: ${code}`)) : done())));
  let frames = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: LARGER });
    page.on('pageerror', (e) => { throw e; });
    await page.clock.install({ time: new Date('2026-12-26T17:36:00-07:00') });
    await page.goto(`${SITE}work/astrolabe/?still`);
    for (let i = 0; i < 80 && !(await page.locator('.star--live').count()); i++) {
      await page.clock.runFor(100);
      await page.waitForTimeout(100);
    }
    await page.addStyleTag({
      content: `.duo__glass { position: fixed !important; z-index: 99; inset: 0 auto auto 0; width: ${WIDTH}px; height: ${HEIGHT}px; aspect-ratio: auto; border-radius: 0 !important }
        body > :not(.day), .stage, .front { visibility: hidden } .duo { position: static !important } .blank:focus-visible, .sheet :focus-visible { outline: 0 !important }
        .touch { position: fixed; z-index: 100; width: 44px; height: 44px; margin: -22px; border-radius: 50%; background: rgb(255 255 255 / 0.34); box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.6); opacity: 0; pointer-events: none }`,
    });
    await page.evaluate(() => {
      const touch = document.createElement('i');
      touch.className = 'touch';
      document.querySelector('.duo__glass').append(touch);
    });
    const clip = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000); // from here on it only moves when it's told to
    await page.clock.runFor(3400); // until the sky has come up
    const shoot = async (touched = 0) => {
      await page.evaluate((o) => {
        const touch = document.querySelector('.touch');
        touch.style.opacity = o;
        touch.style.transform = `scale(${1.25 - 0.25 * o})`;
      }, touched);
      const picture = await page.screenshot({ type: 'jpeg', quality: 96, clip });
      frames += 1;
      if (!encoder.stdin.write(picture)) await new Promise((next) => encoder.stdin.once('drain', next));
      await page.clock.runFor(Math.round((frames * 1000) / RATE) - Math.round(((frames - 1) * 1000) / RATE));
      return picture;
    };
    for (const [wait, what] of TOUCHES) {
      const all = Math.round(wait * RATE);
      let box = null;
      for (let i = 0; i < all; i++) {
        const left = all - i;
        if (what && left === 6) {
          box = await page.locator(what).boundingBox();
          await page.evaluate(([x, y]) => Object.assign(document.querySelector('.touch').style, { left: `${x}px`, top: `${y}px` }), [box.x + box.width / 2, box.y + box.height / 2]);
        }
        await shoot(box ? Math.min(1, (7 - left) / 4) : 0);
      }
      if (!what) break;
      await page.evaluate((selector) => document.querySelector(selector).click(), what);
      for (const much of [0.8, 0.5, 0.25]) await shoot(much);
    }
    const last = await shoot();
    fs.writeFileSync(`${poster}.jpg`, last);
  } finally {
    encoder.stdin.end();
    await written;
    await browser.close();
  }
  // The end goes over into the beginning.
  const long = frames / RATE;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-filter_complex',
    `[0]split[a][b];[a]trim=${FADE}:${long},setpts=PTS-STARTPTS[body];[b]trim=0:${FADE},setpts=PTS-STARTPTS[head];[body][head]xfade=transition=fade:duration=${FADE}:offset=${(long - 2 * FADE).toFixed(3)},format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-tune', 'animation', '-movflags', '+faststart', film]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${poster}.jpg`, '-c:v', 'libwebp', '-quality', '86', poster]);
  for (const extra of [raw, `${poster}.jpg`]) fs.rmSync(extra);
  console.log(`${frames} frames, ${(long - FADE).toFixed(1)} s`);
  for (const file of [film, poster]) console.log(`${path.relative(process.cwd(), file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
})();

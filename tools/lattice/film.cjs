// Films the mission of Lattice's case study for the front page, as a silent loop: the page itself, with its clock moved on
// one frame at a time. It begins where the detour waits for a yes, and ends just before. The site must be served;
// SITE_URL overrides the default. Needs ffmpeg.
// Usage: node film.cjs [film.mp4] [poster.webp]
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8030/';
const film = process.argv[2] || path.join(__dirname, '../../assets/video/lattice-mission.mp4');
const poster = process.argv[3] || path.join(__dirname, '../../assets/img/lattice/mission.webp');
const [WIDTH, HEIGHT, RATE] = [1280, 800, 30];

/** How long to stay on what is there now before pressing the button, in seconds. */
const WAITS = { 'Approve the detour': 0.9, 'Approve the handoff': 0.7, 'Run it again': 1.3 };

(async () => {
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args });
  const encoder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(RATE), '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-tune', 'film', '-movflags', '+faststart', film], { stdio: ['pipe', 'inherit', 'inherit'] });
  const written = new Promise((done, failed) => encoder.on('close', (code) => (code ? failed(new Error(`ffmpeg: ${code}`)) : done())));
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => { throw e; });
    await page.addInitScript(() => {
      const waiting = new Map();
      let count = 0;
      window.requestAnimationFrame = (then) => (waiting.set((count += 1), then), count);
      window.cancelAnimationFrame = (id) => waiting.delete(id);
      window.step = (now) => {
        const all = [...waiting.values()];
        waiting.clear();
        for (const then of all) then(now);
      };
    });
    await page.goto(`${SITE}work/lattice/`);
    await page.addStyleTag({ content: `.floor__window { position: fixed !important; z-index: 99; inset: 0; width: ${WIDTH}px; height: ${HEIGHT}px; border: 0 !important } .floor__window::after, .floor__plate { display: none !important }` });
    await page.waitForSelector('.floor--live', { timeout: 60000 });
    await page.waitForTimeout(500);

    let now = 1000;
    const doing = () => page.evaluate(() => document.querySelector('[data-act]').textContent);
    /** Moves the clock on by a frame, `quick` times as fast, and gives the picture if anything has moved. */
    const frame = (quick = 1) => page.evaluate(async ([from, each, times]) => {
      for (let i = 1; i <= times; i++) {
        window.step(from + each * i);
        const picture = i === times ? document.querySelector('[data-hall]').toDataURL('image/jpeg', 0.96) : null;
        await new Promise((next) => setTimeout(next));
        if (picture) return picture;
      }
    }, [now, 1000 / RATE, quick]).then((picture) => ((now += (1000 / RATE) * quick), Buffer.from(picture.split(',')[1], 'base64')));

    // Up to the first decision, without a camera.
    for (let i = 0; i < 900 && (await doing()) !== 'Approve the detour'; i++) await frame(1);
    let last = null;
    let frames = 0;
    const shoot = async (quick) => {
      const picture = await frame(quick);
      if (picture.length > 20000) last = picture; // a picture in which nothing moved comes out empty
      frames += 1;
      if (!encoder.stdin.write(last)) await new Promise((next) => encoder.stdin.once('drain', next));
    };
    await page.evaluate(() => document.querySelector('[data-hall]').dispatchEvent(new Event('again')));
    for (let pressed = 0; pressed < 3; ) {
      const what = await doing();
      if (WAITS[what] === undefined) await shoot(1);
      else {
        for (let i = 0; i < WAITS[what] * RATE; i++) await shoot(1);
        if (!pressed) fs.writeFileSync(`${poster}.jpg`, last);
        await page.evaluate(() => document.querySelector('[data-act]').click());
        pressed += 1;
      }
    }
    // Round to the beginning. What only waits goes by quickly.
    while ((await doing()) !== 'Approve the detour') await shoot((await doing()).startsWith('Opens in') ? 3 : 1);
    console.log(`${frames} frames, ${(frames / RATE).toFixed(1)} s`);
  } finally {
    encoder.stdin.end();
    await written;
    await browser.close();
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${poster}.jpg`, '-c:v', 'libwebp', '-quality', '84', poster]);
  fs.rmSync(`${poster}.jpg`);
  for (const file of [film, poster]) console.log(`${path.relative(process.cwd(), file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
})();

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

const ffmpegPath = ffmpegInstaller.path;

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, 'output');
const PREVIEW_DIR = path.join(OUT_DIR, 'previews');
fs.mkdirSync(PREVIEW_DIR, { recursive: true });

const OUTPUT_MP4 = path.join(OUT_DIR, 'digital-marketing-promo-9x16.mp4');

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome or Edge executable.');
}

async function main() {
  const executablePath = findBrowser();
  console.log(`Using browser: ${executablePath}`);
  console.log(`Using ffmpeg:  ${ffmpegPath}`);

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--window-size=1080,1920',
      '--force-device-scale-factor=1',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });

  const fileUrl = `${pathToFileURL(path.join(ROOT, 'video.html')).href}?render=1`;
  await page.goto(fileUrl, { waitUntil: 'networkidle0' });

  const meta = await page.evaluate(() => window.VIDEO_META);
  const totalFrames = Math.round(meta.duration * meta.fps);
  console.log(`Rendering ${totalFrames} frames (${meta.width}x${meta.height} @ ${meta.fps}fps, ${meta.duration}s)...`);

  // Keyframe timestamps (seconds) to save as PNGs for visual inspection
  const previewTargets = new Map([
    [Math.round(3.4 * meta.fps), 'scene-1-hook.png'],
    [Math.round(8.2 * meta.fps), 'scene-2-promise.png'],
    [Math.round(14.8 * meta.fps), 'scene-3-services.png'],
    [Math.round(19.4 * meta.fps), 'scene-4-funnel.png'],
    [Math.round(24.6 * meta.fps), 'scene-5-results.png'],
    [Math.round(28.5 * meta.fps), 'scene-6-cta.png'],
  ]);

  // Spawn FFmpeg accepting high-quality MJPEG image stream on stdin -> crisp H.264 MP4 (social-media compatible)
  const ffmpeg = spawn(ffmpegPath, [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(meta.fps),
    '-i', 'pipe:0',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-an',
    OUTPUT_MP4,
  ], { stdio: ['pipe', 'inherit', 'pipe'] });

  let ffmpegErr = '';
  ffmpeg.stderr.on('data', chunk => {
    ffmpegErr += chunk.toString();
  });

  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}\n${ffmpegErr}`));
    });
    ffmpeg.on('error', reject);
  });

  const client = await page.createCDPSession();
  const t0 = Date.now();

  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / meta.fps;
    await page.evaluate(ts => window.renderAt(ts), t);

    const { data } = await client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 96,
      fromSurface: true,
    });
    const frameBuf = Buffer.from(data, 'base64');

    if (previewTargets.has(frame)) {
      const pName = previewTargets.get(frame);
      const { data: pngData } = await client.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
      });
      fs.writeFileSync(path.join(PREVIEW_DIR, pName), Buffer.from(pngData, 'base64'));
    }

    if (!ffmpeg.stdin.write(frameBuf)) {
      await new Promise(r => ffmpeg.stdin.once('drain', r));
    }

    if ((frame + 1) % 90 === 0 || frame === totalFrames - 1) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      const pct = (((frame + 1) / totalFrames) * 100).toFixed(0);
      console.log(`Progress: ${frame + 1}/${totalFrames} (${pct}%) — ${elapsed}s elapsed`);
    }
  }

  ffmpeg.stdin.end();
  await ffmpegDone;
  await browser.close();

  const sizeMB = (fs.statSync(OUTPUT_MP4).size / (1024 * 1024)).toFixed(2);
  console.log(`\nDone! Saved ${OUTPUT_MP4} (${sizeMB} MB)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

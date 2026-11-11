import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import http from 'node:http';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import config from '../astro.config.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const artifacts = path.join(root, '.cache/pixelator-browser');
const base = `${(config.base ?? '/').replace(/\/+$/, '')}/`;
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.xml': 'application/xml' };

async function serverForBuild() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const relative = url.pathname.startsWith(base) ? decodeURIComponent(url.pathname.slice(base.length)) : '__missing__';
    let filename = path.resolve(dist, relative);
    if (url.pathname.endsWith('/')) filename = path.join(filename, 'index.html');
    try {
      if (!filename.startsWith(dist + path.sep)) throw new Error('Outside build');
      const body = await readFile(filename);
      res.writeHead(200, { 'content-type': mime[path.extname(filename)] ?? 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

async function waitUntil(check, description) {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out: ${description}`);
}

async function ready(page) {
  await page.locator('[data-workspace]').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('[data-pixelator]').getAttribute('aria-busy') === 'false');
}

test('Pixelator browser flows', { timeout: 180000 }, async (t) => {
  await mkdir(artifacts, { recursive: true });
  const { server, origin } = await serverForBuild();
  t.after(() => server.close());
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  const url = origin + base + 'projects/pixelator/';
  await page.goto(url);
  const image = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 97; canvas.height = 65;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 97, 45);
    gradient.addColorStop(0, '#fd6b46'); gradient.addColorStop(0.5, '#303de0'); gradient.addColorStop(1, '#e9d46c');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 97, 45);
    return canvas.toDataURL().split(',')[1];
  }), 'base64');
  await writeFile(path.join(artifacts, 'sample.png'), image);
  const input = page.locator('#pixelator-file');

  await t.test('home link, empty editor, and responsive accessibility', async () => {
    await page.goto(origin + base);
    assert.equal(await page.getByRole('link', { name: /Pixelator/ }).getAttribute('href'), base + 'projects/pixelator/');
    await page.getByRole('link', { name: /Pixelator/ }).click();
    assert.equal(page.url(), url);
    if (base === '/') {
      for (const suffix of ['', 'blog/', 'projects/pixelator/']) {
        await page.goto(origin + '/gabrjel.github.io/' + suffix);
        await page.waitForURL(origin + '/' + suffix);
      }
    }
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--blue').trim()), '#244ad5');
    await page.locator('[data-drop-zone]').waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: /Choose file/ }).count(), 1);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 1100 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      assert.deepEqual(axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), []);
    }
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.screenshot({ path: path.join(artifacts, 'empty-desktop.png'), fullPage: true });
  });

  await t.test('image controls, original comparison, transparency, and PNG download', async () => {
    const edgeImage = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 97; canvas.height = 65;
      const context = canvas.getContext('2d');
      context.fillStyle = '#000'; context.fillRect(0, 0, 97, 65);
      context.fillStyle = '#f00'; context.fillRect(96, 0, 1, 65);
      context.fillStyle = '#00f'; context.fillRect(0, 64, 97, 1);
      return canvas.toDataURL().split(',')[1];
    }), 'base64');
    await input.setInputFiles({ name: 'edges.png', mimeType: 'image/png', buffer: edgeImage });
    await ready(page);
    const edges = await page.locator('canvas').evaluate((canvas) => {
      const context = canvas.getContext('2d');
      return {
        right: [...context.getImageData(96, 0, 1, 1).data],
        bottom: [...context.getImageData(0, 64, 1, 1).data],
      };
    });
    assert.ok(edges.right[0] > 200 && edges.right[3] === 255, 'right edge is retained without transparency');
    assert.ok(edges.bottom[2] > 200 && edges.bottom[3] === 255, 'bottom edge is retained without transparency');
    await input.setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: image });
    await ready(page);
    assert.match(await page.locator('[data-dimensions]').textContent(), /97 × 65/);
    const processed = await page.locator('canvas').evaluate((canvas) => canvas.toDataURL());
    await page.getByRole('button', { name: 'Show original', exact: true }).click();
    await page.waitForFunction((previous) => document.querySelector('canvas').toDataURL() !== previous, processed);
    assert.equal(await page.locator('[data-original]').getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Show pixelated', exact: true }).click();
    await page.locator('#pixel-size').fill('12');
    await page.locator('#palette-size').fill('1');
    await page.locator('#grain').fill('35');
    await page.locator('#dithering').fill('70');
    assert.equal(await page.locator('[data-colors-value]').textContent(), '4');
    await page.getByRole('button', { name: 'Reset controls' }).click();
    assert.equal(await page.locator('#pixel-size').inputValue(), '8');
    assert.equal(await page.locator('#palette-size').inputValue(), '4');
    assert.equal(await page.locator('#grain').inputValue(), '0');
    await page.locator('#pixel-size').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#pixel-size').inputValue(), '9');
    await page.locator('#pixel-size').fill('8');
    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-download]').click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'sample-pixelated.png');
    await download.saveAs(path.join(artifacts, download.suggestedFilename()));
    const values = await page.locator('canvas').evaluate((canvas) => {
      const ctx = canvas.getContext('2d');
      return {
        first: [...ctx.getImageData(0, 0, 1, 1).data],
        sameBlock: [...ctx.getImageData(7, 7, 1, 1).data],
        lastAlpha: ctx.getImageData(96, 64, 1, 1).data[3],
      };
    });
    assert.deepEqual(values.first, values.sameBlock);
    assert.equal(values.lastAlpha, 0);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1100 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (width === 1440 || width === 390) {
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        assert.deepEqual(axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), []);
        await page.screenshot({ path: path.join(artifacts, `image-${width}.png`), fullPage: true });
      }
    }
  });

  await t.test('invalid and corrupt replacements keep the working file; file dropping works', async () => {
    for (const [name, mimeType, buffer] of [['bad.txt', 'text/plain', Buffer.from('bad')], ['bad.png', 'image/png', Buffer.from('not an image')]]) {
      await input.setInputFiles({ name, mimeType, buffer });
      await page.locator('[data-error]').waitFor({ state: 'visible' });
      await ready(page);
      assert.equal(await page.locator('[data-file-name]').textContent(), 'sample.png');
    }
    await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer(); transfer.items.add(new File([bytes], 'dropped.png', { type: 'image/png' }));
      document.querySelector('[data-pixelator]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, image.toString('base64'));
    await waitUntil(async () => await page.locator('[data-file-name]').textContent() === 'dropped.png', 'dropped image');
    await ready(page);
  });

  // Synthesize a real video with moving color and an audible sine wave. No
  // third-party media fixture or camera/microphone permission is needed.
  await page.setViewportSize({ width: 1440, height: 1100 });
  const movie = Buffer.from(await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 120;
    const ctx = canvas.getContext('2d');
    const audio = new AudioContext(); await audio.resume();
    const oscillator = audio.createOscillator(), volume = audio.createGain(); volume.gain.value = 0.1;
    const destination = audio.createMediaStreamDestination();
    oscillator.connect(volume); volume.connect(destination); oscillator.start();
    const stream = canvas.captureStream(24); stream.addTrack(destination.stream.getAudioTracks()[0]);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' });
    const chunks = [];
    const result = new Promise((resolve) => {
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder.mimeType });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
        resolve(btoa(binary));
      };
    });
    let tick = 0;
    const timer = setInterval(() => {
      ctx.fillStyle = `hsl(${tick++ * 7}, 80%, 45%)`; ctx.fillRect(0, 0, 160, 120);
      ctx.fillStyle = '#ffde62'; ctx.fillRect(tick * 3 % 160, 20, 30, 70);
    }, 40);
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, 2800));
    recorder.stop(); clearInterval(timer); oscillator.stop();
    stream.getTracks().forEach((track) => track.stop()); await audio.close();
    return await result;
  }), 'base64');
  await writeFile(path.join(artifacts, 'sample.webm'), movie);

  await t.test('video playback, seeking, frame download, cancellation, and audio export', async () => {
    await input.setInputFiles({ name: 'sample.webm', mimeType: 'video/webm', buffer: movie });
    await ready(page);
    assert.equal(await page.locator('[data-error]').isVisible(), false, await page.locator('[data-error]').textContent());
    assert.match(await page.locator('[data-export-note]').textContent(), /WebM/);
    await page.locator('[data-play]').click();
    await page.waitForFunction(() => document.querySelector('video').currentTime > 0.15);
    await page.locator('[data-play]').click();
    assert.equal(await page.locator('[data-play]').textContent(), 'Play');
    await page.locator('#pixelator-seek').fill('1');
    await page.waitForFunction(() => Math.abs(document.querySelector('video').currentTime - 1) < 0.1 && !document.querySelector('video').seeking);
    const framePromise = page.waitForEvent('download');
    await page.locator('[data-frame]').click();
    assert.equal((await framePromise).suggestedFilename(), 'sample-pixelated-frame.png');

    await page.locator('[data-download]').click();
    await page.locator('[data-export-progress]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#export-progress').value > 0.05);
    assert.equal(await page.locator('#pixel-size').isDisabled(), true);
    await page.locator('[data-cancel]').click();
    await page.locator('[data-export-progress]').waitFor({ state: 'hidden' });
    assert.match(await page.locator('[data-status]').textContent(), /cancelled/);
    assert.equal(await page.locator('#pixel-size').isEnabled(), true);

    const exported = page.waitForEvent('download');
    await page.locator('[data-download]').click();
    const download = await exported;
    assert.equal(download.suggestedFilename(), 'sample-pixelated.webm');
    const filename = path.join(artifacts, download.suggestedFilename());
    await download.saveAs(filename);
    const bytes = await readFile(filename);
    assert.ok(bytes.length > 1000);
    const info = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const context = new AudioContext();
      const audio = await context.decodeAudioData(bytes.buffer.slice(0));
      const amplitude = Math.max(...audio.getChannelData(0).subarray(0, 48000).map(Math.abs));
      await context.close();
      const video = document.createElement('video'); video.muted = true;
      const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
      video.src = url;
      await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; });
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 100));
      const result = { width: video.videoWidth, height: video.videoHeight, played: video.currentTime > 0, amplitude, audioDuration: audio.duration };
      video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url);
      return result;
    }, bytes.toString('base64'));
    assert.equal(info.width, 160); assert.equal(info.height, 120);
    assert.equal(info.played, true); assert.ok(info.amplitude > 0.01);
    assert.ok(info.audioDuration > 2 && info.audioDuration < 4);
    await page.locator('[data-mute]').click();
    assert.equal(await page.locator('[data-mute]').getAttribute('aria-pressed'), 'true');
    const silentExport = page.waitForEvent('download');
    await page.locator('[data-download]').click();
    const silentFile = path.join(artifacts, 'muted.webm');
    await (await silentExport).saveAs(silentFile);
    const silentBytes = await readFile(silentFile);
    assert.equal(await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const audio = new AudioContext();
      try { await audio.decodeAudioData(bytes.buffer); return true; }
      catch { return false; }
      finally { await audio.close(); }
    }, silentBytes.toString('base64')), false, 'muted export has no audio track');

    await page.locator('[data-download]').click();
    await page.locator('[data-export-progress]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('#export-progress').value > 0.05);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('[data-export-progress]').waitFor({ state: 'hidden' });
    assert.match(await page.locator('[data-status]').textContent(), /tab was hidden/);
    await page.evaluate(() => { delete document.hidden; });
    await page.evaluate(() => {
      window.originalMediaRecorder = window.MediaRecorder;
      window.MediaRecorder = class extends window.MediaRecorder {
        start() { throw new Error('Simulated recording failure'); }
      };
    });
    await page.locator('[data-download]').click();
    await page.locator('[data-error]').waitFor({ state: 'visible' });
    await page.locator('[data-export-progress]').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#pixel-size').isEnabled(), true);
    assert.match(await page.locator('[data-status]').textContent(), /Export failed/);
    await page.evaluate(() => { window.MediaRecorder = window.originalMediaRecorder; });
    // Clear the simulated failure so screenshots show the normal editing state.
    await input.setInputFiles({ name: 'sample.webm', mimeType: 'video/webm', buffer: movie });
    await ready(page);
    await page.screenshot({ path: path.join(artifacts, 'video-desktop.png'), fullPage: true });
  });

  await t.test('long clips and unavailable recording have usable fallbacks', async () => {
    const longContext = await browser.newContext();
    await longContext.addInitScript(() => {
      Object.defineProperty(HTMLMediaElement.prototype, 'duration', { configurable: true, get: () => 61 });
    });
    const longPage = await longContext.newPage(); await longPage.goto(url);
    await longPage.locator('#pixelator-file').setInputFiles({ name: 'long.webm', mimeType: 'video/webm', buffer: movie });
    await longPage.locator('[data-error]').waitFor({ state: 'visible' });
    assert.match(await longPage.locator('[data-error]').textContent(), /60 seconds or shorter/);
    await longContext.close();

    const fallbackContext = await browser.newContext({ acceptDownloads: true });
    await fallbackContext.addInitScript(() => { window.MediaRecorder = undefined; });
    const fallback = await fallbackContext.newPage(); await fallback.goto(url);
    await fallback.locator('#pixelator-file').setInputFiles({ name: 'sample.webm', mimeType: 'video/webm', buffer: movie });
    await ready(fallback);
    assert.equal(await fallback.locator('[data-download]').isDisabled(), true);
    assert.equal(await fallback.locator('[data-frame]').isEnabled(), true);
    assert.match(await fallback.locator('[data-export-note]').textContent(), /unavailable/);
    const frame = fallback.waitForEvent('download'); await fallback.locator('[data-frame]').click();
    assert.equal((await frame).suggestedFilename(), 'sample-pixelated-frame.png');
    await fallbackContext.close();
  });
  assert.deepEqual(failures, []);
  await context.close();
  console.log(`Browser artifacts: ${artifacts}`);
});

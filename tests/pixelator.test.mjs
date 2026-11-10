import assert from 'node:assert/strict';
import test from 'node:test';
import { applyEffects, blockDimensions, buildPalette, createPaletteMapper, DEFAULT_SETTINGS, fitDimensions } from '../src/lib/pixelator/processing.ts';
import { validateDuration } from '../src/lib/pixelator/media.ts';

test('export sizing preserves orientation, limits, and small sources', () => {
  assert.deepEqual(fitDimensions(6000, 3000, 'image'), { width: 4096, height: 2048 });
  assert.deepEqual(fitDimensions(300, 200, 'image'), { width: 300, height: 200 });
  assert.deepEqual(fitDimensions(1920, 1080, 'video'), { width: 1280, height: 720 });
  assert.deepEqual(fitDimensions(1080, 1920, 'video'), { width: 720, height: 1280 });
  assert.deepEqual(fitDimensions(400, 400, 'video'), { width: 400, height: 400 });
  assert.deepEqual(fitDimensions(1, 1, 'video'), { width: 1, height: 1 });
  assert.deepEqual(blockDimensions(101, 65, 8), { columns: 13, rows: 9 });
  assert.deepEqual(blockDimensions(5, 3, 64), { columns: 1, rows: 1 });
});

test('adaptive palette is bounded and uses samples across the video', () => {
  const samples = [new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255]), new Uint8ClampedArray([0, 0, 255, 255])];
  assert.deepEqual(buildPalette(samples, 2).sort(), [[255, 0, 0], [0, 0, 255]].sort());
  const varied = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) varied.set([i, 255 - i, i % 32 * 8, 255], i * 4);
  for (const count of [2, 4, 32, 256]) {
    const palette = buildPalette([varied], count);
    assert.ok(palette.length <= count);
    assert.ok(palette.every((color) => color.every((c) => c >= 0 && c <= 255)));
    const result = applyEffects(varied.slice(), 16, { ...DEFAULT_SETTINGS, colors: count }, createPaletteMapper(palette));
    const colors = new Set();
    for (let i = 0; i < result.length; i += 4) colors.add(Array.from(result.slice(i, i + 3)).join(','));
    assert.ok(colors.size <= count);
  }
});

test('transparent samples do not pollute the palette and alpha survives effects', () => {
  const pixels = new Uint8ClampedArray([255, 0, 255, 0, 40, 90, 120, 100, 40, 90, 120, 255]);
  const palette = buildPalette([pixels], 32);
  assert.deepEqual(palette, [[40, 90, 120]]);
  const result = applyEffects(pixels.slice(), 3, { ...DEFAULT_SETTINGS, grain: 100, dithering: 100 }, createPaletteMapper(palette), 17);
  assert.deepEqual([result[3], result[7], result[11]], [0, 100, 255]);
  assert.deepEqual(Array.from(result.slice(0, 4)), [255, 0, 255, 0]);
  assert.deepEqual(buildPalette([new Uint8ClampedArray(16)], 2), [[0, 0, 0]]);
});

test('grain is reproducible at a frame and changes with time and strength', () => {
  const source = new Uint8ClampedArray(64 * 4);
  for (let i = 0; i < 64; i++) source.set([128, 128, 128, 255], i * 4);
  const palette = Array.from({ length: 32 }, (_, i) => [i * 8, i * 8, i * 8]);
  const settings = { ...DEFAULT_SETTINGS, grain: 100 };
  const process = (frame, grain = 100) => applyEffects(source.slice(), 8, { ...settings, grain }, createPaletteMapper(palette), frame);
  assert.deepEqual(process(20), process(20));
  assert.notDeepEqual(process(20), process(21));
  assert.notDeepEqual(process(20), process(20, 0));
});

test('ordered dithering makes a repeatable four-by-four pattern', () => {
  const source = new Uint8ClampedArray(64 * 4);
  for (let i = 0; i < 64; i++) source.set([128, 128, 128, 255], i * 4);
  const mapper = createPaletteMapper([[0, 0, 0], [255, 255, 255]]);
  const result = applyEffects(source.slice(), 8, { ...DEFAULT_SETTINGS, colors: 2, dithering: 100 }, mapper);
  assert.ok(result.some((value, i) => i % 4 === 0 && value === 0));
  assert.ok(result.some((value, i) => i % 4 === 0 && value === 255));
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    assert.equal(result[(y * 8 + x) * 4], result[((y + 4) * 8 + x + 4) * 4]);
  }
  assert.notDeepEqual(result, applyEffects(source.slice(), 8, { ...DEFAULT_SETTINGS, colors: 2 }, mapper));
});

test('video duration rejects long or unreadable clips', () => {
  validateDuration(60);
  validateDuration(0.5);
  for (const value of [0, NaN, Infinity, -1]) assert.throws(() => validateDuration(value), /duration could not be read/);
  assert.throws(() => validateDuration(61), /60 seconds or shorter/);
});

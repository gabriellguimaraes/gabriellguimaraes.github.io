export interface Settings {
  pixelSize: number;
  colors: number;
  grain: number;
  dithering: number;
}

export type Color = [number, number, number];
export const COLOR_COUNTS = [2, 4, 8, 16, 32, 64, 128, 256];
export const DEFAULT_SETTINGS: Settings = { pixelSize: 8, colors: 32, grain: 0, dithering: 0 };

export function fitDimensions(width: number, height: number, kind: 'image' | 'video') {
  const maxWidth = kind === 'image' ? 4096 : width >= height ? 1280 : 720;
  const maxHeight = kind === 'image' ? 4096 : width >= height ? 720 : 1280;
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  // Even video dimensions are accepted by more native encoders.
  const unit = kind === 'video' ? 2 : 1;
  return {
    width: Math.max(1, Math.floor(width * scale / unit) * unit),
    height: Math.max(1, Math.floor(height * scale / unit) * unit),
  };
}

export function blockDimensions(width: number, height: number, size: number) {
  return { columns: Math.ceil(width / size), rows: Math.ceil(height / size) };
}

interface WeightedColor { rgb: Color; count: number }

// Weighted median cut produces a palette drawn from the source, rather than a
// fixed RGB cube. Samples are small, independent of the export dimensions.
export function buildPalette(samples: Uint8ClampedArray[], limit: number): Color[] {
  const histogram = new Map<number, WeightedColor>();
  for (const sample of samples) {
    for (let i = 0; i < sample.length; i += 4) {
      if (sample[i + 3] === 0) continue;
      const key = (sample[i] << 16) | (sample[i + 1] << 8) | sample[i + 2];
      const existing = histogram.get(key);
      if (existing) existing.count++;
      else histogram.set(key, { rgb: [sample[i], sample[i + 1], sample[i + 2]], count: 1 });
    }
  }
  if (!histogram.size) return [[0, 0, 0]];
  const boxes = [Array.from(histogram.values())];
  while (boxes.length < limit) {
    let chosen = -1;
    let chosenChannel = 0;
    let score = -1;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].length < 2) continue;
      const min = [255, 255, 255], max = [0, 0, 0];
      let weight = 0;
      for (const color of boxes[i]) {
        weight += color.count;
        for (let c = 0; c < 3; c++) {
          min[c] = Math.min(min[c], color.rgb[c]);
          max[c] = Math.max(max[c], color.rgb[c]);
        }
      }
      const ranges = max.map((value, c) => value - min[c]);
      const channel = ranges.indexOf(Math.max(...ranges));
      const candidate = ranges[channel] * Math.sqrt(weight);
      if (candidate > score) { chosen = i; chosenChannel = channel; score = candidate; }
    }
    if (chosen === -1) break;
    const box = boxes[chosen].sort((a, b) => a.rgb[chosenChannel] - b.rgb[chosenChannel]);
    const half = box.reduce((sum, color) => sum + color.count, 0) / 2;
    let sum = 0, split = 1;
    for (; split < box.length; split++) {
      sum += box[split - 1].count;
      if (sum >= half) break;
    }
    split = Math.min(split, box.length - 1);
    boxes.splice(chosen, 1, box.slice(0, split), box.slice(split));
  }
  return boxes.map((box) => {
    const total = box.reduce((sum, color) => sum + color.count, 0);
    return [0, 1, 2].map((c) => Math.round(box.reduce((sum, color) => sum + color.rgb[c] * color.count, 0) / total)) as Color;
  });
}

export function createPaletteMapper(palette: Color[]) {
  const cache = new Int16Array(32768).fill(-1);
  return (r: number, g: number, b: number): Color => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let match = cache[key];
    if (match === -1) {
      const red = ((key >> 10) & 31) * 8 + 3.5;
      const green = ((key >> 5) & 31) * 8 + 3.5;
      const blue = (key & 31) * 8 + 3.5;
      let distance = Infinity;
      match = 0;
      palette.forEach((color, i) => {
        const candidate = (red - color[0]) ** 2 + (green - color[1]) ** 2 + (blue - color[2]) ** 2;
        if (candidate < distance) { distance = candidate; match = i; }
      });
      cache[key] = match;
    }
    return palette[match];
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

function noise(x: number, y: number, frame: number): number {
  let seed = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(frame + 1, 1274126177);
  seed = Math.imul(seed ^ (seed >>> 13), 1274126177);
  return ((seed ^ (seed >>> 16)) >>> 0) / 4294967295 - 0.5;
}

// Mutate only RGB; alpha survives both palette reduction and noise effects.
export function applyEffects(
  pixels: Uint8ClampedArray, columns: number, settings: Settings,
  mapColor: ReturnType<typeof createPaletteMapper>, frame = 0,
) {
  const ditherScale = settings.dithering / 100 * 255 / Math.cbrt(settings.colors);
  const grainScale = settings.grain / 100 * 128;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    const index = i / 4, x = index % columns, y = Math.floor(index / columns);
    const delta = (grainScale ? noise(x, y, frame) * grainScale : 0)
      + (ditherScale ? ((BAYER[(y % 4) * 4 + x % 4] + 0.5) / 16 - 0.5) * ditherScale : 0);
    const color = mapColor(clamp(pixels[i] + delta), clamp(pixels[i + 1] + delta), clamp(pixels[i + 2] + delta));
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2];
  }
  return pixels;
}

export class PixelRenderer {
  private grid = document.createElement('canvas');
  private context = this.grid.getContext('2d', { willReadFrequently: true })!;
  private palettes = new Map<number, { palette: Color[]; mapper: ReturnType<typeof createPaletteMapper> }>();
  private samples: Uint8ClampedArray[];

  constructor(samples: Uint8ClampedArray[]) { this.samples = samples; }

  getPalette(count: number) {
    if (!this.palettes.has(count)) {
      const palette = buildPalette(this.samples, count);
      this.palettes.set(count, { palette, mapper: createPaletteMapper(palette) });
    }
    return this.palettes.get(count)!;
  }

  render(source: CanvasImageSource, canvas: HTMLCanvasElement, settings: Settings, frame = 0, original = false) {
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (original) {
      context.imageSmoothingEnabled = true;
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      return;
    }
    const { columns, rows } = blockDimensions(canvas.width, canvas.height, settings.pixelSize);
    if (this.grid.width !== columns || this.grid.height !== rows) {
      this.grid.width = columns; this.grid.height = rows;
    }
    this.context.clearRect(0, 0, columns, rows);
    this.context.imageSmoothingEnabled = true;
    this.context.imageSmoothingQuality = 'high';
    const sourceWidth = source instanceof HTMLVideoElement ? source.videoWidth
      : source instanceof HTMLImageElement ? source.naturalWidth : (source as HTMLCanvasElement).width;
    const sourceHeight = source instanceof HTMLVideoElement ? source.videoHeight
      : source instanceof HTMLImageElement ? source.naturalHeight : (source as HTMLCanvasElement).height;
    const gridWidth = canvas.width / settings.pixelSize;
    const gridHeight = canvas.height / settings.pixelSize;
    this.context.drawImage(source, 0, 0, gridWidth, gridHeight);
    // Sample partial edge blocks separately so odd-sized files retain their
    // complete frame, with neither cropping nor artificial transparent edges.
    const partialWidth = canvas.width % settings.pixelSize;
    const partialHeight = canvas.height % settings.pixelSize;
    const edgeX = (columns - 1) * settings.pixelSize / canvas.width * sourceWidth;
    const edgeY = (rows - 1) * settings.pixelSize / canvas.height * sourceHeight;
    if (partialWidth) {
      this.context.clearRect(columns - 1, 0, 1, rows);
      this.context.drawImage(source, edgeX, 0, sourceWidth - edgeX, sourceHeight, columns - 1, 0, 1, gridHeight);
    }
    if (partialHeight) {
      this.context.clearRect(0, rows - 1, columns, 1);
      this.context.drawImage(source, 0, edgeY, sourceWidth, sourceHeight - edgeY, 0, rows - 1, gridWidth, 1);
    }
    if (partialWidth && partialHeight) {
      this.context.clearRect(columns - 1, rows - 1, 1, 1);
      this.context.drawImage(source, edgeX, edgeY, sourceWidth - edgeX, sourceHeight - edgeY, columns - 1, rows - 1, 1, 1);
    }
    const image = this.context.getImageData(0, 0, columns, rows);
    applyEffects(image.data, columns, settings, this.getPalette(settings.colors).mapper, frame);
    this.context.putImageData(image, 0, 0);
    context.imageSmoothingEnabled = false;
    // Clip the final row/column, rather than stretch blocks into rectangles.
    context.drawImage(this.grid, 0, 0, columns * settings.pixelSize, rows * settings.pixelSize);
  }
}

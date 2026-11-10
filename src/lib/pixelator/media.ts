import { fitDimensions } from './processing.ts';

export interface AudioGraph {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  volume: GainNode;
}

export interface MediaAsset {
  kind: 'image' | 'video';
  file: File;
  source: HTMLImageElement | HTMLVideoElement;
  url: string;
  width: number;
  height: number;
  inputWidth: number;
  inputHeight: number;
  samples: Uint8ClampedArray[];
  audio?: AudioGraph;
  dispose: () => void;
}

export function waitForEvent(target: EventTarget, event: string, timeout = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(event, success);
      target.removeEventListener('error', failure);
    };
    const success = () => { cleanup(); resolve(); };
    const failure = () => { cleanup(); reject(new Error('This file could not be decoded. Try another PNG, JPEG, WebP, MP4, or WebM file.')); };
    const timer = setTimeout(() => { cleanup(); reject(new Error('The file took too long to load. Try a smaller file or a different format.')); }, timeout);
    target.addEventListener(event, success, { once: true });
    target.addEventListener('error', failure, { once: true });
  });
}

export async function seekVideo(video: HTMLVideoElement, seconds: number) {
  if (Math.abs(video.currentTime - seconds) < 0.001 && video.readyState >= 2) return;
  const ready = waitForEvent(video, 'seeked');
  video.currentTime = seconds;
  await ready;
}

export function validateDuration(duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('The video duration could not be read. Try another MP4 or WebM file.');
  if (duration > 60.05) throw new Error('Choose a video that is 60 seconds or shorter.');
}

function sample(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 128 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height).data;
}

export async function loadMedia(file: File): Promise<MediaAsset> {
  const image = /^(image\/(png|jpeg|webp))$/.test(file.type) || (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name));
  const video = /^(video\/(mp4|webm))$/.test(file.type) || (!file.type && /\.(mp4|webm)$/i.test(file.name));
  if (!image && !video) throw new Error('Choose a PNG, JPEG, WebP image, or an MP4 or WebM video.');
  const url = URL.createObjectURL(file);
  const source = image ? new Image() : document.createElement('video');
  let asset: MediaAsset | undefined;
  const dispose = () => {
    if (source instanceof HTMLVideoElement) {
      source.pause(); source.removeAttribute('src'); source.load(); source.remove();
    } else source.removeAttribute('src');
    if (asset?.audio) {
      asset.audio.source.disconnect(); asset.audio.volume.disconnect();
      void asset.audio.context.close();
    }
    URL.revokeObjectURL(url);
  };
  try {
    let inputWidth: number, inputHeight: number;
    const samples: Uint8ClampedArray[] = [];
    if (source instanceof HTMLImageElement) {
      const ready = waitForEvent(source, 'load');
      source.src = url;
      await ready;
      inputWidth = source.naturalWidth; inputHeight = source.naturalHeight;
      samples.push(sample(source, inputWidth, inputHeight));
    } else {
      source.preload = 'auto'; source.playsInline = true; source.muted = true;
      const ready = waitForEvent(source, 'loadeddata');
      source.src = url;
      source.load();
      await ready;
      // Some camera/MediaRecorder WebM files omit a duration header. Seeking
      // past the end lets the browser discover it without uploading the file.
      if (source.duration === Infinity) {
        await seekVideo(source, 1e10);
      }
      validateDuration(source.duration);
      inputWidth = source.videoWidth; inputHeight = source.videoHeight;
      for (let i = 0; i < 5; i++) {
        await seekVideo(source, Math.max(0, source.duration - 0.05) * i / 4);
        samples.push(sample(source, inputWidth, inputHeight));
      }
      await seekVideo(source, 0);
      source.muted = false;
    }
    if (!inputWidth || !inputHeight) throw new Error('This file has no readable image or video frames.');
    const kind = image ? 'image' : 'video';
    asset = { kind, file, source, url, inputWidth, inputHeight, ...fitDimensions(inputWidth, inputHeight, kind), samples, dispose };
    return asset;
  } catch (error) { dispose(); throw error; }
}

export async function ensureAudio(asset: MediaAsset): Promise<AudioGraph> {
  if (!asset.audio) {
    const context = new AudioContext();
    const source = context.createMediaElementSource(asset.source as HTMLVideoElement);
    const volume = context.createGain();
    source.connect(volume); volume.connect(context.destination);
    asset.audio = { context, source, volume };
  }
  await asset.audio.context.resume();
  return asset.audio;
}

export function setMuted(asset: MediaAsset, muted: boolean) {
  if (asset.kind !== 'video') return;
  if (asset.audio) {
    (asset.source as HTMLVideoElement).muted = false;
    asset.audio.volume.gain.value = muted ? 0 : 1;
  } else (asset.source as HTMLVideoElement).muted = muted;
}

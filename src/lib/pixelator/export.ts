import { ensureAudio, seekVideo, setMuted } from './media';
import type { MediaAsset } from './media';
import type { PixelRenderer, Settings } from './processing';

export interface RecordingFormat { mime: string; extension: 'webm' | 'mp4'; label: string }

export function recordingFormat(): RecordingFormat | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function'
    || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  for (const mime of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']) {
    if (MediaRecorder.isTypeSupported(mime)) {
      const extension = mime.includes('mp4') ? 'mp4' : 'webm';
      return { mime, extension, label: extension === 'webm' ? 'WebM' : 'MP4' };
    }
  }
  return null;
}

export function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('The image could not be saved. Try a smaller file.'));
  }, 'image/png'));
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function outputName(file: File, extension: string, frame = false) {
  return `${file.name.replace(/\.[^.]+$/, '') || 'pixelator'}-pixelated${frame ? '-frame' : ''}.${extension}`;
}

export async function exportVideo(options: {
  asset: MediaAsset; renderer: PixelRenderer; canvas: HTMLCanvasElement;
  settings: Settings; muted: boolean; format: RecordingFormat;
  signal: AbortSignal; onProgress: (progress: number) => void;
}) {
  const { asset, renderer, canvas, settings, muted, format, signal, onProgress } = options;
  const video = asset.source as HTMLVideoElement;
  const previousTime = video.currentTime;
  let stream: MediaStream | undefined;
  let audioDestination: MediaStreamAudioDestinationNode | undefined;
  let callback = 0;
  let useVideoFrames = false;
  const stopFrames = () => {
    if (useVideoFrames) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
  };
  video.pause();
  try {
    signal.throwIfAborted();
    // Resume audio directly from the export gesture, before asynchronous seeks.
    if (!muted) {
      const audio = await ensureAudio(asset);
      audio.volume.gain.value = 0;
      audioDestination = audio.context.createMediaStreamDestination();
      audio.source.connect(audioDestination);
      video.muted = false;
    } else setMuted(asset, true);
    await seekVideo(video, 0);
    signal.throwIfAborted();
    const draw = () => renderer.render(video, canvas, settings, Math.floor(video.currentTime * 30));
    draw();
    stream = canvas.captureStream(30);
    if (audioDestination) for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
    const recorder = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 5000000, audioBitsPerSecond: 128000 });
    const blob = await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let stopped = false;
      let failure: unknown;
      const finish = (error?: unknown) => {
        if (stopped) return;
        stopped = true; failure = error;
        stopFrames(); video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
        else { cleanup(); reject(error ?? new Error('The browser could not start recording.')); }
      };
      const onAbort = () => finish(signal.reason ?? new Error('Export cancelled.'));
      const onEnded = () => { draw(); onProgress(1); finish(); };
      const onError = () => finish(new Error('Video export failed. Try another file or browser.'));
      const timer = setTimeout(() => finish(new Error('Export stopped responding. Keep this tab open and try again.')), (video.duration + 20) * 1000);
      const cleanup = () => {
        clearTimeout(timer); stopFrames();
        signal.removeEventListener('abort', onAbort);
        video.removeEventListener('ended', onEnded);
        video.removeEventListener('error', onError);
      };
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = onError;
      recorder.onstop = () => {
        cleanup();
        if (failure) reject(failure);
        else {
          const result = new Blob(chunks, { type: recorder.mimeType || format.mime });
          if (result.size) resolve(result);
          else reject(new Error('The browser returned an empty video. Try again or use another browser.'));
        }
      };
      const tick = () => {
        if (stopped) return;
        try {
          draw(); onProgress(Math.min(1, video.currentTime / video.duration));
          callback = useVideoFrames ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
        } catch { onError(); }
      };
      signal.addEventListener('abort', onAbort, { once: true });
      video.addEventListener('ended', onEnded, { once: true });
      video.addEventListener('error', onError, { once: true });
      try {
        signal.throwIfAborted();
        recorder.start(250);
        useVideoFrames = typeof video.requestVideoFrameCallback === 'function';
        tick();
        void video.play().catch(onError);
      } catch (error) { finish(error); }
    });
    return blob;
  } finally {
    stopFrames(); video.pause();
    if (audioDestination) {
      asset.audio?.source.disconnect(audioDestination);
      audioDestination.stream.getTracks().forEach((track) => track.stop());
      audioDestination.disconnect();
    }
    stream?.getTracks().forEach((track) => track.stop());
    setMuted(asset, muted);
    if (!asset.audio || asset.audio.context.state !== 'closed') {
      await seekVideo(video, previousTime).catch(() => {});
    }
  }
}

import { COLOR_COUNTS, DEFAULT_SETTINGS, PixelRenderer } from './processing';
import type { Settings } from './processing';
import { ensureAudio, loadMedia, setMuted } from './media';
import type { MediaAsset } from './media';
import { canvasPng, downloadBlob, exportVideo, outputName, recordingFormat } from './export';

export function initPixelator(root: HTMLElement) {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const fileInput = find<HTMLInputElement>('#pixelator-file');
  const dropZone = find('[data-drop-zone]');
  const workspace = find('[data-workspace]');
  const canvas = find<HTMLCanvasElement>('[data-preview]');
  const pixelInput = find<HTMLInputElement>('#pixel-size');
  const colorsInput = find<HTMLInputElement>('#palette-size');
  const grainInput = find<HTMLInputElement>('#grain');
  const ditherInput = find<HTMLInputElement>('#dithering');
  const seek = find<HTMLInputElement>('#pixelator-seek');
  const status = find('[data-status]');
  const error = find('[data-error]');
  const original = find<HTMLButtonElement>('[data-original]');
  const play = find<HTMLButtonElement>('[data-play]');
  const mute = find<HTMLButtonElement>('[data-mute]');
  const download = find<HTMLButtonElement>('[data-download]');
  const frameButton = find<HTMLButtonElement>('[data-frame]');
  const exportProgress = find('[data-export-progress]');
  const cancel = find<HTMLButtonElement>('[data-cancel]');
  const format = recordingFormat();
  let asset: MediaAsset | undefined;
  let renderer: PixelRenderer | undefined;
  let settings: Settings = { ...DEFAULT_SETTINGS };
  let showOriginal = false;
  let muted = false;
  let busy: 'loading' | 'exporting' | 'saving' | null = null;
  let exportController: AbortController | undefined;
  let previewCallback = 0;
  let previewUsesVideoFrames = false;
  let pendingRender = 0;
  let removeVideoListeners = () => {};
  let active = true;

  const message = (value: string) => { status.textContent = value; };
  const clearError = () => { error.hidden = true; error.textContent = ''; };
  const report = (reason: unknown) => {
    error.textContent = reason instanceof Error ? reason.message : 'Something went wrong. Try another file.';
    error.hidden = false;
  };
  const video = () => asset?.kind === 'video' ? asset.source as HTMLVideoElement : undefined;
  const timestamp = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

  function updateDisabled() {
    root.setAttribute('aria-busy', String(busy !== null));
    root.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((element) => {
      if (element !== cancel) element.disabled = busy !== null;
    });
    if (asset?.kind === 'video' && !format) download.disabled = true;
  }

  function stopPreview() {
    const source = video();
    if (source && previewUsesVideoFrames) source.cancelVideoFrameCallback(previewCallback);
    else cancelAnimationFrame(previewCallback);
    previewCallback = 0;
    cancelAnimationFrame(pendingRender); pendingRender = 0;
  }

  function render(forceEffects = false) {
    if (!asset || !renderer) return;
    const source = asset.source;
    if (source instanceof HTMLVideoElement && source.readyState < 2) return;
    const frame = source instanceof HTMLVideoElement ? Math.floor(source.currentTime * 30) : 0;
    renderer.render(source, canvas, settings, frame, !forceEffects && showOriginal);
  }

  function queueRender() {
    if (pendingRender) return;
    pendingRender = requestAnimationFrame(() => {
      pendingRender = 0;
      try { render(); } catch (reason) { stopPreview(); video()?.pause(); report(reason); }
    });
  }

  function updateTime() {
    const source = video();
    if (!source) return;
    seek.max = String(source.duration);
    seek.value = String(source.currentTime);
    seek.setAttribute('aria-valuetext', `${timestamp(source.currentTime)} of ${timestamp(source.duration)}`);
    find('[data-time]').textContent = `${timestamp(source.currentTime)} / ${timestamp(source.duration)}`;
    play.textContent = source.paused || source.ended ? 'Play' : 'Pause';
  }

  function startPreview() {
    stopPreview();
    const source = video();
    if (!source || busy) return;
    previewUsesVideoFrames = typeof source.requestVideoFrameCallback === 'function';
    let lastTime = -1;
    const tick = () => {
      if (!active || source.paused || busy || video() !== source) return;
      try {
        if (source.currentTime !== lastTime) { render(); lastTime = source.currentTime; }
        updateTime();
        previewCallback = previewUsesVideoFrames ? source.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
      } catch (reason) { source.pause(); report(reason); }
    };
    tick();
  }

  function updateSettings() {
    settings = {
      pixelSize: Number(pixelInput.value), colors: COLOR_COUNTS[Number(colorsInput.value)],
      grain: Number(grainInput.value), dithering: Number(ditherInput.value),
    };
    find('[data-pixel-value]').textContent = `${settings.pixelSize} px`;
    find('[data-colors-value]').textContent = String(settings.colors);
    find('[data-grain-value]').textContent = `${settings.grain}%`;
    find('[data-dithering-value]').textContent = `${settings.dithering}%`;
    colorsInput.setAttribute('aria-valuetext', `${settings.colors} colors`);
    pixelInput.setAttribute('aria-valuetext', `${settings.pixelSize} pixels`);
    grainInput.setAttribute('aria-valuetext', `${settings.grain} percent`);
    ditherInput.setAttribute('aria-valuetext', `${settings.dithering} percent`);
    if (renderer) {
      const palette = renderer.getPalette(settings.colors).palette;
      find('[data-palette]').replaceChildren(...palette.map((color) => {
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = `rgb(${color.join(',')})`;
        return swatch;
      }));
    }
    queueRender();
  }

  function syncOriginal() {
    original.setAttribute('aria-pressed', String(showOriginal));
    original.textContent = showOriginal ? 'Show pixelated' : 'Show original';
    find('[data-preview-label]').textContent = showOriginal ? 'ORIGINAL' : 'PIXELATED';
  }

  async function openFile(file: File) {
    if (busy) return;
    busy = 'loading'; clearError(); updateDisabled();
    const previous = video();
    previous?.pause(); stopPreview();
    message('Loading your file and picking a palette…');
    let next: MediaAsset | undefined;
    try {
      next = await loadMedia(file);
      if (!active) { next.dispose(); return; }
      const nextRenderer = new PixelRenderer(next.samples);
      nextRenderer.getPalette(DEFAULT_SETTINGS.colors);
      removeVideoListeners(); asset?.dispose();
      asset = next; renderer = nextRenderer;
      canvas.width = next.width; canvas.height = next.height;
      canvas.setAttribute('aria-label', `Preview of ${file.name}`);
      pixelInput.value = '8'; colorsInput.value = '4'; grainInput.value = '0'; ditherInput.value = '0';
      showOriginal = false; muted = false; syncOriginal();
      mute.textContent = 'Mute'; mute.setAttribute('aria-pressed', 'false');
      find('[data-file-name]').textContent = file.name;
      const resized = next.width !== next.inputWidth || next.height !== next.inputHeight;
      find('[data-dimensions]').textContent = `${next.width} × ${next.height} output${resized ? ' · resized to fit' : ''}`;
      dropZone.hidden = true; workspace.hidden = false;
      const isVideo = next.kind === 'video';
      find('[data-video-controls]').hidden = !isVideo;
      frameButton.hidden = !isVideo;
      download.textContent = isVideo ? `Download ${format?.label ?? 'video'} ↓` : 'Download PNG ↓';
      find('[data-export-note]').textContent = isVideo
        ? format ? `${format.label} video with your effects. Audio is kept unless muted. Export runs approximately in real time; keep this tab open.`
          : 'Video export is unavailable in this browser. You can still preview and download a PNG frame.'
        : 'Save your pixelated image as a PNG.';
      if (isVideo) {
        const source = next.source as HTMLVideoElement;
        find('[data-media-host]').replaceChildren(source);
        const onPlay = () => { updateTime(); startPreview(); };
        const onPause = () => { stopPreview(); updateTime(); if (!busy) queueRender(); };
        const onSeek = () => { updateTime(); if (!busy) queueRender(); };
        source.addEventListener('play', onPlay);
        source.addEventListener('pause', onPause);
        source.addEventListener('seeked', onSeek);
        source.addEventListener('ended', onPause);
        source.addEventListener('timeupdate', updateTime);
        removeVideoListeners = () => {
          source.removeEventListener('play', onPlay); source.removeEventListener('pause', onPause);
          source.removeEventListener('seeked', onSeek); source.removeEventListener('ended', onPause);
          source.removeEventListener('timeupdate', updateTime);
        };
        updateTime();
      } else removeVideoListeners = () => {};
      updateSettings(); render();
      message(`${isVideo ? 'Video' : 'Image'} ready. Adjust the sliders to find your look.`);
    } catch (reason) {
      if (next && next !== asset) next.dispose();
      report(reason); message(asset ? 'Your previous file is still ready to edit.' : 'Choose an image or a short video to begin.');
    } finally { busy = null; fileInput.value = ''; updateDisabled(); }
  }

  root.querySelectorAll<HTMLButtonElement>('[data-choose], [data-replace]').forEach((button) => {
    button.addEventListener('click', () => fileInput.click());
  });
  fileInput.addEventListener('change', () => { const file = fileInput.files?.[0]; if (file) void openFile(file); });

  let dragDepth = 0;
  root.addEventListener('dragenter', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault(); dragDepth++;
    if (!busy) { root.classList.add('is-dragging'); dropZone.classList.add('is-dragging'); }
  });
  root.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) { root.classList.remove('is-dragging'); dropZone.classList.remove('is-dragging'); }
  });
  const preventFileNavigation = (event: DragEvent) => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
  };
  document.addEventListener('dragover', preventFileNavigation);
  document.addEventListener('drop', preventFileNavigation);
  root.addEventListener('drop', (event) => {
    event.preventDefault(); dragDepth = 0;
    root.classList.remove('is-dragging'); dropZone.classList.remove('is-dragging');
    if (busy) return;
    const files = event.dataTransfer?.files;
    if (files?.length !== 1) { report(new Error('Drop one file at a time.')); return; }
    void openFile(files[0]);
  });

  for (const input of [pixelInput, colorsInput, grainInput, ditherInput]) input.addEventListener('input', updateSettings);
  original.addEventListener('click', () => { showOriginal = !showOriginal; syncOriginal(); queueRender(); });
  find('[data-reset]').addEventListener('click', () => {
    pixelInput.value = '8'; colorsInput.value = '4'; grainInput.value = '0'; ditherInput.value = '0';
    updateSettings(); message('Controls reset. Your file is unchanged.');
  });
  play.addEventListener('click', async () => {
    const source = video();
    if (!source || !asset) return;
    clearError();
    if (!source.paused) source.pause();
    else {
      try {
        if (asset.audio) await ensureAudio(asset);
        setMuted(asset, muted);
        if (source.ended) source.currentTime = 0;
        await source.play();
      } catch { report(new Error('The video could not play. Try another file or browser.')); }
    }
    updateTime();
  });
  seek.addEventListener('input', () => {
    const source = video();
    if (source) { source.currentTime = Number(seek.value); updateTime(); }
  });
  mute.addEventListener('click', () => {
    muted = !muted;
    if (asset) setMuted(asset, muted);
    mute.textContent = muted ? 'Unmute' : 'Mute'; mute.setAttribute('aria-pressed', String(muted));
  });

  async function saveFrame() {
    if (!asset || !renderer || busy) return;
    busy = 'saving'; updateDisabled(); clearError();
    video()?.pause(); stopPreview();
    try {
      render(true);
      const blob = await canvasPng(canvas);
      downloadBlob(blob, outputName(asset.file, 'png', asset.kind === 'video'));
      message('Your PNG is ready.');
    } catch (reason) { report(reason); }
    finally { busy = null; updateDisabled(); render(); }
  }
  frameButton.addEventListener('click', () => void saveFrame());
  download.addEventListener('click', async () => {
    if (!asset || !renderer || busy) return;
    if (asset.kind === 'image') { await saveFrame(); return; }
    if (!format) return;
    const exportAsset = asset;
    busy = 'exporting'; clearError(); stopPreview(); updateDisabled();
    exportProgress.hidden = false;
    const progress = find<HTMLProgressElement>('#export-progress');
    progress.value = 0; find('[data-export-percent]').textContent = '0%';
    message('Exporting your video. Keep this tab open.');
    exportController = new AbortController();
    cancel.focus();
    try {
      const blob = await exportVideo({
        asset: exportAsset, renderer, canvas, settings: { ...settings }, muted, format,
        signal: exportController.signal,
        onProgress: (value) => { progress.value = value; find('[data-export-percent]').textContent = `${Math.round(value * 100)}%`; },
      });
      downloadBlob(blob, outputName(exportAsset.file, format.extension));
      message(`Your ${format.label} video is ready.`);
    } catch (reason) {
      if (exportController.signal.aborted) message(String(exportController.signal.reason?.message ?? 'Export cancelled.'));
      else { report(reason); message('Export failed. Your file and settings are still here.'); }
    } finally {
      exportController = undefined; busy = null; exportProgress.hidden = true;
      if (active && asset) { updateDisabled(); render(); updateTime(); download.focus(); }
    }
  });
  cancel.addEventListener('click', () => exportController?.abort(new Error('Export cancelled. Your file and settings are still here.')));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      exportController?.abort(new Error('Export cancelled because the tab was hidden. Keep Pixelator visible and try again.'));
      video()?.pause();
    }
  });
  window.addEventListener('pagehide', () => {
    active = false;
    exportController?.abort(new Error('Export cancelled.'));
    stopPreview(); removeVideoListeners(); asset?.dispose();
    asset = undefined; renderer = undefined;
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      active = true; busy = null; dropZone.hidden = false; workspace.hidden = true;
      exportProgress.hidden = true; updateDisabled(); clearError(); message('Choose a file to start again.');
    }
  });
  updateSettings();
}

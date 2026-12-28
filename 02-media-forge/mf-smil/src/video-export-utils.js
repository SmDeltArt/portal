import { checkExport, onExportCancel } from './export-activity.js';
import { studioConfig } from './state.js';
let durationFixerPromise;
let ffmpegPromise;
let ffmpegInstance;

// Dropping files alone cannot shrink a WebAssembly heap. Start each heavy
// export with a fresh worker; browser HTTP caching still reuses core assets.
export function releaseFFmpeg(instance = ffmpegInstance) {
  if (!instance) return;
  instance._removeExportCancel?.();
  try { instance.terminate(); } catch {}
  if (instance === ffmpegInstance) { ffmpegInstance = null; ffmpegPromise = null; }
}

export async function execFFmpeg(instance, args, timeout = 300000) {
  let timer;
  try {
    return await Promise.race([instance.exec(args), new Promise((_, reject) => {
      timer = setTimeout(() => {
        releaseFFmpeg(instance);
        reject(new Error('Encoder timed out. Memory was released; you can export again.'));
      }, timeout);
    })]);
  } finally { clearTimeout(timer); }
}
let ffmpegProgress = () => {};

export async function fixWebmDuration(blob, durationMs) {
  try {
    durationFixerPromise ||= import('https://esm.sh/fix-webm-duration@1.0.6').catch(error => {
      durationFixerPromise = null;
      throw error;
    });
    const module = await durationFixerPromise;
    const fix = module.default?.default || module.default || module.fixWebmDuration;
    if (typeof fix !== 'function') throw new Error('WebM duration fixer did not load');
    return await fix(blob, durationMs, { logger: false });
  } catch (error) {
    console.warn('WebM duration metadata repair failed:', error);
    return blob;
  }
}

export async function loadFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg@0.12.10');
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
      const ffmpeg = new FFmpeg();
      checkExport();
      ffmpegInstance = ffmpeg;
      ffmpeg._removeExportCancel = onExportCancel(() => releaseFFmpeg(ffmpeg));
      ffmpeg.on('progress', ({ progress }) => ffmpegProgress(progress));
      let timer;
      try { await Promise.race([ffmpeg.load({
        classWorkerURL: new URL('../ffmpeg/worker.js', import.meta.url).href,
        coreURL: baseURL + '/ffmpeg-core.js',
        wasmURL: baseURL + '/ffmpeg-core.wasm'
      }), new Promise((_, reject) => { timer = setTimeout(() => {
        releaseFFmpeg(ffmpeg); reject(new Error('Encoder loading timed out. Please retry.'));
      }, 120000); })]); } finally { clearTimeout(timer); }
      return ffmpeg;
    })().catch(error => {
      releaseFFmpeg();
      ffmpegPromise = null;
      throw error;
    });
  }
  return ffmpegPromise;
}

export async function convertWebmToFormat(blob, format, duration, onProgress = () => {}) {
  ffmpegProgress = progress => onProgress(Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0);
  const outputFile = 'recording.' + format;
  let ffmpeg;
  try {
    ffmpeg = await loadFFmpeg();
    await ffmpeg.writeFile('recording.webm', new Uint8Array(await blob.arrayBuffer()));
    let args;
    if (format === 'mp4') {
      args = [
        '-i', 'recording.webm', '-map', '0:v:0', '-map', '0:a:0?', '-t', String(duration),
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', String(studioConfig.mp4CRF), '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', studioConfig.audioBitrate, '-movflags', '+faststart', outputFile
      ];
    } else if (format === 'gif') {
      args = [
        '-i', 'recording.webm', '-t', String(duration), '-an',
        '-vf', 'split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer',
        '-loop', '0', outputFile
      ];
    } else if (format === 'webp') {
      args = [
        '-i', 'recording.webm', '-t', String(duration), '-an',
        '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', '80', '-compression_level', '6',
        '-loop', '0', outputFile
      ];
    } else {
      throw new Error('Unsupported video format: ' + format);
    }
    const code = await execFFmpeg(ffmpeg, args);
    if (code !== 0) throw new Error('FFmpeg could not encode this recording as ' + format.toUpperCase());
    const data = await ffmpeg.readFile(outputFile);
    onProgress(1);
    return new Blob([data], { type: format === 'mp4' ? 'video/mp4' : format === 'gif' ? 'image/gif' : 'image/webp' });
  } catch (error) {
    throw new Error(format.toUpperCase() + ' export failed: ' + (error?.message || error));
  } finally {
    releaseFFmpeg(ffmpeg);
    ffmpegProgress = () => {};
  }
}

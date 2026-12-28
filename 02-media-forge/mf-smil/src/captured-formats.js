import { loadFFmpeg, releaseFFmpeg, execFFmpeg } from './video-export-utils.js';
import { alphaWebMArgs, encodeWithDetails } from './alpha-webm.js';
import { createFramePackageSink } from './frame-package.js';
import { projectFPS, studioConfig } from './state.js';
import { audioTrack, audioFilter } from './export-audio.js';
import { checkExport, exportMemory, formatStatus, trackExportResource, offerExport, beginExport } from './export-activity.js';

const animated = ['mp4', 'webm', 'webp', 'gif'];
export const exportFormats = ['svg', 'png', 'jpg', ...animated, 'frames', 'project', 'json'];
export function stillTime(duration, playing, currentTime, fps = projectFPS()) {
  return Math.max(0, Math.min(duration, Number(currentTime) || 0));
}
function canvasBlob(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render ' + type)), type, 0.95));
}
export function downloadExport(blob, name) {
  const url = URL.createObjectURL(blob);
  const untrack = trackExportResource(() => URL.revokeObjectURL(url));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { URL.revokeObjectURL(url); untrack(); }, 60000);
}

async function encodeFrames(frames, format, { duration, selected, videoOverlays, update, fps }) {
  let ffmpeg;
  try {
    checkExport(); exportMemory({ stage: 'Encoding ' + format.toUpperCase() });
    update('Loading ' + format.toUpperCase() + ' encoder…', 80);
    ffmpeg = await loadFFmpeg();
    for (let i = 0; i < frames.length; i++) {
      checkExport();
      await ffmpeg.writeFile('alpha-' + String(i).padStart(6, '0') + '.png', new Uint8Array(await frames[i].arrayBuffer()));
    }
    const args = ['-framerate', String(fps), '-i', 'alpha-%06d.png'];
    const filters = [];
    if (['mp4', 'webm'].includes(format)) {
      for (const layer of selected) {
        const o = videoOverlays[layer.id];
        if (layer.type !== 'video' || !o?.file || o.el.muted || o.el.volume <= 0) continue;
        const candidate=audioTrack(layer,o,duration,'');
        if(candidate.end<=candidate.start)continue;
        const n = filters.length;
        const file = 'audio-' + n + '.media';
        await ffmpeg.writeFile(file, new Uint8Array(await o.file.arrayBuffer()));
        let hasAudio = false;
        const inspect = ({ message }) => { if (/Audio:/.test(message)) hasAudio = true; };
        ffmpeg.on('log', inspect);
        try { await execFFmpeg(ffmpeg, ['-i', file]); } finally { ffmpeg.off('log', inspect); }
        if (!hasAudio) continue;
        checkExport();
        args.push('-i', file);
        const track = audioTrack(layer, o, duration, file);
        filters.push('[' + (n + 1) + ':a:0]' + audioFilter(track, duration) + '[a' + n + ']');
      }
    }
    if (filters.length) {
      args.push('-filter_complex', filters.join(';') + ';' + filters.map((_, i) => '[a' + i + ']').join('') + 'amix=inputs=' + filters.length + ':normalize=0,apad,atrim=duration=' + duration + '[aout]', '-map', '0:v:0', '-map', '[aout]', '-c:a', format === 'mp4' ? 'aac' : 'libopus', '-b:a', studioConfig.audioBitrate);
    } else args.push('-an');
    args.push('-t', String(duration));
    if (format === 'mp4') args.push('-vf', 'format=rgba,premultiply=inplace=1,pad=ceil(iw/2)*2:ceil(ih/2)*2:color=black,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', String(studioConfig.mp4CRF), '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    else if (format === 'webm') args.push(...alphaWebMArgs());
    else if (format === 'webp') args.push('-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-lossless', '1', '-loop', '0');
    else if (format === 'gif') args.push('-vf', 'split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse', '-loop', '0');
    const output = 'output.' + format;
    args.push('-y', output);
    const progress = ({ progress }) => update('Encoding ' + format.toUpperCase() + '…', 80 + Math.min(19, Math.max(0, progress || 0) * 19));
    ffmpeg.on('progress', progress);
    update('Encoding ' + format.toUpperCase() + '…', 80);
    checkExport();
    await encodeWithDetails(ffmpeg, args);
    checkExport();
    // Drop worker-side input copies before allocating the result buffer.
    for (let i = 0; i < frames.length; i++) await ffmpeg.deleteFile('alpha-' + String(i).padStart(6, '0') + '.png');
    const bytes = await ffmpeg.readFile(output);
    if (!bytes.byteLength) throw new Error('Encoder returned an empty file');
    return new Blob([bytes], { type: { mp4: 'video/mp4', webm: 'video/webm', webp: 'image/webp', gif: 'image/gif' }[format] });
  } finally { releaseFFmpeg(ffmpeg); }
}

export async function exportCapturedFormats({ formats, batch, canvas, draw, duration, playing, oldTime, name, selected, videoOverlays, svgBlob, documents, getJSZip, update, fps = projectFPS(), directory = null, fallback }) {
  const frames = [], outputs = new Map(documents), errors = [];
  let still, sink, bytes = 0, fallbackNeeded = false;
  const needsFrames = formats.some(f => animated.includes(f) || f === 'frames');
  const needsStill = formats.some(f => f === 'png' || f === 'jpg');
  const total = Math.max(1, Math.ceil(duration * fps));
  const dropFrames = () => { frames.length = 0; still = null; exportMemory({ count: 0, bytes: 0 }); };
  const untrack = trackExportResource(dropFrames);
  formats.forEach(f => formatStatus(f, 'Pending'));
  const saveOutputs = async () => {
    if (!outputs.size) return;
    if (batch) {
      const JSZip = await getJSZip(), zip = new JSZip();
      outputs.forEach((blob, file) => zip.file(file, blob));
      if (errors.length) zip.file('export-errors.txt', errors.join('\n'));
      const blob=await zip.generateAsync({ type: 'blob', compression: 'STORE' },()=>checkExport());checkExport();downloadExport(blob,name+'.zip');
    } else outputs.forEach((blob, file) => downloadExport(blob, file));
    outputs.clear();
  };
  try {
    checkExport();
    if (formats.includes('svg')) { outputs.set(name + '.svg', svgBlob); formatStatus('svg', 'Completed'); }
    for (const f of formats.filter(f => ['project','json'].includes(f))) formatStatus(f, 'Completed');
    // Always capture the selected static playhead BEFORE the animated sequence.
    if (needsStill) {
      for (const f of formats.filter(f => ['png','jpg'].includes(f))) formatStatus(f, 'Capturing');
      exportMemory({ stage: 'Selected still frame' }); update('Rendering selected frame…', 0);
      await draw(stillTime(duration, playing, oldTime, fps)); checkExport(); exportMemory({frame:'Selected still'}); still = await canvasBlob(canvas);
      if (formats.includes('png')) { outputs.set(name + '.png', still); formatStatus('png', 'Completed'); }
      if (formats.includes('jpg')) {
        const opaque = document.createElement('canvas'); opaque.width = canvas.width; opaque.height = canvas.height;
        let image;
        try { image = await createImageBitmap(still); const ctx = opaque.getContext('2d', { alpha: false }); ctx.fillStyle = studioConfig.opaqueBackground; ctx.fillRect(0, 0, opaque.width, opaque.height); ctx.drawImage(image, 0, 0); outputs.set(name + '.jpg', await canvasBlob(opaque, 'image/jpeg')); formatStatus('jpg', 'Completed'); }
        finally { image?.close(); opaque.width = opaque.height = 0; }
      }
      still = null;
    }
    if (formats.includes('frames')) sink = await createFramePackageSink({ name, fps, duration, width: canvas.width, height: canvas.height, selected, videoOverlays, getJSZip, directory });
    if (needsFrames) {
      exportMemory({ raw: total * canvas.width * canvas.height * 4, stage: directory ? 'Capturing to folder' : 'Capturing' });
      for (const f of formats.filter(f => animated.includes(f) || f === 'frames')) formatStatus(f, 'Capturing');
      for (let i = 0; i < total; i++) {
        checkExport(); await draw(i / fps); checkExport(); exportMemory({frame:i});
        const blob = await canvasBlob(canvas); checkExport();
        if (sink) { try{await sink.frame(blob,i);}catch(error){checkExport();formatStatus('frames','Failed');errors.push('FRAMES: '+error.message);sink.dispose();sink=null;if(!formats.some(f=>animated.includes(f)))throw error;} }
        if (formats.some(f => animated.includes(f))) { frames.push(blob); bytes += blob.size; exportMemory({ count: frames.length, bytes }); }
        update('Capturing frame ' + (i + 1) + ' / ' + total, (i + 1) / total * 80);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    if (sink) {
      formatStatus('frames', 'Encoding');
      try { const blob=await sink.finish(); checkExport(); if(blob)outputs.set((batch?'frames/':'')+name+'.zip',blob);formatStatus('frames','Completed'); }
      catch(error){checkExport();formatStatus('frames','Failed');errors.push('FRAMES: '+error.message);}
      finally{sink.dispose();sink=null;}
    }
    // Each encoder owns a fresh worker and releases it before the next starts.
    for (const format of formats.filter(f => animated.includes(f))) {
      checkExport(); formatStatus(format, 'Encoding');
      try { const blob = await encodeFrames(frames, format, { duration, selected, videoOverlays, update, fps }); checkExport(); outputs.set(name + '.' + format, blob); formatStatus(format, 'Completed'); }
      catch (error) { checkExport(); formatStatus(format, 'Failed'); errors.push(format.toUpperCase() + ': ' + error.message); if (format === 'webm' && /memory|bounds|alloc|unreachable/i.test(error.message)) fallbackNeeded = true; }
    }
    dropFrames(); checkExport();
    if (fallbackNeeded && fallback) offerExport('Export frames for external FFmpeg', fallback);
    if (!outputs.size && !directory) throw new Error(errors.join(' · ') || 'No files completed');
    if (outputs.size) {
      // Check cancellation during potentially expensive ZIP generation, too.
      if (batch) {
        exportMemory({ stage: 'Packing completed outputs' });
        const JSZip = await getJSZip(), zip = new JSZip(); outputs.forEach((blob, file) => zip.file(file, blob));
        if (errors.length) zip.file('export-errors.txt', errors.join('\n'));
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, () => checkExport()); checkExport(); downloadExport(blob, name + '.zip'); outputs.clear();
      } else { checkExport(); await saveOutputs(); }
    }
    update(errors.length ? '⚠ Completed with failures · ' + errors.join(' · ') : '✓ Export completed', 100);
  } catch (error) {
    const cancelled = error.name === 'AbortError';
    if (outputs.size) {
      const release = trackExportResource(() => outputs.clear());
      offerExport('Save ' + outputs.size + ' completed output(s)', async () => { const finish=beginExport({keepResources:true});if(!finish)throw new Error('An export is already active');try{exportMemory({stage:'Packing completed outputs'});await saveOutputs();release();}finally{finish();} }, true);
    }
    update(cancelled ? 'Cancelled · completed outputs can be saved above' : '⚠ ' + error.message, 0);
    if (!cancelled) console.error('Export:', error);
  } finally { sink?.dispose(); dropFrames(); untrack(); }
}

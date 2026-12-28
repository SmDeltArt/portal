import { execFFmpeg } from './video-export-utils.js';
import { studioConfig } from './state.js';

// Retain the existing WASM VP8 alpha encoder; bound look-ahead memory.
// Desktop frame packages use VP9 alpha without the WASM heap constraint.
export function alphaWebMArgs() {
  return ['-c:v', 'libvpx', '-pix_fmt', 'yuva420p',
    '-deadline', 'good', '-cpu-used', '4', '-threads', '1',
    '-lag-in-frames', '0', '-auto-alt-ref', '0', '-crf', String(studioConfig.webmCRF), '-b:v', studioConfig.webmBitrate];
}

export async function encodeWithDetails(ffmpeg, args) {
  const recent = [];
  const log = ({ message }) => {
    recent.push(message);
    if (recent.length > 24) recent.shift();
  };
  ffmpeg.on('log', log);
  try {
    const code = await execFFmpeg(ffmpeg, args);
    if (code !== 0) throw new Error('Encoder exited with code ' + code);
  } catch (error) {
    console.error('Encoder diagnostics:', recent.join('\n'));
    const detail = recent.filter(line => /error|failed|invalid|not found|memory|unsupported|dimension/i.test(line)).slice(-3).join(' · ');
    const memory = /memory|out of bounds|unreachable|alloc/i.test(String(error) + detail);
    throw new Error(memory
      ? 'Encoder memory failure. Use PNG frames + external FFmpeg at the original resolution, FPS and duration.'
      : (detail || error?.message || String(error)));
  } finally {
    ffmpeg.off('log', log);
  }
}

// Check the actual alpha encoder before spending time capturing a project.
export async function checkAlphaWebM(ffmpeg) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(4, 4, 8, 8);
  try {
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Alpha encoder test frame failed')), 'image/png'));
    await ffmpeg.writeFile('alpha-check.png', new Uint8Array(await blob.arrayBuffer()));
    await encodeWithDetails(ffmpeg, ['-i', 'alpha-check.png', '-frames:v', '1', '-an', ...alphaWebMArgs(), '-y', 'alpha-check.webm']);
    const output = await ffmpeg.readFile('alpha-check.webm');
    if (!output.byteLength) throw new Error('The alpha encoder returned an empty WebM');
  } finally {
    for (const path of ['alpha-check.png', 'alpha-check.webm']) {
      try { await ffmpeg.deleteFile(path); } catch {}
    }
    canvas.width = canvas.height = 0;
  }
}

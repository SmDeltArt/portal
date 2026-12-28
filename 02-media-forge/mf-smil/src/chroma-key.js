const SAMPLE_SIZE = 40;

function classifyColor(r, g, b) {
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  const spread = max - min;
  if (g > 38 && g - Math.max(r, b) > 22) return 'green';
  if (min > 135 && spread < 100) return 'white';
  if (max < 105) return 'black';
  return null;
}

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function detectVideoBackground(video) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  try {
    context.drawImage(video, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const pixels = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
    const counts = { green: 0, white: 0, black: 0 };
    const edgeCounts = { green: 0, white: 0, black: 0 };
    let samples = 0;
    for (let y = 1; y < SAMPLE_SIZE - 1; y += 3) {
      for (let x = 1; x < SAMPLE_SIZE - 1; x += 3) {
        const index = (y * SAMPLE_SIZE + x) * 4;
        if (pixels[index + 3] < 16) continue;
        samples++;
        const kind = classifyColor(pixels[index], pixels[index + 1], pixels[index + 2]);
        if (!kind) continue;
        counts[kind]++;
        if (x < 7 || y < 7 || x >= SAMPLE_SIZE - 7 || y >= SAMPLE_SIZE - 7) edgeCounts[kind]++;
      }
    }
    const winner = Object.keys(counts).sort((a, b) =>
      (counts[b] + edgeCounts[b] * 2) - (counts[a] + edgeCounts[a] * 2)
    )[0];
    const required = Math.max(6, Math.floor(samples * 0.08));
    return counts[winner] >= required || edgeCounts[winner] >= 6 ? winner : null;
  } catch (error) {
    return null;
  }
}

function keyAmount(r, g, b, color, tolerance = 50) {
  const amount = Math.max(0, Math.min(100, Number(tolerance) || 0));
  const shift = (amount - 50) * 0.6;
  if (color === 'green') {
    const dominance = g - Math.max(r, b);
    return { amount: smoothstep(12 - shift * 0.4, 58 - shift, dominance) * smoothstep(20 - shift * 0.5, 82 - shift, g), green: Math.min(g, Math.max(r, b) + 18) };
  }
  if (color === 'white') {
    const brightness = (r + g + b) / 3;
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    return { amount: smoothstep(142 - shift, 230 - shift * 0.6, brightness) * (1 - smoothstep(55 + shift * 0.4, 112 + shift, spread)) };
  }
  if (color === 'black') return { amount: smoothstep(150 - shift, 226 - shift, 255 - Math.max(r, g, b)) };
  const match = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    ? [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)]
    : color && Number.isFinite(color.r) ? [color.r, color.g, color.b] : null;
  if (!match) return { amount: 0 };
  const distance = Math.hypot(r - match[0], g - match[1], b - match[2]);
  const radius = 2 + amount * 1.8;
  return { amount: 1 - smoothstep(radius * 0.2, radius, distance) };
}

export function drawChromaKeyedImage(image, color, tolerance = 50) {
  if (!image || !image.naturalWidth || !image.naturalHeight || !color) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  try {
    context.drawImage(image, 0, 0);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < frame.data.length; i += 4) {
      const result = keyAmount(frame.data[i], frame.data[i + 1], frame.data[i + 2], color, tolerance);
      if (result.green !== undefined && result.amount > 0.05) frame.data[i + 1] = result.green;
      frame.data[i + 3] = Math.round(frame.data[i + 3] * (1 - result.amount));
    }
    context.putImageData(frame, 0, 0);
    return canvas.toDataURL('image/png');
  } catch (error) {
    return null;
  }
}

export function drawChromaKeyedFrame(video, canvas, color, width, height, tolerance = 50) {
  if (!video || !canvas || video.readyState < 2 || !width || !height) return false;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  try {
    // Reused preview canvases must not retain pixels from a previous alpha frame.
    context.clearRect(0, 0, w, h);
    context.drawImage(video, 0, 0, w, h);
    const image = context.getImageData(0, 0, w, h);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const result = keyAmount(r, g, b, color, tolerance);
      if (result.green !== undefined && result.amount > 0.05) pixels[i + 1] = result.green;
      if (result.amount > 0) pixels[i + 3] = Math.round(pixels[i + 3] * (1 - result.amount));
    }
    context.putImageData(image, 0, 0);
    return true;
  } catch (error) {
    return false;
  }
}

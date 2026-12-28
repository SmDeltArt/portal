export function applyGreenKey(pixels, { tolerance = 0.18, softness = 0.12, spill = 0.6 } = {}) {
  const feather = Math.max(0.001, softness);
  for (let i = 0; i < pixels.length; i += 4) {
    const neutral = Math.max(pixels[i], pixels[i + 2]);
    const excess = Math.max(0, pixels[i + 1] - neutral);
    const keyed = Math.min(1, Math.max(0, (excess / 255 - tolerance) / feather));
    pixels[i + 3] = 255 * (1 - keyed);
    pixels[i + 1] -= excess * spill * keyed;
  }
}

export function attachChromaKey(video, canvas, options, onChange) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return () => {};
  let frame = 0;
  let stopped = false;
  const draw = () => {
    frame = 0;
    if (stopped || video.readyState < 2) return;
    try {
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height);
      applyGreenKey(pixels.data, options);
      context.putImageData(pixels, 0, 0);
      if (canvas.hidden) {
        canvas.hidden = false;
        video.classList.add("keyed");
        onChange(true);
      }
    } catch {
      stop();
      return;
    }
    if (!video.paused && !video.ended) frame = requestAnimationFrame(draw);
  };
  const events = ["loadeddata", "playing", "seeked"];
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  function stop() {
    stopped = true;
    cancelAnimationFrame(frame);
    for (const event of events) video.removeEventListener(event, schedule);
    canvas.hidden = true;
    video.classList.remove("keyed");
    onChange(false);
  }
  for (const event of events) video.addEventListener(event, schedule);
  return stop;
}

export async function createPresetRecordingStream(sourceStream, {
  width, height, frameRate = 30, fitMode = "contain",
} = {}) {
  if (!(width > 0 && height > 0)) return Object.freeze({ stream: sourceStream, cleanup() {} });
  const sourceTrack = sourceStream.getVideoTracks?.()[0];
  if (!sourceTrack) throw new Error("Capture stream has no video track");

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([sourceTrack]);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas compositor is unavailable");
  let animationFrame;
  let frameTimer;
  let lastFrameTime = -Infinity;
  const frameInterval = 1000 / frameRate;

  const draw = () => {
    const sourceWidth = video.videoWidth || sourceTrack.getSettings?.().width || width;
    const sourceHeight = video.videoHeight || sourceTrack.getSettings?.().height || height;
    const scale = fitMode === "cover"
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    const x = (width - drawWidth) / 2;
    const y = (height - drawHeight) / 2;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.drawImage(video, x, y, drawWidth, drawHeight);
    stream?.getVideoTracks()[0]?.requestFrame?.();
    lastFrameTime = performance.now();
  };
  const animate = () => {
    if (performance.now() - lastFrameTime >= frameInterval - 1) draw();
    animationFrame = requestAnimationFrame(animate);
  };
  let stream;
  const cleanup = () => {
    if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
    clearInterval(frameTimer);
    stream?.getVideoTracks().forEach((track) => track.stop());
    video.pause();
    video.srcObject = null;
    video.remove();
  };
  try {
    await video.play();
    draw();
    stream = canvas.captureStream(frameRate);
    sourceStream.getAudioTracks().forEach((track) => stream.addTrack(track));
    animationFrame = requestAnimationFrame(animate);
    // Animation frames can stop when the capture tab is in the background.
    frameTimer = setInterval(() => {
      if (performance.now() - lastFrameTime >= frameInterval * 2) draw();
    }, frameInterval);
  } catch (error) {
    cleanup();
    throw error;
  }
  return Object.freeze({ stream, cleanup, canvas, fitMode });
}

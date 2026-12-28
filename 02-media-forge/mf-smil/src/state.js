// Shared defaults; project-specific FPS is stored on the SVG for old-project compatibility.
export const studioConfig = Object.freeze({ fps: 30, maxExportDimension: 16384, mp4CRF: 20, webmCRF: 10, webmBitrate: '8M', externalVP9CRF: 30, audioBitrate: '160k', opaqueBackground: '#000000', ffmpegPath: String.raw`C:\ffmpeg\bin\ffmpeg.exe`, dragEdge: 40, dragSpeed: 700, captionMargin: 8, captionMaxLines: 3 });
export function projectFPS(svg = globalThis.document?.querySelector('#canvas-wrap svg')) {
  const fps = Number(svg?.getAttribute('data-mf-fps'));
  return Number.isFinite(fps) && fps > 0 ? fps : studioConfig.fps;
}
// Shared state container for the gradual WebSim -> standalone migration.
export const studioState = {
  projectDuration: 6,
  svgDoc: null,
  svgWidth: 1024,
  svgHeight: 1024,
  layers: [],
  selectedLayerId: null,
  selectedLayerIds: new Set(),
  libraryAssets: [],
  currentFormat: '1:1',
  aiReference: null,
};

export function resetStudioState() {
  studioState.svgDoc = null;
  studioState.svgWidth = 1024;
  studioState.svgHeight = 1024;
  studioState.layers = [];
  studioState.selectedLayerId = null;
  studioState.selectedLayerIds = new Set();
  studioState.currentFormat = '1:1';
  studioState.aiReference = null;
}


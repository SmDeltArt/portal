import { exportTransparent } from './transparent-export.js';

// Compatibility entry point. Never record against wall-clock rendering time:
// all formats use Timeline.seek(frame / FPS), exact source seeks, and one mixer.
export function exportWebM(options) {
  return exportTransparent(options, options.format || 'webm');
}

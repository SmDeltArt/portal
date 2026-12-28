function smartAIContent(response) {
  return response?.content ?? response?.choices?.[0]?.message?.content ?? '';
}

import { callSmartAIChat, callSmartAIImage, checkAIHealth } from './ai-bridge-client.js';
import { requestAPISettings } from './api-settings-bridge.js';
import { createLayoutStorage } from './layout-storage.js';
import { restoreCurrentProject, startCurrentProjectStore } from './current-project-store.js';
import {
  AI_STYLE_PRESETS as AI_PRESET_LIBRARY,
  setAIReferenceLayer as setAIReferenceLayerModule,
  clearAIReferenceLayer as clearAIReferenceLayerModule,
  extractLayerStyleReference as extractLayerStyleReferenceModule,
  buildAIReferencePromptBlock as buildAIReferencePromptBlockModule,
} from './ai-reference.js';
import { parseSmartSvg, serializeSmartSvg, editorCompositionEntries, preserveSvgSource, isolateOriginalSvgHost } from './smart-svg-import.js';
import { convertSmartCss } from './smart-css-animation.js';
import { sourceRoot as smartSourceRoot } from './smart-svg-normalize.js';
import { planSmartImport } from './smart-import-plan.js';
import { smartResourceMarkup, smartLayerLabel } from './smart-svg-resources.js';
import { syncCssClock, seekSvgClock } from './svg-css-clock.js';
import { resolveMediaDuration } from './media-duration.js';
import { timingDebug } from './timing-debug.js';
import { syncLayerResourceTiming } from './layer-resource-timing.js';
import {prepareSvgExport} from './svg-export-cleanup.js';
import {deriveSvgExportTiming} from './svg-export-timing.js';
import { smartSvgDuration,analyzeSvgTiming } from './smart-svg-duration.js';
import { applyCrop, applyVideoCrop } from './crop-controls.js';
import { speedRatio, mediaTimeFor, retimeAnimation, speedControl, sourceDurationFor, sourceBounds, adjustedDuration, rememberAnimationTiming, restoreSourceClocks } from './animation-speed.js';
import { createCaptionTools } from './caption-tools.js';
import { attachLayerDragScroll } from './layer-drag-scroll.js';
import { attachPlaybackToolbar } from './playback-toolbar.js';
import { cleanGeneratedPaint } from './paint-resource-cleanup.js';
import { createCropTool } from './crop-tool.js';
import { attachResolutionControl } from './resolution-control.js';
import { encloseResolutionArtwork, resolutionTransform } from './resolution-scale.js';
import { dom } from './dom.js';
import { studioState } from './state.js';
import { timingStart } from './timing-model.js';
import { FORMATS as STANDARD_FORMATS, getSemanticFormatKey as getSemanticFormatKeyModule } from './format-conversion.js';
import { createLibraryStore } from './library-store.js';
import { validateLibrarySvg, validateLibraryAsset, prepareLibraryAsset, libraryRecords, verifiedLibraryBackup } from './library-integrity.js';
import { openLibraryRepair } from './library-repair.js';
import { createMediaFactoryBridge } from './media-factory-bridge.js';
import { toggleAIPanel as toggleAIPanelModule, setAIMode as setAIModeModule } from './ai-panel.js';
import { prepareVisionReference, isVisionFile } from './ai-vision.js';
import { exportWebM as exportWebMWithFFmpeg } from './webm-export.js';
import { exportFramePackage } from './frame-package.js';
import { createExportControl, getExportPreferences, setExportPreferences } from './export-controls.js';
import { attachEssentialsExport } from './essentials-export.js';
import { renderSmartImportList, smartAdditionDocument } from './smart-import-queue.js';
import { readProjectFile } from './project-file.js';
import { packageProjectMedia, restoreImportedMedia } from './project-media.js';
import { captureSvgContext, restoreSvgContext, recoverPaintSettings } from './project-svg-context.js';
import { bindTextEditor, syncTextEditors } from './text-editors.js';
import { createTextTimeline, applyTextTimelines, syncTextTimelines, textTimelineRanges } from './text-timeline.js';
import { applyLayerTransitions } from './transitions.js';
import { applyPaintEffect, readPaintEffect } from './paint-effects.js';
import { paintScopes, scopedPaintTargets, scopePaintSettings, paintScopeKey, setScopeEffect } from './paint-scopes.js';
import { syncLayerPaintEffects } from './paint-effect-sync.js';
import { snapshotLayerSvg } from './layer-save-snapshot.js';
import { groupArtwork, groupBounds } from './group-artwork.js';
import { automaticGroupName } from './group-naming.js';
import { rotationSnapshot, rotationPivot, rotateAroundPivot, shortestAngleDelta } from './rotation-pivot.js';
import { namespaceImportedIds } from './import-resource-ids.js';
import { appendCaption, removeCaption } from './text-items.js';
import { buildAITimingPrompt, applyAITimingPlan, mergeAITextArtwork } from './ai-timing.js';
import { selectCaption, clearTextSelection, addPositionControls, refreshTextSelection, selectedTextIndex } from './text-position.js';
import { createTimingUI, syncTimingUI, normalizeTiming } from './layer-timing-ui.js';
import { detectLayerTiming } from './detect-layer-timing.js';
import { nextLayerName } from './layer-naming.js';
import { captureLayerArtwork, restoreLayerArtwork, observeArtwork } from './svg-history.js';
import { readPaintState, applyPaint } from './svg-paint.js';
import { mountVideoInLayer, layoutVideoInLayer, stripMediaPreviews, serializeArtwork } from './media-stacking.js';
import { svgTextElements, readSvgText, writeSvgText, textElementLabel } from './svg-text-content.js';
import { exportTransparent } from './transparent-export.js';
import { previewControlFrame, fitSelectionPatches } from './selection-frame.js';
import { detectVideoBackground, drawChromaKeyedFrame, drawChromaKeyedImage } from './chroma-key.js';

window.addEventListener('media-forge:ai-status', event => {
  const message = event.detail?.message;
  if (!message) return;
  ['ai-status', 'ai-project-status'].forEach(id => {
    const element = document.getElementById(id);
    if (element) element.textContent = message;
  });
});

window.addEventListener('media-forge:api-settings-applied', () => {
  checkAIHealth();
});

  // Global WebsimSocket — must be at global scope
  const room = typeof WebsimSocket !== 'undefined' ? new WebsimSocket() : null;

  // ── Embed mode: add is-embedded class when ?embed=true ──
  (function() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('embed') === 'true') {
        document.body.classList.add('is-embedded');
      }
    } catch(e) {}
  })();
  window.toggleAIPanel = toggleAIPanelModule;
  window.setAIMode = setAIModeModule;



// ══════════════════════════════════════════════════════════
// CONSTANTS & PROJECT STATE
// ══════════════════════════════════════════════════════════
let PROJECT_DURATION = 6; // editable

// ══════════════════════════════════════════════════════════
// CSS → SMIL CONVERTER
// ══════════════════════════════════════════════════════════
function cssAnimationsToSmil(svgText) {
  const {svg} = parseSmartSvg(svgText);
  convertSmartCss(svg);
  return serializeSmartSvg(svg);
}

function getAnimationProp(el, cssRules) {
  const inlineAnim = el.style.animation;
  if (inlineAnim) {
    const r = parseAnimationShorthand(inlineAnim, {});
    if (r && r.name) return r;
  }
  const classes = Array.from(el.classList);
  const id = el.id;
  for (const cls of classes) {
    const rule = cssRules['.' + cls];
    if (rule && (rule['animation'] || rule['animation-name'])) {
      return parseAnimationShorthand(rule['animation'] || '', rule);
    }
  }
  if (id && cssRules['#' + id]) {
    const rule = cssRules['#' + id];
    if (rule['animation'] || rule['animation-name']) {
      return parseAnimationShorthand(rule['animation'] || '', rule);
    }
  }
  const tag = el.tagName.toLowerCase();
  if (cssRules[tag] && (cssRules[tag]['animation'] || cssRules[tag]['animation-name'])) {
    return parseAnimationShorthand(cssRules[tag]['animation'] || '', cssRules[tag]);
  }
  return null;
}

function parseAnimationShorthand(shorthand, ruleProps) {
  const parts = (shorthand || '').trim().split(/\s+/);
  const result = {
    name: ruleProps['animation-name'] || '',
    duration: ruleProps['animation-duration'] || '1s',
    timingFunction: ruleProps['animation-timing-function'] || 'ease',
    delay: ruleProps['animation-delay'] || '0s',
    iterationCount: ruleProps['animation-iteration-count'] || '1',
    fillMode: ruleProps['animation-fill-mode'] || 'none',
    _gotDur: false,
  };
  const durationRe = /^\d+\.?\d*(ms|s)$/;
  const timingKw = ['ease','linear','ease-in','ease-out','ease-in-out','step-start','step-end'];
  const fillKw = ['none','forwards','backwards','both'];
  const dirKw = ['normal','reverse','alternate','alternate-reverse'];
  parts.forEach(p => {
    if (!p) return;
    if (durationRe.test(p)) {
      if (!result._gotDur) { result.duration = p; result._gotDur = true; }
      else result.delay = p;
    } else if (timingKw.includes(p) || p.startsWith('cubic-bezier')) {
      result.timingFunction = p;
    } else if (fillKw.includes(p)) { result.fillMode = p;
    } else if (dirKw.includes(p)) { result.direction = p;
    } else if (p === 'infinite' || /^\d+$/.test(p)) { result.iterationCount = p;
    } else if (p && !result.name) { result.name = p; }
  });
  return result.name ? result : null;
}

function parseDuration(dur) {
  if (!dur) return 0;
  dur = dur.trim();
  if (dur.endsWith('ms')) return parseFloat(dur) / 1000;
  if (dur.endsWith('s'))  return parseFloat(dur);
  return 0;
}

function timingFnToCalcMode(fn) {
  if (fn === 'linear') return 'linear';
  if (fn.startsWith('step')) return 'discrete';
  return 'spline';
}

function injectAnimate(doc, el, attr, values, keyTimes, dur, repeat, begin, calcMode) {
  const a = doc.createElementNS('http://www.w3.org/2000/svg', 'animate');
  a.setAttribute('attributeName', attr);
  a.setAttribute('values', values);
  a.setAttribute('keyTimes', keyTimes);
  a.setAttribute('dur', `${dur}s`);
  a.setAttribute('repeatCount', repeat);
  a.setAttribute('begin', begin);
  if (calcMode === 'spline') {
    a.setAttribute('calcMode', 'spline');
    const segs = keyTimes.split(';').length - 1;
    a.setAttribute('keySplines', Array(segs).fill('0.42 0 0.58 1').join(';'));
  } else {
    a.setAttribute('calcMode', calcMode);
  }
  el.insertBefore(a, el.firstChild);
}

function injectTransformAnimates(doc, el, kf, keyTimes, dur, repeat, begin, calcMode) {
  const translates = [], rotates = [], scales = [];
  kf.forEach(s => {
    const t = s.props['transform'] || '';
    translates.push(extractTranslate(t));
    rotates.push(extractRotate(t));
    scales.push(extractScale(t));
  });
  const inj = (type, vals) => {
    const a = doc.createElementNS('http://www.w3.org/2000/svg', 'animateTransform');
    a.setAttribute('attributeName', 'transform');
    a.setAttribute('type', type);
    a.setAttribute('values', vals);
    a.setAttribute('keyTimes', keyTimes);
    a.setAttribute('dur', `${dur}s`);
    a.setAttribute('repeatCount', repeat);
    a.setAttribute('begin', begin);
    a.setAttribute('additive', 'sum');
    if (calcMode === 'spline') {
      a.setAttribute('calcMode', 'spline');
      const segs = keyTimes.split(';').length - 1;
      a.setAttribute('keySplines', Array(segs).fill('0.42 0 0.58 1').join(';'));
    }
    el.insertBefore(a, el.firstChild);
  };
  if (translates.some(v => v !== '0,0')) inj('translate', translates.join(';'));
  if (rotates.some(v => v !== '0'))      inj('rotate',    rotates.join(';'));
  if (scales.some(v => v !== '1,1'))     inj('scale',     scales.join(';'));
}

function extractTranslate(t) {
  const m = t.match(/translate\(\s*([-\d.]+)(?:[,\s]+([-\d.]+))?\s*\)/);
  if (m) return `${m[1]},${m[2] || '0'}`;
  const mx = t.match(/translateX\(\s*([-\d.]+)[^)]*\)/);
  return mx ? `${mx[1]},0` : '0,0';
}
function extractRotate(t) {
  const m = t.match(/rotate\(\s*([-\d.]+)[^)]*\)/);
  return m ? m[1] : '0';
}
function extractScale(t) {
  const m = t.match(/scale\(\s*([-\d.]+)(?:[,\s]+([-\d.]+))?\s*\)/);
  if (m) return `${m[1]},${m[2] || m[1]}`;
  const mx = t.match(/scaleX\(\s*([-\d.]+)\)/);
  return mx ? `${mx[1]},1` : '1,1';
}

function clearCssAnimation(el) {
  ['animation','animationName','animationDuration','animationDelay',
   'animationIterationCount','animationTimingFunction','animationFillMode']
    .forEach(p => { try { el.style[p] = ''; } catch(e){} });
}

function stripAnimationCss(css) {
  css = css.replace(/@keyframes\s+[\w-]+\s*\{[\s\S]*?\n?\}/g, '');
  css = css.replace(/animation(-[\w-]+)?\s*:[^;]+;?/g, '');
  return css;
}
// ══════════════════════════════════════════════════════════
// END CSS → SMIL CONVERTER
// ══════════════════════════════════════════════════════════

// ── State ──
let svgDoc = null;
let svgWidth = 1080;
let svgHeight = 1080;

/**
 * Unified Layer Model
 * Every object is a Layer with:
 *   id, name, type ('svg'|'text'|'video'|'image'), visible, locked
 *   el  — live SVG <g> element (or proxy for video)
 *   data — { x, y, scaleX, scaleY, rotation, opacity }
 *   timing — { startTime, endTime, loop, delay }
 *   animMode — 'preserve'|'fit'|'loop'
 *   svgDuration — detected animation duration (seconds)
 *   textProps — { content, fontFamily, fontSize, fontWeight, color, textAnchor, letterSpacing }
 *   responsiveMode — 'fill'|'fit'|'stretch'|'uniform-scale'|'anchor-tl'|'anchor-tc'|'anchor-c'|'anchor-br'|'fixed'|'screen-space'
 *   libraryAssetId — if layer came from library, reference UUID
 */

// ── Responsive Modes ──
const RESPONSIVE_MODES = [
  { value: 'fill',         label: '⬚ Fill',             desc: 'Fill current canvas with independent X/Y stretch' },
  { value: 'fit',          label: '⛶ Contain',         desc: 'Contain inside current canvas, no crop' },
  { value: 'stretch',      label: '⇔ Stretch',         desc: 'Full independent X/Y stretch' },
  { value: 'horizontal-stretch', label: '↔ Horizontal Stretch', desc: 'Keep height logic but stretch width to current format' },
  { value: 'vertical-stretch',   label: '↕ Vertical Stretch',   desc: 'Keep width logic but stretch height to current format' },
  { value: 'cover',        label: '◉ Cover',            desc: 'Cover current canvas, preserve ratio, crop allowed' },
  { value: 'uniform-scale',label: '⊕ Center Scale',    desc: 'Scale proportionally, preserve AR, centered' },
  { value: 'anchor-tl',    label: '◤ Pin Top-Left',    desc: 'Fix to top-left corner' },
  { value: 'anchor-tc',    label: '▲ Pin Top',         desc: 'Fix to top-center' },
  { value: 'anchor-c',     label: '⚓ Anchor Center',   desc: 'Fix to canvas center' },
  { value: 'anchor-br',    label: '◢ Pin Bot-Right',   desc: 'Fix to bottom-right corner' },
  { value: 'anchor-bl',    label: '◣ Pin Bot-Left',    desc: 'Fix to bottom-left corner' },
  { value: 'anchor-tr',    label: '◥ Pin Top-Right',   desc: 'Fix to top-right corner' },
  { value: 'anchor-ml',    label: '◀ Pin Left',        desc: 'Fix to center-left edge' },
  { value: 'anchor-mr',    label: '▶ Pin Right',       desc: 'Fix to center-right edge' },
  { value: 'anchor-bm',    label: '▼ Pin Bottom',      desc: 'Fix to bottom-center' },
  { value: 'fixed',        label: '⊘ Safe/Fixed',      desc: 'Never resize, reposition only' },
  { value: 'screen-space', label: '⊡ Screen Space',    desc: 'Preserve visual size; move with screen' },
];

// ══════════════════════════════════════════════════════════
// SEMANTIC FORMAT KEYS
// ══════════════════════════════════════════════════════════
function getSemanticFormatKey(w, h) {
  return getSemanticFormatKeyModule(w, h);
}

// ══════════════════════════════════════════════════════════
// LAYER ROLE DETECTORS
// ══════════════════════════════════════════════════════════
function isLogoLike(layer) {
  const s = `${layer.role||''} ${layer.type||''} ${layer.name||''}`.toLowerCase();
  return /logo|icon|badge/.test(s);
}
function isTextLike(layer) {
  const s = `${layer.role||''} ${layer.type||''} ${layer.name||''}`.toLowerCase();
  return /text|title|subtitle|caption|footer|watermark/.test(s) || layer.type === 'text';
}
function isBackgroundLike(layer) {
  const s = `${layer.role||''} ${layer.type||''} ${layer.name||''}`.toLowerCase();
  return /background|bg/.test(s);
}

// ══════════════════════════════════════════════════════════
// PER-LAYER ASPECT LOCK
// ══════════════════════════════════════════════════════════
function getLayerAspectLocked(layer) {
  if (!layer.settings) layer.settings = {};
  if (typeof layer.settings.aspectLocked === 'boolean') return layer.settings.aspectLocked;
  if (isLogoLike(layer) || isTextLike(layer)) return true;
  if (isBackgroundLike(layer)) return false;
  return false;
}
function setLayerAspectLocked(layer, value, userSet = true) {
  if (!layer.settings) layer.settings = {};
  layer.settings.aspectLocked = Boolean(value);
  if (userSet) layer.settings.aspectLockUserSet = true;
  saveCurrentLayerFormatLayout(layer);
}

// ══════════════════════════════════════════════════════════
// SHARED THUMBNAIL RENDERER
// ══════════════════════════════════════════════════════════
function getLayerSnapshotTime(layer) {
  return Number(layer?.thumbSnapshotTime ?? layer?.snapshotTime ?? PROJECT_DURATION / 2) || 0;
}

function getResponsiveAspectLabel(W = svgWidth, H = svgHeight) {
  const ratio = H ? (W / H).toFixed(3) : '1.000';
  return `${W}×${H} (${ratio}:1)`;
}

function buildAIResponsiveLayoutBlock(W = svgWidth, H = svgHeight) {
  return `\nResponsive layout contract:
- The current canvas is ${getResponsiveAspectLabel(W, H)} and the project can switch between 1:1, 9:16, 16:9, 22:9, and custom ratios.
- Never assume a square canvas, hard-code content against an edge, or place important artwork outside the safe area.
- Background layers may cover/crop to fill. Decorative backgrounds and full-canvas effects may stretch on the changing axis.
- Logos, icons, badges, and text must preserve their visual proportions and remain readable; keep them centered or anchored with generous margins.
- Objects and foreground artwork should preserve their approximate 1:1 composition and scale, then reposition around the new canvas center.
- Use scalable SVG geometry, relative-looking spacing, and text that can reflow or remain legible at narrow and wide ratios.`;
}

function buildSharedThumbElement({ layer = null, svgContent = '', thumbSvg = '', time = null, size = 120, playOnHover = true } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'shared-smil-thumb';
  wrap.style.cssText = `width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#08111C;border-radius:2px;`;

  const ns = 'http://www.w3.org/2000/svg';
  const mid = (time !== null ? time : (layer ? getLayerSnapshotTime(layer) : PROJECT_DURATION / 2));

  // Determine SVG source
  let rawSrc = svgContent || thumbSvg || '';
  let svgElSource = null;

  if (layer && layer.el) {
    svgElSource = layer.el;
  }

  function buildDataURI(src) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(src, 'image/svg+xml');
      const el = doc.querySelector('svg');
      if (!el) return '';
      const vb = el.getAttribute('viewBox') || `0 0 ${svgWidth} ${svgHeight}`;
      const mini = document.createElementNS(ns, 'svg');
      mini.setAttribute('xmlns', ns);
      mini.setAttribute('width', size); mini.setAttribute('height', size);
      mini.setAttribute('viewBox', vb);
      mini.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const bg = document.createElementNS(ns, 'rect');
      bg.setAttribute('width', vb.split(' ')[2]||size); bg.setAttribute('height', vb.split(' ')[3]||size);
      bg.setAttribute('fill', '#08111C'); mini.appendChild(bg);
      Array.from(el.childNodes).forEach(ch => { try { mini.appendChild(document.importNode(ch, true)); } catch(e){} });
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serializeArtwork(mini));
    } catch(e) { return ''; }
  }

  function buildLayerDataURI() {
    if (!svgElSource) return '';
    try {
      const mini = document.createElementNS(ns, 'svg');
      mini.setAttribute('xmlns', ns);
      mini.setAttribute('width', size); mini.setAttribute('height', size);
      mini.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
      mini.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const bg = document.createElementNS(ns, 'rect');
      bg.setAttribute('width', svgWidth); bg.setAttribute('height', svgHeight);
      bg.setAttribute('fill', '#08111C'); mini.appendChild(bg);
      mini.appendChild(svgElSource.cloneNode(true));
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serializeArtwork(mini));
    } catch(e) { return ''; }
  }

  const encoded = svgElSource ? buildLayerDataURI() : buildDataURI(rawSrc);

  // Build encoded URI using the frozen snapshot helper for layer-based thumbs
  const frozenEncoded = (() => {
    if (svgElSource) {
      return _buildFrozenThumbDataURI(svgElSource, size, size, mid);
    } else if (rawSrc) {
      try {
        const parser2 = new DOMParser();
        const doc2 = parser2.parseFromString(rawSrc, 'image/svg+xml');
        const el2 = doc2.querySelector('svg');
        if (!el2) return '';
        return _buildFrozenThumbDataURI(el2, size, size, mid);
      } catch(e) { return ''; }
    }
    return '';
  })();
  // Override encoded with frozen version
  const finalEncoded = frozenEncoded || encoded;

  const showStatic = () => {
    wrap.innerHTML = '';
    if (finalEncoded) {
      const img = document.createElement('img');
      img.src = finalEncoded;
      img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
      wrap.appendChild(img);
    } else {
      wrap.style.color = '#f59e0b';
      wrap.style.fontSize = '18px';
      wrap.textContent = '▣';
    }
  };
  showStatic();

  if (!playOnHover) return wrap;

  let liveSvg = null;
  const getSrc = () => svgElSource ? null : rawSrc;

  wrap.addEventListener('mouseenter', () => {
    wrap.innerHTML = '';
    let liveEl = null;
    if (svgElSource) {
      liveEl = buildLiveThumbSvg(layer);
    } else {
      const src = getSrc();
      if (src) {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(src, 'image/svg+xml');
          const el = doc.querySelector('svg');
          if (el) {
            el.setAttribute('width', '100%'); el.setAttribute('height', '100%');
            el.style.display = 'block';
            liveEl = document.importNode(el, true);
          }
        } catch(e){}
      }
    }
    if (liveEl) {
      wrap.appendChild(liveEl);
      liveSvg = liveEl;
      requestAnimationFrame(() => { try { liveSvg.unpauseAnimations(); } catch(e){} });
    } else {
      showStatic();
    }
  });

  wrap.addEventListener('mouseleave', () => {
    if (liveSvg) {
      try { if (mid > 0) liveSvg.setCurrentTime(mid); liveSvg.pauseAnimations(); } catch(e){}
    }
    liveSvg = null;
    showStatic();
  });

  return wrap;
}

// ══════════════════════════════════════════════════════════
// CURRENT CANVAS SIZE HELPER
// ══════════════════════════════════════════════════════════

function getCurrentCanvasSize() {
  return {
    w: Number(svgWidth) || 1080,
    h: Number(svgHeight) || 1080,
    key: getSemanticFormatKey(svgWidth, svgHeight)
  };
}

// ══════════════════════════════════════════════════════════
// LAYER FAMILY CLASSIFIER
// ══════════════════════════════════════════════════════════

function getLayerFamily(layer) {
  const s = `${layer.role||''} ${layer.type||''} ${layer.name||''}`.toLowerCase();
  if (/background|bg|backdrop|wallpaper/.test(s)) return 'background';
  if (/logo|brand|brandmark|icon|badge|favicon/.test(s)) return 'logo';
  if (/text|title|subtitle|caption|label|footer|watermark/.test(s) || layer.type === 'text') return 'text';
  if (/frame|border|safe|mask|corner|hud|line|progress/.test(s)) return 'frame';
  if (/effect|fx|overlay|glow|particle|decoration|ornament|scanline/.test(s)) return 'effect';
  return 'object';
}

/** Default responsive mode by role */
function defaultResponsiveMode(role) {
  const map = {
    'Background':            'fill',
    'Decorative Background': 'stretch',
    'Effect':                'screen-space',
    'Logo':                  'uniform-scale',
    'Main Title':            'anchor-c',
    'Subtitle':              'anchor-c',
    'Icon':                  'uniform-scale',
    'Badge':                 'uniform-scale',
    'Button':                'anchor-c',
    'Footer':                'anchor-br',
    'Watermark':             'anchor-br',
    'Overlay':               'screen-space',
    'Custom':                'uniform-scale',
  };
  return map[role] || 'uniform-scale';
}
let layers = [];
let selectedLayerId = null;
let selectedLayerIds = new Set();
// The lead layer is the layer used as the anchor for the next Shift-range
// selection.  Keep it separate from selectedLayerId because Ctrl/Cmd toggles
// should not unexpectedly move the range anchor.
let selectionAnchorId = null;
let openEditLayerId = null;
let confirmCallback = null;
let libraryLayers = [];
let layerGroups = [];
let collapsedLayerGroups = new Set();
let internalLayerClipboard = [];
let historyPast = [];
let historyFuture = [];
let historySnapshot = null;
let historyEnabled = false;
let restoringHistory = false;
let lastHistoryAt = 0;
const historyDetachedLayers = new Set();

function cloneFormatBase(base) {
  if (!base?.capture) return null;
  const capture = base.capture;
  return {
    W: base.W, H: base.H,
    capture: {
      ...capture,
      box: capture.box ? { ...capture.box, bb: { ...capture.box.bb } } : undefined,
    },
  };
}

function captureHistoryState() {
  return {
    width: svgWidth, height: svgHeight, format: currentFmtKey, duration: PROJECT_DURATION, autoSort: autoSortEnabled,
    selectedLayerId, selectedLayerIds: [...selectedLayerIds], selectionAnchorId,
    svgContext: captureSvgContext(svgDoc),
    groups: layerGroups.map(group => ({ ...group, layerIds: [...group.layerIds], memberState: structuredClone(group.memberState || {}) })),
    layers: layers.map(layer => ({
      ref: layer, id: layer.id, name: layer.name, type: layer.type, visible: layer.visible, locked: layer.locked,
      role: layer.role, anchor: layer.anchor, responsiveMode: layer.responsiveMode, marginXPct: layer.marginXPct,
      marginYPct: layer.marginYPct, responsive: layer.responsive, data: { ...layer.data }, timing: { ...layer.timing },
      textProps: layer.textProps ? structuredClone(layer.textProps) : undefined,
      paintSettings: layer.paintSettings ? structuredClone(layer.paintSettings) : undefined,
      settings: structuredClone(layer.settings || {}),
      animMode: layer.animMode, svgDuration: layer.svgDuration,
      mediaFrame: layer.mediaFrame ? { ...layer.mediaFrame } : undefined,
      mediaSize: layer.mediaSize ? { ...layer.mediaSize } : undefined,
      audio: videoOverlays[layer.id] ? { volume:videoOverlays[layer.id].el.volume, muted:videoOverlays[layer.id].el.muted } : null,
      artwork: captureLayerArtwork(layer),
      formatLayouts: structuredClone(layer.formatLayouts || {}),
      formatBase: cloneFormatBase(layer._formatBase),
      chromaKey: layer.chromaKey ?? null, chromaTolerance: layer.chromaTolerance ?? 50,
    })),
  };
}

function historyStateKey(state) {
  const { selectedLayerId: _selected, selectedLayerIds: _selection, selectionAnchorId: _anchor, layers: _layers, ...rest } = state;
  return JSON.stringify({ ...rest, layers: _layers.map(({ ref, ...layer }) => layer) });
}

function updateHistoryButtons() {
  const undo = document.getElementById('undo-btn');
  const redo = document.getElementById('redo-btn');
  if (undo) undo.disabled = historyPast.length === 0;
  if (redo) redo.disabled = historyFuture.length === 0;
}

function releaseHistoryTombstones() {
  const retained = new Set([...historyPast, ...historyFuture, historySnapshot].filter(Boolean).flatMap(state => state.layers.map(item => item.ref)));
  historyDetachedLayers.forEach(layer => {
    if (retained.has(layer) || layers.includes(layer)) return;
    layer.onRemove?.();
    historyDetachedLayers.delete(layer);
  });
}

function resetHistory() {
  historyDetachedLayers.forEach(layer => layer.onRemove?.());
  historyPast = [];
  historyFuture = [];
  historyDetachedLayers.clear();
  historySnapshot = captureHistoryState();
  historyEnabled = true;
  lastHistoryAt = 0;
  updateHistoryButtons();
}

function recordHistoryState() {
  if (!historyEnabled || restoringHistory) return;
  const next = captureHistoryState();
  if (!historySnapshot) { historySnapshot = next; return; }
  if (historyStateKey(next) === historyStateKey(historySnapshot)) { historySnapshot = next; return; }
  const now = Date.now();
  if (!lastHistoryAt || now - lastHistoryAt > 500) historyPast.push(historySnapshot);
  historySnapshot = next;
  window.dispatchEvent(new Event('project:changed'));
  historyFuture = [];
  lastHistoryAt = now;
  if (historyPast.length > 60) historyPast.shift();
  releaseHistoryTombstones();
  updateHistoryButtons();
}

function restoreHistoryState(state) {
  if (!state) return;
  restoringHistory = true;
  const nextLayers = state.layers.map(item => item.ref);
  layers.forEach(layer => {
    if (nextLayers.includes(layer)) return;
    layer.el.remove();
    const overlay = videoOverlays[layer.id];
    if (overlay) { overlay.el.pause(); overlay.el.style.display = 'none'; overlay.canvas.style.display = 'none'; removeVideoVolumeControl(layer.id); }
    historyDetachedLayers.add(layer);
  });
  layers = nextLayers;
  layerGroups = state.groups.map(group => ({ ...group, layerIds: [...group.layerIds], memberState: structuredClone(group.memberState || {}) }));
  svgWidth = state.width; svgHeight = state.height; PROJECT_DURATION = state.duration; currentFmtKey = state.format; autoSortEnabled = state.autoSort;
  const sortButton = document.getElementById('auto-sort-btn');
  if (sortButton) { sortButton.textContent = '↕ Sort: ' + (autoSortEnabled ? 'On' : 'Off'); sortButton.style.opacity = autoSortEnabled ? '1' : '0.45'; }
  layers.forEach((layer, index) => {
    const wasDetached = historyDetachedLayers.has(layer);
    const saved = state.layers[index];
    Object.assign(layer, { name: saved.name, visible: saved.visible, locked: saved.locked, role: saved.role, anchor: saved.anchor,
      responsiveMode: saved.responsiveMode, marginXPct: saved.marginXPct, marginYPct: saved.marginYPct, responsive: saved.responsive,
      data: { ...saved.data }, timing: { ...saved.timing }, textProps: saved.textProps ? structuredClone(saved.textProps) : undefined,
      paintSettings: saved.paintSettings ? structuredClone(saved.paintSettings) : undefined, settings: structuredClone(saved.settings || {}),
      animMode: saved.animMode, svgDuration: saved.svgDuration, mediaFrame: saved.mediaFrame ? {...saved.mediaFrame} : undefined, mediaSize: saved.mediaSize ? {...saved.mediaSize} : undefined,
      formatLayouts: structuredClone(saved.formatLayouts), chromaKey: saved.chromaKey, chromaTolerance: saved.chromaTolerance });
    if (layer.type === 'image' && layer.mediaElement && layer.mediaUrl) {
      const href = saved.chromaKey && layer.mediaImage
        ? drawChromaKeyedImage(layer.mediaImage, saved.chromaKey, saved.chromaTolerance)
        : layer.mediaUrl;
      if (href) layer.mediaElement.setAttribute('href', href);
    }
    layer._formatBase = cloneFormatBase(saved.formatBase) || undefined;
    const root = svgDoc?.getElementById('root-wrapper') || svgDoc;
    if (root && layer.el.parentNode !== root) root.appendChild(layer.el);
    layer.el.style.display = layer.visible ? '' : 'none';
    commitLayerData(layer);
    restoreLayerArtwork(layer, saved.artwork, videoOverlays[layer.id]);
    layer.el.style.display = layer.visible ? '' : 'none';
    layer.formatLayouts = structuredClone(saved.formatLayouts);
    layer._formatBase = cloneFormatBase(saved.formatBase) || undefined;
    if (!layerSnapshots[layer.id]) layerSnapshots[layer.id] = {};
    layerSnapshots[layer.id][getSemanticFormatKey(svgWidth, svgHeight)] = { ...layer.data };
    layer.onVisibilityChange?.(layer.visible);
    const overlay = videoOverlays[layer.id];
    if (overlay) {
      if (saved.audio) { overlay.el.volume = saved.audio.volume; overlay.el.muted = saved.audio.muted; }
      overlay.el.style.visibility = layer.chromaKey ? 'hidden' : 'visible';
      if (layer.chromaKey) startVideoKeyPreview(layer); else stopVideoKeyPreview(overlay);
      if (wasDetached) showVideoVolumeControl(layer.id, overlay.el, overlay.file?.name || layer.name);
    }
    historyDetachedLayers.delete(layer);
  });
  restoreSvgContext(svgDoc, state.svgContext);
  selectedLayerId = state.selectedLayerId; selectedLayerIds = new Set(state.selectedLayerIds); selectionAnchorId = state.selectionAnchorId;
  const durationInput = document.getElementById('project-dur');
  if (durationInput) durationInput.value = PROJECT_DURATION;
  document.querySelectorAll('.fmt-tab[data-fmt]').forEach(button => button.classList.toggle('active', button.dataset.fmt === currentFmtKey));
  const preset = FORMATS[currentFmtKey];
  const custom = currentFmtKey === 'custom' || !preset;
  document.getElementById('custom-w')?.classList.toggle('show', custom);
  document.getElementById('custom-h')?.classList.toggle('show', custom);
  document.querySelector('.custom-x')?.classList.toggle('show', custom);
  if (custom) {
    document.getElementById('custom-w').value = svgWidth;
    document.getElementById('custom-h').value = svgHeight;
  }
  layers.forEach(layer => {
    const parent = layer.el.parentNode;
    if (parent) parent.appendChild(layer.el);
  });
  updateCanvasSize(); renderLayerTree(); renderInspector(selectedLayerId); updateTransformOverlay();
  restoringHistory = false;
  historySnapshot = captureHistoryState();
  lastHistoryAt = 0;
  releaseHistoryTombstones();
  updateHistoryButtons();
}

window.undo = function() {
  if (!historyPast.length) return;
  historyFuture.push(captureHistoryState());
  restoreHistoryState(historyPast.pop());
};
window.redo = function() {
  if (!historyFuture.length) return;
  historyPast.push(captureHistoryState());
  restoreHistoryState(historyFuture.pop());
};

/** Return the current selection in stacking order, or just the requested lead. */
function getSelectedLayers(leadId = selectedLayerId, { unlockedOnly = false } = {}) {
  const useSelection = !!leadId && selectedLayerIds.has(leadId);
  const result = useSelection
    ? layers.filter(layer => selectedLayerIds.has(layer.id))
    : layers.filter(layer => layer.id === leadId);
  return unlockedOnly ? result.filter(layer => !layer.locked) : result;
}

function selectedLayerCountLabel(count, singular = 'layer', plural = 'layers') {
  return `${count} ${count === 1 ? singular : plural}`;
}

function getSelectedTreeGroup() {
  if (!selectedLayerIds.size) return null;
  return layerGroups.find(group => group.layerIds.length === selectedLayerIds.size && group.layerIds.every(id => selectedLayerIds.has(id))) || null;
}

function getTreeGroupLayers(group) {
  return group ? layers.filter(layer => group.layerIds.includes(layer.id)) : [];
}

function getCompositeLayerFrame(targets) {
  const boxes = targets.map(getLayerBox).filter(Boolean);
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(box => box.x));
  const y = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.w));
  const bottom = Math.max(...boxes.map(box => box.y + box.h));
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

function clampCompositeScale(targets, axis, factor) {
  let minFactor = 0.001;
  let maxFactor = Infinity;
  targets.forEach(layer => {
    const bb = getLayerBBox(layer);
    const scale = Number(layer.data[axis === 'x' ? 'scaleX' : 'scaleY']) || 1;
    const extent = axis === 'x' ? bb?.width : bb?.height;
    if (!(extent > 0)) return;
    minFactor = Math.max(minFactor, TX.MIN_PX / (extent * scale));
    maxFactor = Math.min(maxFactor, TX.MAX_SCALE / scale);
  });
  if (maxFactor < minFactor) return 1;
  return Math.max(minFactor, Math.min(maxFactor, factor));
}

function clampCompositeTranslation(frame, dx, dy) {
  const region = safeRegion();
  const x = Math.max(region.minX - frame.width + TX.MIN_PX, Math.min(region.maxX - TX.MIN_PX, frame.x + dx));
  const y = Math.max(region.minY - frame.height + TX.MIN_PX, Math.min(region.maxY - TX.MIN_PX, frame.y + dy));
  return { x: x - frame.x, y: y - frame.y };
}

function invalidateCompositeFormatLayouts(targets) {
  const key = getSemanticFormatKey(svgWidth, svgHeight);
  targets.forEach(layer => {
    const current = layer.formatLayouts?.[key];
    layer.formatLayouts = current ? { [key]: current } : {};
    layer._formatBase = { W: svgWidth, H: svgHeight, capture: captureLayerGeometry(layer, svgWidth, svgHeight) };
  });
}

function transformCompositeLayers(targets, frame, targetX, targetY, factorX = 1, factorY = 1) {
  if (!targets.length || !frame) return;
  factorX = clampCompositeScale(targets, 'x', factorX);
  factorY = clampCompositeScale(targets, 'y', factorY);
  targets.forEach(layer => {
    const box = getLayerBox(layer);
    const bb = getLayerBBox(layer);
    const scaleX = (layer.data.scaleX || 1) * factorX;
    const scaleY = (layer.data.scaleY || 1) * factorY;
    layer.data.scaleX = scaleX;
    layer.data.scaleY = scaleY;
    layer.data.x = targetX + (box.x - frame.x) * factorX - bb.x * scaleX;
    layer.data.y = targetY + (box.y - frame.y) * factorY - bb.y * scaleY;
    commitLayerData(layer);
    saveCurrentLayerFormatLayout(layer);
  });
}

// ══════════════════════════════════════════════════════════
// RESPONSIVE LAYOUT ENGINE
// ══════════════════════════════════════════════════════════

const LAYER_ROLES = [
  'Background','Decorative Background','Effect','Logo',
  'Main Title','Subtitle','Icon','Badge','Button',
  'Footer','Watermark','Overlay','Custom'
];

const ANCHORS = [
  'top-left','top-center','top-right',
  'center-left','center','center-right',
  'bottom-left','bottom-center','bottom-right'
];

const ANCHOR_LABELS = {
  'top-left':'↖ Top Left','top-center':'↑ Top Center','top-right':'↗ Top Right',
  'center-left':'← Center Left','center':'⊕ Center','center-right':'→ Center Right',
  'bottom-left':'↙ Bottom Left','bottom-center':'↓ Bottom Center','bottom-right':'↘ Bottom Right'
};

// Role adaptation order (lower = adapts first)
const ROLE_ORDER = {
  'Background': 0, 'Decorative Background': 1, 'Effect': 2,
  'Logo': 3, 'Main Title': 4, 'Subtitle': 5,
  'Icon': 6, 'Badge': 6, 'Button': 7,
  'Footer': 8, 'Watermark': 8, 'Overlay': 9, 'Custom': 10
};

// Default role → behavior map
const ROLE_BEHAVIORS = {
  'Background':            { scaleMode: 'cover',      preserveAR: true,  canCrop: true,  safeArea: false },
  'Decorative Background': { scaleMode: 'fill-axis',  preserveAR: false, canCrop: false, safeArea: false },
  'Effect':                { scaleMode: 'fill-axis',  preserveAR: false, canCrop: false, safeArea: false },
  'Logo':                  { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: true, minScale: 0.05, maxScale: 0.25 },
  'Main Title':            { scaleMode: 'reflow',     preserveAR: true,  canCrop: false, safeArea: true, minFontPct: 0.04, maxFontPct: 0.14 },
  'Subtitle':              { scaleMode: 'reflow',     preserveAR: true,  canCrop: false, safeArea: true, minFontPct: 0.015, maxFontPct: 0.06 },
  'Icon':                  { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: true, minScale: 0.02, maxScale: 0.12 },
  'Badge':                 { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: true },
  'Button':                { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: true },
  'Footer':                { scaleMode: 'fill-h',     preserveAR: false, canCrop: false, safeArea: false },
  'Watermark':             { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: false },
  'Overlay':               { scaleMode: 'cover',      preserveAR: false, canCrop: false, safeArea: false },
  'Custom':                { scaleMode: 'proportional', preserveAR: true, canCrop: false, safeArea: true }
};

// Safe-area config (% of canvas)
const SAFE_AREA = { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 };

/** Convert absolute layer data → relative (stored as fraction of canvas) */
function absToRel(data, bb, W, H) {
  const bw = (bb.width  * (data.scaleX || 1)) || 1;
  const bh = (bb.height * (data.scaleY || 1)) || 1;
  return {
    xPct:  (data.x || 0) / W,
    yPct:  (data.y || 0) / H,
    wPct:  bw / W,
    hPct:  bh / H,
    scaleX: data.scaleX || 1,
    scaleY: data.scaleY || 1,
    rotation: data.rotation || 0,
    opacity:  data.opacity  ?? 1,
  };
}

/** Convert anchor + margin percentage → absolute x,y given canvas size */
function anchorToAbs(anchor, marginXPct, marginYPct, wPct, hPct, W, H) {
  const mX = marginXPct * W, mY = marginYPct * H;
  const w = wPct * W, h = hPct * H;
  const anchorMap = {
    'top-left':      { x: mX,                   y: mY },
    'top-center':    { x: W/2 - w/2,             y: mY },
    'top-right':     { x: W - w - mX,            y: mY },
    'center-left':   { x: mX,                   y: H/2 - h/2 },
    'center':        { x: W/2 - w/2,             y: H/2 - h/2 },
    'center-right':  { x: W - w - mX,            y: H/2 - h/2 },
    'bottom-left':   { x: mX,                   y: H - h - mY },
    'bottom-center': { x: W/2 - w/2,             y: H - h - mY },
    'bottom-right':  { x: W - w - mX,            y: H - h - mY },
  };
  return anchorMap[anchor] || anchorMap['top-left'];
}

const ANCHOR_MODE_MAP = {
  'anchor-tl': 'top-left',
  'anchor-tc': 'top-center',
  'anchor-tr': 'top-right',
  'anchor-ml': 'center-left',
  'anchor-c':  'center',
  'anchor-mr': 'center-right',
  'anchor-bl': 'bottom-left',
  'anchor-bm': 'bottom-center',
  'anchor-br': 'bottom-right',
};

function getAnchorForMode(mode, fallback = 'center') {
  return ANCHOR_MODE_MAP[mode] || fallback;
}

/** Place a layer by its visible bounds, so non-zero SVG bboxes align correctly. */
function positionLayerAtAnchor(layer, anchor, W, H) {
  if (!layer) return;
  const box = getLayerBox(layer);
  const marginX = Math.max(0, Number(layer.marginXPct ?? 0.05)) * W;
  const marginY = Math.max(0, Number(layer.marginYPct ?? 0.04)) * H;
  const target = anchorToAbs(anchor, marginX / W, marginY / H, box.w / W, box.h / H, W, H);
  layer.data.x += target.x - box.x;
  layer.data.y += target.y - box.y;
  layer.anchor = anchor;
}

/** Snapshot current relative positions for all layers into a format preset */
function snapshotLayoutPreset(fmtKey) {
  layoutPresets[fmtKey] = layers.map(l => {
    let bb = { x: 0, y: 0, width: svgWidth, height: svgHeight };
    try { const b = l.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}
    return {
      id:         l.id,
      role:       l.role       || 'Custom',
      anchor:     l.anchor     || 'top-left',
      marginXPct: l.marginXPct ?? 0,
      marginYPct: l.marginYPct ?? 0,
      responsive: l.responsive !== false,
      relData:    absToRel(l.data, bb, svgWidth, svgHeight),
    };
  });
}

/** Apply responsive layout for target canvas (newW × newH) — returns array of proposed {id, data} */
function computeResponsiveLayout(newW, newH) {
  const proposals = [];
  const oldW = svgWidth, oldH = svgHeight;

  layers.forEach(layer => {
    if (!layer.responsive) {
      proposals.push({ id: layer.id, data: { ...layer.data } }); return;
    }

    let bb = { x: 0, y: 0, width: oldW, height: oldH };
    try { const b = layer.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}

    const baseW = bb.width  || 1;
    const baseH = bb.height || 1;
    const origSX = layer.data.scaleX || 1;
    const origSY = layer.data.scaleY || 1;
    const origW  = baseW * origSX;
    const origH  = baseH * origSY;
    const origX  = layer.data.x || 0;
    const origY  = layer.data.y || 0;

    // Normalized position (0-1 relative to old canvas)
    const xPct  = origX / oldW;
    const yPct  = origY / oldH;
    const wPct  = origW / oldW;
    const hPct  = origH / oldH;

    const mode = layer.responsiveMode || defaultResponsiveMode(layer.role || 'Custom');
    const mX = (layer.marginXPct ?? 0.05) * newW;
    const mY = (layer.marginYPct ?? 0.04) * newH;

    let newSX = origSX, newSY = origSY, nx = xPct * newW, ny = yPct * newH;

    // Helper: scale factor relative to old canvas
    const scaleRatio = Math.min(newW / oldW, newH / oldH);

    switch (mode) {
      case 'fill': {
        // Cover: scale to fill entire canvas, center
        const s = Math.max(newW / baseW, newH / baseH);
        newSX = newSY = s;
        nx = (newW - baseW * s) / 2 - bb.x * s;
        ny = (newH - baseH * s) / 2 - bb.y * s;
        break;
      }
      case 'screen-space': {
        // Always fill full screen exactly
        newSX = newW / Math.max(baseW, 1);
        newSY = newH / Math.max(baseH, 1);
        nx = -bb.x * newSX; ny = -bb.y * newSY;
        break;
      }
      case 'fit': {
        // Contain: scale to fit inside canvas, center
        const s = Math.min(newW / baseW, newH / baseH);
        newSX = newSY = s;
        nx = (newW - baseW * s) / 2 - bb.x * s;
        ny = (newH - baseH * s) / 2 - bb.y * s;
        break;
      }
      case 'stretch': {
        // Stretch to fill canvas independently
        newSX = newW / Math.max(baseW, 1);
        newSY = newH / Math.max(baseH, 1);
        nx = -bb.x * newSX; ny = -bb.y * newSY;
        break;
      }
      case 'uniform-scale': {
        // Scale proportionally, maintain relative center
        const tW = wPct * newW, tH = hPct * newH;
        const s = Math.min(tW / Math.max(baseW,1), tH / Math.max(baseH,1));
        newSX = newSY = s;
        const cxPct = xPct + wPct / 2;
        const cyPct = yPct + hPct / 2;
        nx = cxPct * newW - baseW * s / 2 - bb.x * s;
        ny = cyPct * newH - baseH * s / 2 - bb.y * s;
        break;
      }
      case 'anchor-tl': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = mX - bb.x * newSX; ny = mY - bb.y * newSY;
        break;
      }
      case 'anchor-tc': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = newW / 2 - baseW * newSX / 2 - bb.x * newSX;
        ny = mY - bb.y * newSY;
        break;
      }
      case 'anchor-tr': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = newW - mX - baseW * newSX - bb.x * newSX;
        ny = mY - bb.y * newSY;
        break;
      }
      case 'anchor-ml': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = mX - bb.x * newSX;
        ny = newH / 2 - baseH * newSY / 2 - bb.y * newSY;
        break;
      }
      case 'anchor-c': {
        const s2 = scaleRatio;
        newSX = origSX * s2; newSY = origSY * s2;
        nx = newW / 2 - baseW * newSX / 2 - bb.x * newSX;
        ny = newH / 2 - baseH * newSY / 2 - bb.y * newSY;
        break;
      }
      case 'anchor-mr': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = newW - mX - baseW * newSX - bb.x * newSX;
        ny = newH / 2 - baseH * newSY / 2 - bb.y * newSY;
        break;
      }
      case 'anchor-bl': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = mX - bb.x * newSX;
        ny = newH - mY - baseH * newSY - bb.y * newSY;
        break;
      }
      case 'anchor-bm': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = newW / 2 - baseW * newSX / 2 - bb.x * newSX;
        ny = newH - mY - baseH * newSY - bb.y * newSY;
        break;
      }
      case 'anchor-br': {
        newSX = origSX * scaleRatio; newSY = origSY * scaleRatio;
        nx = newW - mX - baseW * newSX - bb.x * newSX;
        ny = newH - mY - baseH * newSY - bb.y * newSY;
        break;
      }
      case 'fixed': {
        // Keep size, reposition proportionally
        nx = xPct * newW;
        ny = yPct * newH;
        break;
      }
      default: {
        const s3 = scaleRatio;
        newSX = origSX * s3; newSY = origSY * s3;
        nx = xPct * newW; ny = yPct * newH;
      }
    }

    const clamped = clampScale(layer, newSX, newSY);
    const clampedPos = clampLayerPos({ ...layer, data: { ...layer.data, scaleX: clamped.sx, scaleY: clamped.sy } }, nx, ny);

    proposals.push({
      id: layer.id,
      data: { ...layer.data, x: clampedPos.x, y: clampedPos.y, scaleX: clamped.sx, scaleY: clamped.sy }
    });
  });
  return proposals;
}

// Layout presets storage: { '1:1': [...], '9:18': [...], ... }
const layoutPresets = {};

/** Save format layout for a single layer */
function saveCurrentLayerFormatLayout(layer) {
  if (!layer) return;
  const key = getSemanticFormatKey(svgWidth, svgHeight);
  if (!layer.formatLayouts) layer.formatLayouts = {};
  let bb = { x: 0, y: 0, width: svgWidth, height: svgHeight };
  try { const b = layer.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}
  const d = layer.data;
  layer.formatLayouts[key] = {
    x: d.x, y: d.y,
    scaleX: d.scaleX, scaleY: d.scaleY,
    rotation: d.rotation, opacity: d.opacity, crop: d.crop ? {...d.crop} : null,
    xRatio: d.x / svgWidth, yRatio: d.y / svgHeight,
    centerXRatio: (d.x + (bb.x + bb.width / 2) * (d.scaleX||1)) / svgWidth,
    centerYRatio: (d.y + (bb.y + bb.height / 2) * (d.scaleY||1)) / svgHeight,
    widthRatio: (bb.width * (d.scaleX||1)) / svgWidth,
    heightRatio: (bb.height * (d.scaleY||1)) / svgHeight,
    responsiveMode: layer.responsiveMode,
    aspectLocked: getLayerAspectLocked(layer),
    thumbSnapshotTime: getLayerSnapshotTime(layer)
  };
}

/** Save all layers' current layout into a format key */
function saveCurrentFormatLayouts(formatKey) {
  const key = formatKey || getSemanticFormatKey(svgWidth, svgHeight);
  layers.forEach(l => {
    if (!l.formatLayouts) l.formatLayouts = {};
    let bb = { x: 0, y: 0, width: svgWidth, height: svgHeight };
    try { const b = l.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}
    const d = l.data;
    l.formatLayouts[key] = {
      x: d.x, y: d.y,
      scaleX: d.scaleX, scaleY: d.scaleY,
      rotation: d.rotation, opacity: d.opacity, crop: d.crop ? {...d.crop} : null,
      xRatio: d.x / svgWidth, yRatio: d.y / svgHeight,
      centerXRatio: (d.x + (bb.x + bb.width / 2) * (d.scaleX||1)) / svgWidth,
      centerYRatio: (d.y + (bb.y + bb.height / 2) * (d.scaleY||1)) / svgHeight,
      widthRatio: (bb.width * (d.scaleX||1)) / svgWidth,
      heightRatio: (bb.height * (d.scaleY||1)) / svgHeight,
      responsiveMode: l.responsiveMode,
      aspectLocked: getLayerAspectLocked(l),
      thumbSnapshotTime: getLayerSnapshotTime(l)
    };
  });
}

function applyLayerFormatLayout(layer, saved, newW, newH) {
  if (!saved) return;
  layer.data.x = saved.x !== undefined ? saved.x : (saved.xRatio || 0) * newW;
  layer.data.y = saved.y !== undefined ? saved.y : (saved.yRatio || 0) * newH;
  layer.data.scaleX = saved.scaleX !== undefined ? saved.scaleX : (layer.data.scaleX || 1);
  layer.data.scaleY = saved.scaleY !== undefined ? saved.scaleY : (layer.data.scaleY || 1);
  layer.data.rotation = saved.rotation !== undefined ? saved.rotation : (layer.data.rotation || 0);
  layer.data.opacity  = saved.opacity  !== undefined ? saved.opacity  : (layer.data.opacity ?? 1);
  if (Object.hasOwn(saved, 'crop')) layer.data.crop = saved.crop ? {...saved.crop} : null;
  if (saved.responsiveMode) layer.responsiveMode = saved.responsiveMode;
  if (saved.aspectLocked !== undefined) {
    if (!layer.settings) layer.settings = {};
    layer.settings.aspectLocked = Boolean(saved.aspectLocked);
  }
}

// ── Smart format conversion helpers ──
function getLayerBox(layer) {
  let bb = { x: 0, y: 0, width: svgWidth, height: svgHeight };
  try { const b = layer.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}

  const d = layer.data;
  return {
    x: d.x + bb.x * (d.scaleX||1),
    y: d.y + bb.y * (d.scaleY||1),
    w: bb.width  * (d.scaleX||1),
    h: bb.height * (d.scaleY||1),
    bbRaw: bb
  };
}

function captureLayerGeometry(layer, W, H) {
  const bb = getLayerBBox(layer) || { x: 0, y: 0, width: W, height: H };
  const sx = Number(layer.data.scaleX || 1);
  const sy = Number(layer.data.scaleY || 1);
  const x = Number(layer.data.x || 0);
  const y = Number(layer.data.y || 0);

  const box = {
    x: x + bb.x * sx,
    y: y + bb.y * sy,
    w: bb.width * sx,
    h: bb.height * sy,
    cx: x + bb.x * sx + (bb.width * sx) / 2,
    cy: y + bb.y * sy + (bb.height * sy) / 2,
    bb,
    sx,
    sy
  };

  return {
    box,
    centerXRatio: W ? box.cx / W : 0.5,
    centerYRatio: H ? box.cy / H : 0.5,
    widthRatio: W ? box.w / W : 1,
    heightRatio: H ? box.h / H : 1
  };
}

function softlyKeepInsideSafeArea(layer, newW, newH) {
  const box = getLayerBox(layer);
  let nx = layer.data.x, ny = layer.data.y;
  if (box.x < -newW * 0.12) nx = -newW * 0.12;
  if (box.y < -newH * 0.12) ny = -newH * 0.12;
  if (box.x + box.w > newW * 1.12) nx = newW * 1.12 - box.w;
  if (box.y + box.h > newH * 1.12) ny = newH * 1.12 - box.h;
  layer.data.x = nx; layer.data.y = ny;
}

function convertPreserveSizeMoveOnly(layer, oldW, oldH, newW, newH) {
  const before = getLayerBox(layer);
  const centerXRatio = oldW > 0 ? (before.x + before.w / 2) / oldW : 0.5;
  const centerYRatio = oldH > 0 ? (before.y + before.h / 2) / oldH : 0.5;
  const newCX = centerXRatio * newW;
  const newCY = centerYRatio * newH;
  layer.data.x = newCX - before.w / 2;
  layer.data.y = newCY - before.h / 2;
  softlyKeepInsideSafeArea(layer, newW, newH);
}

function convertBackgroundCover(layer, oldW, oldH, newW, newH) {
  let bb = { x: 0, y: 0, width: oldW, height: oldH };
  try { const b = layer.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}
  const baseW = bb.width / (layer.data.scaleX || 1) || 1;
  const baseH = bb.height / (layer.data.scaleY || 1) || 1;
  const s = Math.max(newW / baseW, newH / baseH);
  layer.data.scaleX = s; layer.data.scaleY = s;
  layer.data.x = (newW - baseW * s) / 2 - bb.x * s;
  layer.data.y = (newH - baseH * s) / 2 - bb.y * s;
}

function convertEffectByRole(layer, oldW, oldH, newW, newH) {
  const mode = layer.responsiveMode || defaultResponsiveMode(layer.role || 'Custom');
  let bb = { x: 0, y: 0, width: oldW, height: oldH };
  try { const b = layer.el.getBBox(); if (b.width > 0) bb = b; } catch(e){}
  const baseW = bb.width / (layer.data.scaleX || 1) || 1;
  const baseH = bb.height / (layer.data.scaleY || 1) || 1;
  if (mode === 'fill' || mode === 'screen-space' || mode === 'stretch') {
    layer.data.scaleX = newW / Math.max(baseW, 1);
    layer.data.scaleY = newH / Math.max(baseH, 1);
    layer.data.x = -bb.x * layer.data.scaleX;
    layer.data.y = -bb.y * layer.data.scaleY;
  } else {
    const scaleRatio = Math.min(newW / Math.max(oldW, 1), newH / Math.max(oldH, 1));
    const before = getLayerBox(layer);
    const cxR = oldW > 0 ? (before.x + before.w/2)/oldW : 0.5;
    const cyR = oldH > 0 ? (before.y + before.h/2)/oldH : 0.5;
    const sx = layer.data.scaleX * scaleRatio;
    const sy = layer.data.scaleY * scaleRatio;
    layer.data.scaleX = sx; layer.data.scaleY = sy;
    layer.data.x = cxR * newW - bb.width  * sx / 2;
    layer.data.y = cyR * newH - bb.height * sy / 2;
    softlyKeepInsideSafeArea(layer, newW, newH);
  }
}

function applySmartFormatConversion(layer, oldW, oldH, newW, newH) {
  if (isLogoLike(layer) || isTextLike(layer)) {
    convertPreserveSizeMoveOnly(layer, oldW, oldH, newW, newH);
    return;
  }
  if (isBackgroundLike(layer)) {
    convertBackgroundCover(layer, oldW, oldH, newW, newH);
    return;
  }
  convertEffectByRole(layer, oldW, oldH, newW, newH);
}

/** Apply a proposals array to layers */
function applyLayoutProposals(proposals, newW, newH) {
  proposals.forEach(p => {
    const l = layers.find(x => x.id === p.id); if (!l) return;
    const snap = layerSnapshots[l.id]?.[fmtKey(newW, newH)];
    if (snap) Object.assign(l.data, snap);
    else Object.assign(l.data, p.data);
    commitLayerData(l);
  });
  svgWidth  = newW;
  svgHeight = newH;
  updateCanvasSize();
  renderLayerTree();
  if (selectedLayerId) renderInspector(selectedLayerId);
  updateTransformOverlay();
}

/** Format switching is always direct — no modal */
function showResponsivePreview(newFmt, newW, newH) {
  applyFormatDirect(newFmt, newW, newH);
}

let currentFmtKey = '1:1';

function makeLayerData(overrides = {}) {
  return Object.assign({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 }, overrides);
}

/** Assign default responsive mode based on role */
function assignDefaultResponsiveMode(layer) {
  if (!layer.responsiveMode) {
    layer.responsiveMode = defaultResponsiveMode(layer.role || 'Custom');
  }
}

function commitTimingEdit(layer) {
  normalizeTiming(layer, PROJECT_DURATION);
  applyLayerTiming(layer);
  Timeline.syncNewLayer();
  syncTimingUI(layers, PROJECT_DURATION);
  updateAISelectionDisplay();
  recordHistoryState();
}

function makeLayerTiming(overrides = {}) {
  return normalizeTiming({timing:Object.assign({ startTime: 0, endTime: PROJECT_DURATION, loop: false, delay: 0, placementVersion: 2 }, overrides)}, PROJECT_DURATION);
}

function makeTextProps(overrides = {}) {
  return Object.assign({
    content: 'Text', fontFamily: "'Arial Black', Impact, sans-serif",
    fontSize: 72, fontWeight: '900', color: '#19E6FF',
    textAnchor: 'middle', letterSpacing: 14, opacity: 1,
    gradientEnabled: false, gradientColor1: '#19E6FF', gradientColor2: '#9CFF2E',
    gradientDirection: 'h' // 'h' = horizontal, 'v' = vertical, 'd' = diagonal
  }, overrides);
}

function layerTextElement(layer) {
  if (!layer?.el) return null;
  return layer.el.matches?.('text') ? layer.el : layer.el.querySelector('text');
}

function ensureLayerTextProps(layer) {
  const textEl = layerTextElement(layer);
  if (layer.textProps && textEl) {
    layer.textProps.content = readSvgText(textEl);
    return layer.textProps;
  }
  if (!textEl) return null;
  const computed = getComputedStyle(textEl);
  const content = readSvgText(textEl);
  layer.textProps = makeTextProps({
    content,
    fontFamily: textEl.getAttribute('font-family') || computed.fontFamily,
    fontSize: parseFloat(textEl.getAttribute('font-size') || computed.fontSize) || 72,
    fontWeight: textEl.getAttribute('font-weight') || computed.fontWeight,
    color: layerPaintColor(layer, 'fill'),
    textAnchor: textEl.getAttribute('text-anchor') || computed.textAnchor || 'start',
    letterSpacing: parseFloat(textEl.getAttribute('letter-spacing') || computed.letterSpacing) || 0,
    opacity: parseFloat(textEl.getAttribute('opacity') || computed.opacity) || 1,
  });
  return layer.textProps;
}

/** Assign default role/anchor based on layer name or type heuristics */
function guessLayerRole(layer) {
  const n = (layer.name || '').toLowerCase();
  if (n.includes('background') || n.includes('bg')) return 'Background';
  if (n.includes('logo'))   return 'Logo';
  if (n.includes('title') || n.includes('coming') || n.includes('soon')) return 'Main Title';
  if (n.includes('subtitle') || n.includes('sub')) return 'Subtitle';
  if (n.includes('icon'))   return 'Icon';
  if (n.includes('footer')) return 'Footer';
  if (n.includes('watermark')) return 'Watermark';
  if (n.includes('overlay') || n.includes('scanline') || n.includes('glow') || n.includes('hud') || n.includes('corners')) return 'Overlay';
  if (n.includes('grid') || n.includes('particle') || n.includes('cube') || n.includes('effect')) return 'Effect';
  if (layer.type === 'text') return 'Subtitle';
  return 'Custom';
}

/** Guess best anchor for a given role */
function guessLayerAnchor(role) {
  const map = {
    'Background': 'top-left', 'Decorative Background': 'top-left', 'Effect': 'top-left',
    'Logo': 'top-left', 'Main Title': 'center', 'Subtitle': 'center',
    'Icon': 'top-right', 'Badge': 'top-right', 'Button': 'bottom-center',
    'Footer': 'bottom-center', 'Watermark': 'bottom-right', 'Overlay': 'top-left', 'Custom': 'top-left'
  };
  return map[role] || 'top-left';
}

/** Detect the longest `dur` attribute value in an SVG element tree (seconds) */
function detectSvgDuration(el) {
  return smartSvgDuration(el);
}

function ensureSvgSourceClock(layer) {
  if(layer.type!=='svg'||layer.el.querySelector('svg[data-mf-source-clock]'))return;
  const source=document.createElementNS('http://www.w3.org/2000/svg','svg');
  source.setAttribute('width',svgWidth);source.setAttribute('height',svgHeight);source.setAttribute('viewBox','0 0 '+svgWidth+' '+svgHeight);source.setAttribute('overflow','visible');source.setAttribute('data-mf-source-clock','original');source.setAttribute('data-mf-source-key',layer.id+'-source');
  for(const child of [...layer.el.childNodes])if(!child.hasAttribute?.('data-mf-transition'))source.append(child);
  layer.el.append(source);restoreSourceClocks(source);
}
/** Timing modes change explicit settings, never immutable SMIL source clocks. */
function applyAnimMode(layer) {
  const mode=layer.animMode||'preserve',timing=layer.timing;
  if(mode==='fit') {
    const duration=sourceDurationFor(layer,videoOverlays[layer.id]?.el),{span}=sourceBounds(timing,duration);
    const available=PROJECT_DURATION-timingStart(timing),fitSpan=layer.type==='svg'&&timing.loop&&Number(timing.compositionLoopDuration)>0?Number(timing.compositionLoopDuration):span,required=fitSpan/available;
    if(!(Number.isFinite(required)&&required>=.2&&required<=5)) {
      showToast('Fit unavailable: source duration must be known and required speed must be 0.2×–5×. Current speed retained.',5000);
      layer.animMode='preserve';return false;
    }
    timing.speed=required;timing.endTime=PROJECT_DURATION;timing.mode='fitted';
  } else {
    timing.mode=layer.type==='video'?'baked':'original';
    if(mode==='loop'){timing.loop=true;ensureSvgSourceClock(layer);if(!timing.compositionLoopDuration&&timing.finiteSequenceDuration>0)timing.compositionLoopDuration=timing.finiteSequenceDuration;}
  }
  return true;
}
function offerAdjustedLayerEnd(targets) {
  const items=targets.map(layer=>({layer,end:timingStart(layer.timing)+(adjustedDuration(layer.timing,sourceDurationFor(layer,videoOverlays[layer.id]?.el))??NaN)})).filter(item=>Number.isFinite(item.end)&&!item.layer.timing.loop);
  const beyond=items.filter(item=>item.end>PROJECT_DURATION+.001);
  if(!beyond.length)return;
  showConfirm('Adjusted source duration exceeds the project endpoint. Extend the project to keep the full slowed animation, or explicitly truncate at the current endpoint?',null,[
    {label:'Extend project',action:()=>{const endpoint=Math.max(...beyond.map(item=>item.end));window.setProjectDuration(endpoint);for(const {layer,end} of beyond){layer.timing.endTime=end;applyLayerTiming(layer);}Timeline.syncNewLayer();renderInspector(selectedLayerId);recordHistoryState();}},
    {label:'Truncate layer',action:()=>{for(const {layer} of beyond){layer.timing.endTime=PROJECT_DURATION;applyLayerTiming(layer);}Timeline.syncNewLayer();renderInspector(selectedLayerId);recordHistoryState();}}
  ]);
}
function offerMediaImportTiming(layer) {
  const duration=sourceDurationFor(layer,videoOverlays[layer.id]?.el);
  const finish=()=>{applyLayerTiming(layer);Timeline.syncNewLayer();renderInspector(layer.id);recordHistoryState();};
  if(!(duration>0)){showToast('Source duration unknown — original speed preserved. Fit/Match unavailable until duration is known.',6000);finish();return;}
  showConfirm('Source: '+duration.toFixed(3)+'s. Choose project timing; other layers keep their speeds.',null,[
    {label:'Preserve original speed',action:()=>{layer.animMode='preserve';layer.timing.speed=1;layer.timing.mode=layer.type==='video'?'baked':'original';finish();offerAdjustedLayerEnd([layer]);}},
    {label:'Match project to adjusted media',action:()=>{const end=timingStart(layer.timing)+adjustedDuration(layer.timing,duration);window.setProjectDuration(end);layer.timing.endTime=end;finish();}},
    {label:'Fit media to project',action:()=>{layer.animMode='fit';applyAnimMode(layer);finish();}}
  ]);
}

/**
 * Bind a layer's editor timing to the document timeline. SMIL animations live
 * on the shared SVG clock, so their local begin must include the layer's
 * in-point and delay. Out-points are enforced by the playback visibility
 * pass in Timeline._applyTime().
 */
function applyLayerTiming(layer) {
  if (!layer?.el) return;
  const speedTiming=normalizeTiming(layer,PROJECT_DURATION);
  if(!(Number.isFinite(speedTiming.sourceDuration)&&speedTiming.sourceDuration>0)){const source=layer.type==='video'?sourceDurationFor(layer,videoOverlays[layer.id]?.el):detectSvgDuration(layer.el);if(source>0)speedTiming.sourceDuration=source;}
  svgDoc?.setAttribute('data-mf-project-duration',PROJECT_DURATION);
  layer.el.setAttribute('data-mf-layer-visible',String(layer.visible!==false));
  layer.el.setAttribute('data-mf-layer-name',layer.name || layer.id);
  layer.el.setAttribute('data-mf-animation-mode',layer.animMode || 'preserve');
  layer.el.setAttribute('data-mf-speed',speedRatio(speedTiming));
  layer.el.setAttribute('data-mf-speed-start',speedTiming.startTime);
  layer.el.setAttribute('data-mf-speed-source',Number(speedTiming.trimStart??speedTiming.sourceStart)||0);
  layer.el.setAttribute('data-mf-layer-timing',JSON.stringify(speedTiming));
  layer.el.setAttribute('data-mf-media-trim-start',Number(speedTiming.trimStart)||0);
  syncLayerResourceTiming(svgDoc,layer);
  layer.el.setAttribute('data-mf-layer-timing',JSON.stringify(speedTiming));
  applyTextTimelines(layer, PROJECT_DURATION);
  const textRanges=textTimelineRanges(layer, PROJECT_DURATION);
  applyLayerTransitions(layer, PROJECT_DURATION, textRanges);
  syncLayerPaintEffects(svgDoc,layer,textRanges);
  syncTextTimelines(layer, PROJECT_DURATION);
  if (layer.type === 'video') return;
  const timing = normalizeTiming(layer, PROJECT_DURATION);
  const start = timing.startTime;
  const beginOffset = start - (Number(timing.sourceStart) || 0);

  layer.el.querySelectorAll('animate, animateTransform, animateMotion, animateColor, set').forEach(animation => {
    if(animation.closest('svg[data-mf-source-clock]'))return;
    if (animation.hasAttribute('data-mf-text-timing') || animation.hasAttribute('data-mf-transition') || animation.hasAttribute('data-mf-paint-effect') || animation.hasAttribute('data-mf-transition-muted') || animation.hasAttribute('data-mf-paint-muted')) return;
    retimeAnimation(animation,timing);
  });
  recordHistoryState();
}

function getVideoMediaTime(layer, time) {
  const video = videoOverlays[layer?.id]?.el;
  const mediaDuration = sourceDurationFor(layer,video);
  const timing = normalizeTiming(layer, PROJECT_DURATION);
  const rate = speedRatio(timing);
  if (Math.abs(video.playbackRate - rate) > 0.001) video.playbackRate = rate;
  video.loop=!!timing.loop;
  if('preservesPitch' in video)video.preservesPitch=true;
  return mediaTimeFor(timing,time,mediaDuration);
}

function isLayerActiveAtTime(layer, time) {
  const timing = normalizeTiming(layer, PROJECT_DURATION);
  return time >= timing.startTime && time <= timing.endTime;
}

/* Auto-save current layer format layout on every commit */
function autoSaveLayout(layer) {
  if (!layer) return;
  const key = getSemanticFormatKey(svgWidth, svgHeight);
  if (key === '1:1') {
    layer._formatBase = {
      W: svgWidth,
      H: svgHeight,
      capture: captureLayerGeometry(layer, svgWidth, svgHeight)
    };
  }
  if (!layer.formatLayouts) layer.formatLayouts = {};
  if (!layerSnapshots[layer.id]) layerSnapshots[layer.id] = {};
  layerSnapshots[layer.id][key] = { ...layer.data };
  // Only update formatLayouts if not already persisting via saveCurrentLayerFormatLayout
  if (!layer.formatLayouts[key]) saveCurrentLayerFormatLayout(layer);
  else {
    const d = layer.data;
    layer.formatLayouts[key].x = d.x; layer.formatLayouts[key].y = d.y;
    layer.formatLayouts[key].scaleX = d.scaleX; layer.formatLayouts[key].scaleY = d.scaleY;
    layer.formatLayouts[key].rotation = d.rotation; layer.formatLayouts[key].opacity = d.opacity;
    layer.formatLayouts[key].crop = d.crop ? {...d.crop} : null;
  }
}

/* Apply model → SVG <g> transform + opacity */
function applyDataToG(el, data) {
  if (!el) return;
  const x = Number.isFinite(Number(data.x)) ? Number(data.x) : 0;
  const y = Number.isFinite(Number(data.y)) ? Number(data.y) : 0;
  const rot = Number.isFinite(Number(data.rotation)) ? Number(data.rotation) : 0;
  const sx = Number.isFinite(Number(data.scaleX)) && Number(data.scaleX) > 0 ? Number(data.scaleX) : 1;
  const sy = Number.isFinite(Number(data.scaleY)) && Number(data.scaleY) > 0 ? Number(data.scaleY) : 1;
  const opacity = Number.isFinite(Number(data.opacity)) ? Math.max(0, Math.min(1, Number(data.opacity))) : 1;
  el.setAttribute('transform',
    `translate(${x},${y}) rotate(${rot}) scale(${sx},${sy})`);
  el.setAttribute('opacity', opacity);
  applyCrop(el, data);
}

/* Apply model to an HTML video using the same frame as its SVG bounds. */
function applyDataToVideo(vid, data, frame = { x: 0, y: 0, width: svgWidth, height: svgHeight }, keyCanvas = null) {
  if (!vid) return;
  applyVideoCrop(vid, keyCanvas, data, frame);
  if (layoutVideoInLayer(vid, frame, keyCanvas)) return;
  const x = Number.isFinite(Number(data.x)) ? Number(data.x) : 0;
  const y = Number.isFinite(Number(data.y)) ? Number(data.y) : 0;
  const sx = Number.isFinite(Number(data.scaleX)) && Number(data.scaleX) > 0 ? Number(data.scaleX) : 1;
  const sy = Number.isFinite(Number(data.scaleY)) && Number(data.scaleY) > 0 ? Number(data.scaleY) : 1;
  const rotation = Number.isFinite(Number(data.rotation)) ? Number(data.rotation) : 0;
  const opacity = Number.isFinite(Number(data.opacity)) ? Math.max(0, Math.min(1, Number(data.opacity))) : 1;
  const frameWidth = Math.max(1, frame.width || svgWidth);
  const frameHeight = Math.max(1, frame.height || svgHeight);
  const frameX = Number(frame.x) || 0;
  const frameY = Number(frame.y) || 0;
  vid.style.left = ((frameX + x) / svgWidth * 100) + '%';
  vid.style.top = ((frameY + y) / svgHeight * 100) + '%';
  vid.style.width = (frameWidth / svgWidth * 100) + '%';
  vid.style.height = (frameHeight / svgHeight * 100) + '%';
  vid.style.transform = 'rotate(' + rotation + 'deg) scale(' + sx + ', ' + sy + ')';
  vid.style.transformOrigin = (-frameX / frameWidth * 100) + '% ' + (-frameY / frameHeight * 100) + '%';
  vid.style.opacity = opacity;
  if (keyCanvas) {
    keyCanvas.style.left = vid.style.left;
    keyCanvas.style.top = vid.style.top;
    keyCanvas.style.width = vid.style.width;
    keyCanvas.style.height = vid.style.height;
    keyCanvas.style.transform = vid.style.transform;
    keyCanvas.style.transformOrigin = vid.style.transformOrigin;
    keyCanvas.style.opacity = vid.style.opacity;
  }
}

function releaseImportedMediaUrl(url, layerId) {
  const sharedLayer = layers.some(layer => layer.id !== layerId && layer.mediaUrl === url);
  const sharedVideo = Object.entries(videoOverlays).some(([id, overlay]) => id !== layerId && overlay.url === url);
  if (!sharedLayer && !sharedVideo) URL.revokeObjectURL(url);
}

function createVideoKeyCanvas() {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:none;pointer-events:none;z-index:10;';
  return canvas;
}

function startVideoKeyPreview(layer) {
  const overlay = videoOverlays[layer.id];
  if (!overlay || overlay.chromaRaf || !layer.chromaKey) return;
  let previousTime = -1;
  let previousColor = null;
  let previousTolerance = null;
  const draw = () => {
    if (!layer.chromaKey || !layers.includes(layer)) {
      overlay.chromaRaf = 0;
      return;
    }
    const video = overlay.el;
    const tolerance = layer.chromaTolerance ?? 50;
    if (video.readyState >= 2 && video.style.display !== 'none' && (Math.abs(video.currentTime - previousTime) > 0.001 || previousColor !== layer.chromaKey || previousTolerance !== tolerance)) {
      const frame = layer.mediaFrame || { width: svgWidth, height: svgHeight };
      drawChromaKeyedFrame(video, overlay.canvas, layer.chromaKey, frame.width, frame.height, tolerance);
      previousTime = video.currentTime;
      previousColor = layer.chromaKey;
      previousTolerance = tolerance;
    }
    overlay.chromaRaf = requestAnimationFrame(draw);
  };
  overlay.chromaRaf = requestAnimationFrame(draw);
}

function stopVideoKeyPreview(overlay) {
  if (overlay?.chromaRaf) cancelAnimationFrame(overlay.chromaRaf);
  if (overlay) overlay.chromaRaf = 0;
}

function backgroundColorLabel(color) {
  if (typeof color === 'string' && !color.startsWith('#')) return color.charAt(0).toUpperCase() + color.slice(1);
  if (typeof color === 'string') return color.toUpperCase();
  return 'picked';
}

function applyImageBackgroundRemoval(layer, color) {
  if (!layer?.mediaImage || !color) return;
  const keyedImage = drawChromaKeyedImage(layer.mediaImage, color, layer.chromaTolerance ?? 50);
  if (!keyedImage) { showToast('Could not process this image'); return; }
  layer.chromaKey = color;
  layer.mediaElement.setAttribute('href', keyedImage);
  recordHistoryState();
  showToast(backgroundColorLabel(color) + ' background removed');
  renderInspector(layer.id);
}

function applyLayerBackgroundRemoval(id, color) {
  const layer = layers.find(item => item.id === id);
  if (!layer) return;
  if (layer.type === 'video') toggleVideoBackgroundRemoval(id, color);
  else if (layer.type === 'image') applyImageBackgroundRemoval(layer, color);
}

async function pickBackgroundColor(id) {
  const layer = layers.find(item => item.id === id);
  if (!layer) return;
  if (window.EyeDropper) {
    try {
      const result = await new window.EyeDropper().open();
      applyLayerBackgroundRemoval(id, result.sRGBHex);
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Color picker was unavailable');
    }
    return;
  }
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.value = '#00ff00';
  picker.style.cssText = 'position:fixed;left:-100px;top:-100px';
  picker.oninput = () => applyLayerBackgroundRemoval(id, picker.value);
  picker.onchange = () => picker.remove();
  document.body.appendChild(picker);
  picker.click();
}

function toggleImageBackgroundRemoval(id) {
  const layer = layers.find(item => item.id === id);
  if (!layer) return;
  if (layer.chromaKey) {
    layer.chromaKey = null;
    layer.mediaElement.setAttribute('href', layer.mediaUrl);
    recordHistoryState();
    showToast('Image background restored');
    renderInspector(id);
  } else pickBackgroundColor(id);
}

function toggleVideoBackgroundRemoval(id, forcedColor = null) {
  const layer = layers.find(item => item.id === id);
  const overlay = videoOverlays[id];
  if (!layer || !overlay) return;
  if (layer.chromaKey && !forcedColor) {
    layer.chromaKey = null;
    stopVideoKeyPreview(overlay);
    overlay.canvas.style.display = 'none';
    overlay.el.style.visibility = 'visible';
    showToast('Video background restored');
  } else {
    const color = forcedColor || detectVideoBackground(overlay.el);
    if (!color) {
      showConfirm('Auto detection failed. Choose the video background color to remove:', null, [
        { label: 'Remove Green', action: () => toggleVideoBackgroundRemoval(id, 'green') },
        { label: 'Remove White', action: () => toggleVideoBackgroundRemoval(id, 'white') },
        { label: 'Remove Black', action: () => toggleVideoBackgroundRemoval(id, 'black') },
      ]);
      return;
    }
    layer.chromaKey = color;
    overlay.el.style.visibility = 'hidden';
    overlay.canvas.style.display = layer.el.style.display === 'none' ? 'none' : 'block';
    startVideoKeyPreview(layer);
    showToast(backgroundColorLabel(color) + ' background removed');
  }
  recordHistoryState();
  renderInspector(id);
}

function fitImportedMediaFrame(width, height) {
  if (!(width > 0 && height > 0)) return { x: 0, y: 0, width: svgWidth, height: svgHeight };
  const scale = Math.min(svgWidth / width, svgHeight / height);
  const frameWidth = width * scale;
  const frameHeight = height * scale;
  return {
    x: (svgWidth - frameWidth) / 2,
    y: (svgHeight - frameHeight) / 2,
    width: frameWidth,
    height: frameHeight,
  };
}

/* Commit layer model → DOM */
function commitLayerData(layer) {
  applyDataToG(layer.el, layer.data);
  const ov = videoOverlays[layer.id];
  if (ov) applyDataToVideo(ov.el, layer.data, layer.mediaFrame, ov.canvas);
  if (layer.type === 'text') applyTextProps(layer);
  autoSaveLayout(layer);
  recordHistoryState();
}

/** Update SVG text element from textProps */
function applyTextProps(layer) {
  const tp = layer.textProps;
  if (!tp || !layer.el) return;
  const textEl = layerTextElement(layer);
  if (!textEl) return;
  [['font-family', tp.fontFamily], ['font-size', tp.fontSize], ['font-weight', tp.fontWeight], ['text-anchor', tp.textAnchor], ['letter-spacing', tp.letterSpacing], ['opacity', tp.opacity]].forEach(([name, value]) => {
    textEl.setAttribute(name, value);
    textEl.style.setProperty(name, value);
  });

  // Gradient or solid fill
  if (tp.gradientEnabled) {
    const gradId = 'text-grad-' + layer.id;
    let gradEl = svgDoc ? svgDoc.getElementById(gradId) : null;
    const ns = 'http://www.w3.org/2000/svg';
    if (!gradEl) {
      const defs = svgDoc ? (svgDoc.querySelector('defs') || svgDoc.insertBefore(document.createElementNS(ns,'defs'), svgDoc.firstChild)) : null;
      if (defs) {
        gradEl = document.createElementNS(ns, 'linearGradient');
        gradEl.id = gradId;
        defs.appendChild(gradEl);
      }
    }
    if (gradEl) {
      const dirs = {
        h: {x1:'0%',y1:'0%',x2:'100%',y2:'0%'},
        v: {x1:'0%',y1:'0%',x2:'0%',y2:'100%'},
        d: {x1:'0%',y1:'0%',x2:'100%',y2:'100%'},
      };
      const d = dirs[tp.gradientDirection] || dirs.h;
      gradEl.setAttribute('x1', d.x1); gradEl.setAttribute('y1', d.y1);
      gradEl.setAttribute('x2', d.x2); gradEl.setAttribute('y2', d.y2);
      gradEl.setAttribute('gradientUnits', 'objectBoundingBox');
      gradEl.innerHTML = `<stop offset="0%" stop-color="${tp.gradientColor1}"/><stop offset="100%" stop-color="${tp.gradientColor2}"/>`;
      // Add animated gradient shift if animGradient flag
      if (tp.animGradient) {
        gradEl.innerHTML += `<animateTransform attributeName="gradientTransform" type="translate" values="-1,0;1,0;-1,0" dur="2s" repeatCount="indefinite"/>`;
      }
      textEl.setAttribute('fill', `url(#${gradId})`);
      textEl.style.setProperty('fill', `url(#${gradId})`);
    }
  } else {
    textEl.setAttribute('fill', tp.color);
    textEl.style.setProperty('fill', tp.color);
  }

  writeSvgText(textEl, String(tp.content));
  syncTextEditors(layer.id, tp.content);
  applyLayerPaintSettings(layer);
  recordHistoryState();
}

// Video overlay map: id → { el (HTMLVideoElement), url, file }
const videoOverlays = {};

// ── Format presets ──
// Keep the toolbar and the shared format-conversion module on one source of
// truth.  These are the standard banner exports used by the app.
const FORMATS = STANDARD_FORMATS;
let resolutionControl = null;

/** Format key string */
function fmtKey(w, h) { return `${w}x${h}`; }

/** Smart default responsive mode by role for auto-conversion */
function smartConvertMode(layer) {
  const r = layer.role || 'Custom';
  if (['Background','Decorative Background'].includes(r))  return 'fill';
  if (['Effect','Overlay'].includes(r))                    return 'screen-space';
  if (['Logo','Icon','Badge'].includes(r))                 return 'fit';
  if (['Main Title','Subtitle','Footer','Watermark'].includes(r)) return 'fixed';
  return 'uniform-scale';
}

/** Apply format change directly — hardcoded conversion with validation */
function applyFormatDirect(fmt, newW, newH) {
  const oldW = svgWidth, oldH = svgHeight;
  const oldKey = getSemanticFormatKey(oldW, oldH);
  const newKey = getSemanticFormatKey(newW, newH);
  if (oldW === newW && oldH === newH) return;

  // Persist the exact composition the user is leaving. A layout is always
  // stored in the coordinate system of its own format, so returning to that
  // format can restore it without another conversion pass.
  saveCurrentFormatLayouts(oldKey);
  svgDoc?.removeAttribute('data-mf-resolution-aspect');

  const captures = new Map();
  const groupedLayerIds = new Set(layerGroups.flatMap(group => group.layerIds));
  layers.forEach(layer => {
    const currentCapture = captureLayerGeometry(layer, oldW, oldH);
    // Keep a canonical composition so switching 1:1 → 22:9 → 1:1 does not
    // compound the scale on every hop. The first editable composition is the
    // source of truth for all preset ratios.
    if (!layer._formatBase) {
      layer._formatBase = { W: oldW, H: oldH, capture: currentCapture };
    }
    captures.set(layer.id, layer._formatBase.capture);
  });

  svgWidth = newW; svgHeight = newH;

  let clamped = 0;
  layers.forEach(layer => {
    if (groupedLayerIds.has(layer.id)) return;
    const saved = layer.formatLayouts?.[newKey];
    if (saved && isValidFormatLayout(layer, saved, newW, newH)) {
      applyLayerFormatLayout(layer, saved, newW, newH);
      commitLayerData(layer);
      return;
    }

    const base = layer._formatBase;
    applyHardcodedFormatConversion(
      layer,
      captures.get(layer.id),
      base?.W || oldW,
      base?.H || oldH,
      newW,
      newH
    );

    // Cover/crop is intentional for backgrounds and full-canvas decoration.
    // Only recover foreground layers that ended up completely outside.
    const family = getLayerFamily(layer);
    if (family !== 'background' && family !== 'effect' && family !== 'frame' &&
        !isLayerVisible(layer, newW, newH)) {
      keepLayerVisibleInSafeArea(layer, newW, newH);
      clamped++;
    }
    commitLayerData(layer);
    // The first generated layout becomes the destination format's snapshot.
    // Later switches restore this exact geometry instead of compounding
    // conversions from another aspect ratio.
    saveCurrentLayerFormatLayout(layer);
  });

  layerGroups.forEach(group => {
    const members = getTreeGroupLayers(group);
    if (members.length < 2) return;
    const savedLayouts = members.map(layer => layer.formatLayouts?.[newKey]);
    if (savedLayouts.every((saved, index) => saved && isValidFormatLayout(members[index], saved, newW, newH))) {
      members.forEach((layer, index) => {
        applyLayerFormatLayout(layer, savedLayouts[index], newW, newH);
        commitLayerData(layer);
      });
    } else {
      const modes = new Set(members.map(layer => layer.responsiveMode));
      const mode = modes.size === 1 ? members[0].responsiveMode || 'fit' : 'fit';
      applyCompositeResponsiveMode(members, mode, newW, newH, { invalidateFormats: false });
      members.forEach(saveCurrentLayerFormatLayout);
    }
  });

  updateCanvasSize();
  updateTransformOverlay();
  requestAnimationFrame(() => {
    updateCanvasSize();
    updateTransformOverlay();
  });
  renderLayerTree();
  if (selectedLayerId) renderInspector(selectedLayerId);
  showToast(`Format ${newKey} applied · ${layers.length} layers · ${clamped} clamped`);
}

window.setFormat = function(fmt, btn) {
  const cw = document.getElementById('custom-w');
  const ch = document.getElementById('custom-h');
  const cx = document.querySelector('.custom-x');
  let newW, newH;
  if (fmt === 'custom') {
    cw.classList.add('show'); ch.classList.add('show'); cx.classList.add('show');
    newW = parseInt(cw.value) || 1080;
    newH = parseInt(ch.value) || 1080;
  } else {
    cw.classList.remove('show'); ch.classList.remove('show'); cx.classList.remove('show');
    [newW, newH] = FORMATS[fmt];
  }
  document.querySelectorAll('.fmt-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentFmtKey = fmt;
  if (newW === svgWidth && newH === svgHeight) return;
  applyFormatDirect(fmt, newW, newH);
};

function applyResolutionSize({ width, height }) {
  if (!svgDoc || (width === svgWidth && height === svgHeight)) return;
  const oldW=svgWidth, oldH=svgHeight;
  const factor=Math.min(width,height)/Math.min(oldW,oldH);
  if (!(factor>0)) return;
  const historyWasEnabled=historyEnabled;
  historyEnabled=false;
  try {
    saveCurrentFormatLayouts(getSemanticFormatKey(oldW,oldH));
    if(!svgDoc.hasAttribute('data-mf-resolution-aspect'))svgDoc.setAttribute('data-mf-resolution-aspect',oldW+' '+oldH);
    const root=svgDoc.getElementById('root-wrapper');
    // Preserve any imported shared transform while scaling its translation too.
    if(root?.hasAttribute('transform')) {
      const matrix=root.transform.baseVal.consolidate()?.matrix;
      if(matrix)root.setAttribute('transform','matrix('+[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e*factor,matrix.f*factor].join(' ')+')');
    }
    for(const layer of layers) {
      const baseOpacity=layer.el.style.opacity || layer.el.getAttribute('opacity');
      const enclosed=encloseResolutionArtwork(layer);
      if(enclosed) { layer._formatBase=null; layer.formatLayouts={}; }
      if(layer.type==='video'&&!layer.mediaFrame)layer.mediaFrame={x:0,y:0,width:oldW,height:oldH};
      layer.data=resolutionTransform(layer.data,factor);
      applyDataToG(layer.el,layer.data);
      if(baseOpacity!==null&&baseOpacity!=='')layer.el.setAttribute('opacity',baseOpacity);
      const overlay=videoOverlays[layer.id];
      if(overlay)applyDataToVideo(overlay.el,layer.data,layer.mediaFrame,overlay.canvas);
    }
    svgWidth=width;svgHeight=height;
    document.getElementById('custom-w').value=width;
    document.getElementById('custom-h').value=height;
    layers.forEach(layer=>{layer._formatBase={W:width,H:height,capture:captureLayerGeometry(layer,width,height)};saveCurrentLayerFormatLayout(layer);});
    Timeline.syncNewLayer();
    updateCanvasSize();renderLayerTree();
    if(selectedLayerId)renderInspector(selectedLayerId);
    updateTransformOverlay();
  } finally {historyEnabled=historyWasEnabled;}
  recordHistoryState();
  showToast('Size '+width+' × '+height+' · animation scaled proportionally');
}

window.applyCustomSize = function() {
  const newW = parseInt(document.getElementById('custom-w').value) || 1080;
  const newH = parseInt(document.getElementById('custom-h').value) || 1080;
  if (newW === svgWidth && newH === svgHeight) return;
  currentFmtKey = 'custom';
  applyFormatDirect('custom', newW, newH);
};

window.setProjectDuration = function(val) {
  const dur = parseFloat(val);
  if (!Number.isFinite(dur) || dur < 0.5) return;
  const previousDuration = PROJECT_DURATION, oldTime = Timeline.currentTime;
  PROJECT_DURATION = dur;
  const durationInput = document.getElementById('project-dur');
  if (durationInput) durationInput.value = dur;
  // Project duration is the capture horizon, not a source-rate conversion.
  // Out-points may be clipped by the shorter horizon; never rewrite source
  // clocks, caption words/times, animation durations, speed or media duration.
  layers.forEach(layer => { normalizeTiming(layer, dur); applyLayerTiming(layer); });
  const scrubber=document.getElementById('tl-scrubber');if(scrubber)scrubber.max=dur;
  Timeline.seek(Math.min(oldTime,dur));Timeline.syncNewLayer();
  updateCanvasSize();recordHistoryState();renderLayerTree();
  if (selectedLayerId) renderInspector(selectedLayerId);
  showToast('Project duration: '+dur+'s · source speeds unchanged'+(dur<previousDuration?' · out-points clipped':''));
};

function updateCanvasSize() {
  const area = document.getElementById('viewer-area');
  const wrap = document.getElementById('canvas-wrap');
  const aw = area.clientWidth  - 40;
  const ah = area.clientHeight - 50;
  const scale = Math.min(aw / svgWidth, ah / svgHeight, 1);
  const dw = Math.round(svgWidth  * scale);
  const dh = Math.round(svgHeight * scale);
  wrap.style.width  = dw + 'px';
  wrap.style.height = dh + 'px';
  requestAnimationFrame(updateTransformOverlay);
  document.getElementById('canvas-label').textContent = `${svgWidth} × ${svgHeight}`;
  if (svgDoc) {
    svgDoc.setAttribute('width', '100%');
    svgDoc.setAttribute('height', '100%');
    svgDoc.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    const clipR = svgDoc.querySelector('#clip-canvas rect');
    if (clipR) { clipR.setAttribute('width', svgWidth); clipR.setAttribute('height', svgHeight); }
  }
  repositionVideoOverlays();
  resolutionControl?.sync();
}

// ── Smart Auto-Layout: reposition/scale elements per format ──
function autoLayout() {
  if (!svgDoc) return;
  const W = svgWidth, H = svgHeight;
  const cx = W / 2;
  // Scale factor relative to base 1024x1024
  const sf = Math.min(W / 1024, H / 1024);

  // Background rect — always fill canvas
  svgDoc.querySelectorAll('#background rect').forEach(r => {
    r.setAttribute('width', W); r.setAttribute('height', H);
  });

  // Clip canvas
  const clipR = svgDoc.querySelector('#clip-canvas rect');
  if (clipR) { clipR.setAttribute('width', W); clipR.setAttribute('height', H); }

  // Root wrapper clip
  const rw = svgDoc.getElementById('root-wrapper');
  if (rw) rw.setAttribute('clip-path', 'url(#clip-canvas)');

  // Scanline overlay
  const sl = svgDoc.getElementById('scanline');
  if (sl) sl.setAttribute('width', W - 80);

  // HUD borders
  const hudBorders = [
    { id: null, selector: '#hud > rect[y="40"][height="2"]',        attr: 'width', val: W - 80 },
    { id: null, selector: '#hud > rect[y="982"][height="2"]',       attr: 'y',     val: H - 42 },
    { id: null, selector: '#hud > rect[y="982"][height="2"]',       attr: 'width', val: W - 80 },
    { id: null, selector: '#hud > rect[x="982"][width="2"]',        attr: 'x',     val: W - 42 },
    { id: null, selector: '#hud > rect[x="982"][width="2"]',        attr: 'height',val: H - 80 },
    { id: null, selector: '#hud > rect[y="40"][x="40"][height="2"]',attr: 'width', val: W - 80 },
  ];
  // Simpler: update HUD border animations via direct attribute
  svgDoc.querySelectorAll('#hud > rect').forEach(r => {
    const x = parseFloat(r.getAttribute('x')||0), y = parseFloat(r.getAttribute('y')||0);
    const w2 = parseFloat(r.getAttribute('width')||0), h2 = parseFloat(r.getAttribute('height')||0);
    // Bottom border
    if (y > 900 && h2 <= 2) r.setAttribute('y', H - 42);
    // Right border x
    if (x > 900 && w2 <= 2) r.setAttribute('x', W - 42);
    // Bottom strip
    if (y > 900 && h2 > 10) { r.setAttribute('y', H - 94); r.setAttribute('width', W - 80); }
    // Top strip width
    if (y === 40 && h2 === 52) r.setAttribute('width', W - 80);
    if (y === 92 && h2 === 1)  r.setAttribute('width', W - 80);
    // Bottom strip top line
    if (y > 900 && h2 === 1)   { r.setAttribute('y', H - 94); r.setAttribute('width', W - 80); }
  });

  // ── Scale text fonts proportionally ──
  const appText = svgDoc.getElementById('app-name-text');
  if (appText) appText.setAttribute('font-size', Math.round(38 * sf));
  const titleComing2 = svgDoc.getElementById('title-coming');
  if (titleComing2) titleComing2.setAttribute('font-size', Math.round(112 * sf));
  const titleSoon2 = svgDoc.getElementById('title-soon');
  if (titleSoon2) titleSoon2.setAttribute('font-size', Math.round(112 * sf));
  const subText2 = svgDoc.getElementById('subtitle-text');
  if (subText2) subText2.setAttribute('font-size', Math.round(22 * sf));
  // Scale HUD border offsets
  const edgeBase = Math.round(40 * sf);
  svgDoc.querySelectorAll('#hud > rect').forEach(r => {
    const x = parseFloat(r.getAttribute('x')||0), y = parseFloat(r.getAttribute('y')||0);
    const w2 = parseFloat(r.getAttribute('width')||0), h2 = parseFloat(r.getAttribute('height')||0);
    if (y < 5 && x > 30 && h2 <= 2) { r.setAttribute('y', edgeBase); r.setAttribute('x', edgeBase); }
    if (y < 5 && x < 10 && h2 <= 2) { r.setAttribute('y', edgeBase); r.setAttribute('x', edgeBase); }
  });

  // Logo: center horizontally, top area
  const logoG = svgDoc.getElementById('logo-embed');
  if (logoG) {
    const logoSvg = logoG.querySelector('svg');
    const logoImg = logoG.querySelector('image');
    const logoW = 220, logoH = 110;
    const logoX = Math.round(cx - logoW / 2);
    const logoY = Math.round(H * 0.06);
    if (logoSvg) { logoSvg.setAttribute('x', logoX); logoSvg.setAttribute('y', logoY); logoSvg.setAttribute('width', logoW); logoSvg.setAttribute('height', logoH); }
    if (logoImg) { logoImg.setAttribute('x', logoX); logoImg.setAttribute('y', logoY); logoImg.setAttribute('width', logoW); logoImg.setAttribute('height', logoH); }
  }

  // App name: center, below logo
  const appNameGroup = svgDoc.getElementById('app-name-group');
  if (appNameGroup) {
    const appText = svgDoc.getElementById('app-name-text');
    const appY = Math.round(H * 0.28);
    if (appText) { appText.setAttribute('x', cx); appText.setAttribute('y', appY); }
    // Decorative lines
    appNameGroup.querySelectorAll('line').forEach((l, i) => {
      l.setAttribute('x1', cx - 200); l.setAttribute('x2', cx + 200);
      l.setAttribute('y1', i === 0 ? appY - 10 : appY + 6);
      l.setAttribute('y2', i === 0 ? appY - 10 : appY + 6);
    });
  }

  // Title COMING/SOON: vertically centered in lower half
  const titleComing = svgDoc.getElementById('title-coming');
  const titleSoon   = svgDoc.getElementById('title-soon');
  if (titleComing) { titleComing.setAttribute('x', cx); titleComing.setAttribute('y', Math.round(H * 0.60)); }
  if (titleSoon)   { titleSoon.setAttribute('x', cx);   titleSoon.setAttribute('y', Math.round(H * 0.70)); }

  // Subtitle: below title
  const subG = svgDoc.getElementById('subtitle');
  if (subG) {
    const subText = subG.querySelector('#subtitle-text');
    const subY = Math.round(H * 0.78);
    if (subText) { subText.setAttribute('x', cx); subText.setAttribute('y', subY); }
    subG.querySelectorAll('line').forEach((l, i) => {
      l.setAttribute('x1', cx - 200); l.setAttribute('x2', cx + 200);
      const ly = subY - 28 + i * 3 + (i > 1 ? subY - (H*0.78 - 28) + 38 : 0);
      l.setAttribute('y1', subY - 6 + i * 3); l.setAttribute('y2', subY - 6 + i * 3);
    });
  }

  // Progress bar: near bottom center
  const progG = svgDoc.getElementById('progress');
  if (progG) {
    const barW = Math.min(400, W - 200);
    const barX = Math.round(cx - barW / 2);
    const barY = Math.round(H * 0.92);
    const lbl  = progG.querySelector('text');
    if (lbl) { lbl.setAttribute('x', cx); lbl.setAttribute('y', barY - 10); }
    progG.querySelectorAll('rect').forEach(r => {
      r.setAttribute('x', barX); r.setAttribute('y', barY);
      if (parseFloat(r.getAttribute('width')) >= 100 || r.getAttribute('fill') === '#0F1F34') {
        r.setAttribute('width', barW);
      }
    });
  }

  // Status panel: lower-left
  const statG = svgDoc.getElementById('status');
  if (statG) {
    const statY = Math.round(H * 0.83);
    const statPanel = statG.querySelector('rect');
    if (statPanel) { statPanel.setAttribute('y', statY); }
    statG.querySelectorAll('text').forEach(t => {
      const curY = parseFloat(t.getAttribute('y') || 0);
      if (curY < 900) t.setAttribute('y', statY + 18);
      else t.setAttribute('y', statY + 38);
    });
  }

  // Corners: reposition to canvas edges
  const cornersG = svgDoc.getElementById('corners');
  if (cornersG) {
    const uses = cornersG.querySelectorAll('use');
    const edgeOff = 40, sz = 60;
    if (uses[0]) { uses[0].setAttribute('x', edgeOff); uses[0].setAttribute('y', edgeOff); }
    if (uses[1]) { uses[1].setAttribute('x', W - edgeOff - sz); uses[1].setAttribute('y', edgeOff); }
    if (uses[2]) { uses[2].setAttribute('x', edgeOff); uses[2].setAttribute('y', H - edgeOff - sz); }
    if (uses[3]) { uses[3].setAttribute('x', W - edgeOff - sz); uses[3].setAttribute('y', H - edgeOff - sz); }
  }

  // Grid: scale vanishing point
  const gridG = svgDoc.getElementById('grid');
  if (gridG) {
    gridG.querySelectorAll('line').forEach(l => {
      const x1 = parseFloat(l.getAttribute('x1')), x2 = parseFloat(l.getAttribute('x2'));
      if (Math.abs(x1 - x2) < 1) {
        // vertical/converging — recenter
        if (x1 > 400 && x1 < 600) l.setAttribute('x1', cx);
        if (x2 > 400 && x2 < 600) l.setAttribute('x2', cx);
      }
      // Extend horizontals to canvas width
      if (Math.abs(parseFloat(l.getAttribute('y1')) - parseFloat(l.getAttribute('y2'))) < 1) {
        if (parseFloat(l.getAttribute('x1')) < 100) l.setAttribute('x1', 0);
        if (parseFloat(l.getAttribute('x2')) > 900) l.setAttribute('x2', W);
      }
    });
  }
}

function escapeXml(s) {
  return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Initialize empty SVG canvas ──
let artworkObserver = null;

function initCanvas() {
  clearTextSelection();
  const container = document.getElementById('svg-container');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('xmlns', ns);
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  // defs
  const defs = document.createElementNS(ns, 'defs');
  const clip = document.createElementNS(ns, 'clipPath');
  clip.id = 'clip-canvas';
  const cr = document.createElementNS(ns, 'rect');
  cr.setAttribute('x','0'); cr.setAttribute('y','0');
  cr.setAttribute('width', svgWidth); cr.setAttribute('height', svgHeight);
  clip.appendChild(cr);
  defs.appendChild(clip);
  svg.appendChild(defs);
  // root wrapper
  const rw = document.createElementNS(ns, 'g');
  rw.id = 'root-wrapper';
  rw.setAttribute('clip-path', 'url(#clip-canvas)');
  svg.appendChild(rw);
  container.innerHTML = '';
  container.appendChild(svg);
  svgDoc = svg;
  artworkObserver?.disconnect();
  artworkObserver = observeArtwork(svg, () => {
    if (historyEnabled && !restoringHistory) recordHistoryState();
    window.dispatchEvent(new Event('artwork:changed'));
  });
  layers = [];
  layerGroups = [];
  collapsedLayerGroups.clear();
  selectedLayerId = null;
  selectedLayerIds.clear();
  selectionAnchorId = null;
}

/**
 * Import an SVG document or a serialized SVG fragment as a layer.
 *
 * Library assets are serialized from the layer's <g> element, so they are
 * often fragments rather than complete <svg> documents. Keep both formats
 * on the same import path so drag/drop and the Add to canvas action behave
 * identically.
 */
function importSvgAsLayer(svgText, name, animMode) {
  animMode = animMode || 'preserve';
  if (!svgText || typeof svgText !== 'string') return null;
  // Original / Preserve keeps native CSS, nested viewports and authored clocks.
  const parser = new DOMParser();
  const parsed = parser.parseFromString(svgText, 'image/svg+xml');
  const sourceRoot = parsed.documentElement;
  if (!sourceRoot || sourceRoot.tagName.toLowerCase() === 'parsererror') return null;
  const isSvgDocument = sourceRoot.tagName.toLowerCase() === 'svg';
  if(isSvgDocument)preserveSvgSource(sourceRoot,svgText);
  // A serialized library layer can be a <g>, <text>, <rect>, etc. It may
  // also contain an inner <svg> produced by the normal SVG importer.
  const sourceSvg = isSvgDocument
    ? sourceRoot
    : sourceRoot.querySelector?.('svg');

  const id = 'layer-svg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  namespaceImportedIds(sourceRoot, id);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.id = id;
  if(sourceRoot.hasAttribute('data-mf-source-clock'))isolateOriginalSvgHost(g);

  // Keep source definitions in their original viewport and inheritance scope.

  // Wrap in inner <svg> to preserve viewBox / coordinate system
  const sourceWidth = Number.parseFloat(sourceSvg?.getAttribute('width')) || svgWidth;
  const sourceHeight = Number.parseFloat(sourceSvg?.getAttribute('height')) || svgHeight;
  const vb = sourceSvg?.getAttribute('viewBox') || `0 0 ${sourceWidth} ${sourceHeight}`;
  const parts = vb.trim().split(/[\s,]+/).map(Number);
  const vw = parts[2] || svgWidth, vh = parts[3] || svgHeight;
  const innerSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  innerSvg.setAttribute('x', '0'); innerSvg.setAttribute('y', '0');
  innerSvg.setAttribute('width', svgWidth); innerSvg.setAttribute('height', svgHeight);
  innerSvg.setAttribute('viewBox', vb);
  innerSvg.setAttribute('preserveAspectRatio', sourceRoot.getAttribute('preserveAspectRatio') || 'xMidYMid meet');
  innerSvg.setAttribute('overflow', sourceRoot.getAttribute('overflow') || 'visible');
  if(sourceRoot.id)innerSvg.id=sourceRoot.id;
  if (isSvgDocument) {
    Array.from(sourceRoot.attributes).forEach(attribute => {
      if (/^xmlns(?::|$)/.test(attribute.name) || ['id', 'width', 'height', 'viewBox', 'x', 'y'].includes(attribute.name)) return;
      try {
        if (attribute.namespaceURI) innerSvg.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
        else innerSvg.setAttribute(attribute.name, attribute.value);
      } catch (error) {
        showToast('✕ SVG attribute could not be preserved: '+attribute.name+' — '+error.message);
        throw error;
      }
    });
    Array.from(sourceRoot.children).forEach(ch => {
      innerSvg.appendChild(document.importNode(ch, true));
    });
  } else {
    // Keep the fragment's root element and its attributes (especially a
    // serialized layer transform) instead of dropping them and importing
    // only its children.
    innerSvg.appendChild(document.importNode(sourceRoot, true));
  }
  g.appendChild(innerSvg);
  const importedTimingRoot=isSvgDocument?innerSvg:innerSvg.firstElementChild;
  if(sourceRoot.hasAttribute('data-mf-transitions')) {
    g.setAttribute('data-mf-transitions',sourceRoot.getAttribute('data-mf-transitions'));
    importedTimingRoot?.removeAttribute('data-mf-transitions');
    Array.from(importedTimingRoot?.children||[]).filter(n=>n.hasAttribute('data-mf-transition')).forEach(n=>n.remove());
  }

  const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
  rootWrapper.appendChild(g);

  const detected = detectSvgDuration(sourceRoot);
  const layer = {
    id, name: nextLayerName(name || 'SVG Layer', layers), type: 'svg',
    visible: true, locked: false, el: g,
    data: makeLayerData(),
    timing: makeLayerTiming(),
    animMode,
    svgDuration: detected,
    role: null, anchor: null, marginXPct: 0.05, marginYPct: 0.04, responsive: true
  };
  const r = guessLayerRole(layer);
  layer.role   = r;
  layer.anchor = guessLayerAnchor(r);
  layer.responsiveMode = defaultResponsiveMode(r);
  layers.push(layer);
  // Restore the source contract BEFORE detection, fitting or normalization.
  let savedTiming=null;
  try { savedTiming=JSON.parse(sourceRoot.getAttribute('data-mf-layer-timing')||'null'); } catch {}
  if(savedTiming&&Number.isFinite(savedTiming.startTime)&&Number.isFinite(savedTiming.endTime)) {
    layer.timing={...savedTiming};layer.animMode=savedTiming.mode==='fitted'?'fit':'preserve';
    const canonical=!!g.querySelector('[data-mf-original-begin],[data-mf-speed-dur]');
    layer.timing.sourceStart=Number.isFinite(savedTiming.sourceStart)?savedTiming.sourceStart:(canonical?0:savedTiming.startTime);
  } else {
    layer.timing=g.querySelector('svg[data-mf-source-clock]')?makeLayerTiming({sourceStart:0,trimStart:0}):detectLayerTiming(g,PROJECT_DURATION);
    const analysis=analyzeSvgTiming(g);
    layer.timing.sourceDuration=analysis.sourceDuration;layer.timing.finiteSequenceDuration=analysis.finiteSequenceDuration;layer.timing.sourceAnimationPeriods=analysis.periods;layer.timing.sourceDurationKind=analysis.sourceDuration?'finite':analysis.hasInfinite?'indefinite':'unknown';
    layer.timing.speed=1;layer.timing.mode='original';
    if(animMode==='match') {
      const span=adjustedDuration(layer.timing,detected);
      if(span!==null){window.setProjectDuration(timingStart(layer.timing)+span);layer.timing.endTime=PROJECT_DURATION;}
      layer.animMode='preserve';
    } else applyAnimMode(layer);
  }
  // A portable layer has one active host clock; saved inner clocks are reference only.
  g.querySelectorAll('[data-mf-speed]').forEach(node=>{for(const key of ['data-mf-speed','data-mf-speed-start','data-mf-speed-source'])node.removeAttribute(key);});
  g.querySelectorAll('[data-mf-layer-timing]').forEach(node=>node.removeAttribute('data-mf-layer-timing'));
  layer.timing.sourceDuration??=detected||null;
  applyLayerTiming(layer);
  if(savedTiming&&savedTiming.endTime>PROJECT_DURATION) {
    const restored={...savedTiming};
    queueMicrotask(()=>{if(!layers.includes(layer))return;showConfirm('This layer was saved with an endpoint of '+restored.endTime.toFixed(3)+'s, beyond the current project. Extend to restore its saved range, or explicitly truncate?',null,[
      {label:'Extend and restore',action:()=>{window.setProjectDuration(restored.endTime);layer.timing={...restored};Timeline.syncNewLayer();renderInspector(layer.id);recordHistoryState();}},
      {label:'Keep truncated',action:()=>{commitTimingEdit(layer);}}
    ]);});
  } else if(!savedTiming&&animMode==='preserve')queueMicrotask(()=>{if(layers.includes(layer))offerAdjustedLayerEnd([layer]);});
  return layer;
}

/** Create a Text layer */
function createTextLayer(textProps) {
  const id = 'layer-text-' + Date.now().toString(36);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.id = id;
  const tp = makeTextProps(textProps || {});
  const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  textEl.setAttribute('x', svgWidth / 2);
  textEl.setAttribute('y', svgHeight / 2);
  textEl.setAttribute('font-family', tp.fontFamily);
  textEl.setAttribute('font-size', tp.fontSize);
  textEl.setAttribute('font-weight', tp.fontWeight);
  textEl.setAttribute('fill', tp.color);
  textEl.setAttribute('text-anchor', tp.textAnchor);
  textEl.setAttribute('letter-spacing', tp.letterSpacing);
  textEl.textContent = tp.content;
  g.appendChild(textEl);
  const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
  rootWrapper.appendChild(g);
  const layer = {
    id, name: nextLayerName('Text Layer', layers), type: 'text',
    visible: true, locked: false, el: g,
    data: makeLayerData(),
    timing: makeLayerTiming(),
    animMode: 'preserve',
    svgDuration: 0,
    textProps: tp,
    role: 'Subtitle', anchor: 'center', marginXPct: 0.05, marginYPct: 0.04, responsive: true,
    responsiveMode: 'anchor-c'
  };
  layers.push(layer);
  if (String(tp.content).includes('\n')) applyTextProps(layer);
  return layer;
}

// ── Project Tree: drag state ──
let ptDrag = null;
let contextGroupId = null;

function selectLayerGroup(group) {
  clearTextSelection();
  editingTextLayerId = null;
  const members = layers.filter(layer => group.layerIds.includes(layer.id));
  selectedLayerIds = new Set(members.map(layer => layer.id));
  selectedLayerId = members.at(-1)?.id || null;
  selectionAnchorId = selectedLayerId;
  renderLayerTree(); renderGroupInspector(group); updateTransformOverlay();
}

function groupExportTarget(group) {
  const bounds = groupBounds(getTreeGroupLayers(group), svgDoc);
  return { id:group.id, name:group.name, type:getTreeGroupLayers(group).some(l=>l.type==='video')?'video':'svg', data:{crop:bounds}, el:{ getBBox:()=>bounds, getCTM:()=>svgDoc.getCTM() } };
}

function renameTreeGroup(group) {
  const current = layerGroups.find(item => item.id === group?.id);
  if (!current) return;
  selectLayerGroup(current);
  const input = document.querySelector('#inspector-content #group-name');
  input?.focus({preventScroll:true}); input?.select();
}

function renderGroupInspector(group) {
  const empty = document.getElementById('inspector-empty'), content = document.getElementById('inspector-content');
  empty.style.display = 'none'; content.style.display = ''; content.replaceChildren();
  const input = document.createElement('input'); input.id = 'group-name'; input.className = 'iinp'; input.value = group.name;
  input.setAttribute('aria-label', 'Group name'); input.style.width = '100%';
  input.onchange = () => {
    const current = layerGroups.find(item => item.id === group.id);
    if (!current) return;
    current.name = input.value.trim() || current.name;
    // Do not replace the clicked tree button or reopen a stale inspector on blur.
    for (const row of document.querySelectorAll('.pt-group-wrap')) {
      if (row.dataset.groupId === current.id) {
        const label = row.querySelector('.pt-group-head strong');
        if (label) label.textContent = current.name;
      }
    }
    for (const row of document.querySelectorAll('.export-control')) row.syncName?.();
    recordHistoryState();
  };
  input.onkeydown = event => { if (event.key === 'Enter') input.blur(); };
  content.append(input);
  content.append(createExportControl({ layer:true, target:groupExportTarget(group), svg:svgDoc, getName:()=>group.name, onSave:(format,settings)=>saveInFormat(format,group.id,settings) }));
  for (const [label,run] of [['⊕ Add group to Library',()=>libAddFromLayerId(group.id)],['⊟ Ungroup',()=>ungroupLayers(group.id)]]) {
    const button = document.createElement('button'); button.className = 'insp-apply-btn'; button.textContent = label; button.onclick = run; content.append(button);
  }
}

async function saveGroupToLibrary(group) {
  const members = getTreeGroupLayers(group);
  if (members.some(l=>l.type==='video')) { showToast('⚠ Video groups need an editable Project ZIP to retain their source media.'); return {success:false}; }
  try {
    const svgContent = serializeArtwork(groupArtwork(svgDoc,members,group.name)); validateLibrarySvg(svgContent);
    const groupMembers = await Promise.all(members.map(async layer => ({name:layer.name, role:layer.role, locked:layer.locked, responsiveMode:layer.responsiveMode, svgContent:(await prepareLibraryAsset({svgContent:serializeArtwork(snapshotLayerSvg(svgDoc,layer,{width:svgWidth,height:svgHeight}))})).svgContent, memberState:group.memberState?.[layer.id] || {}})));
    const payload = {name:group.name, category:'Groups', sourceLayerId:group.id, sourceProject:getProjectName(), svgContent, thumbSvg:libGenerateThumb(svgContent,120,120), duration:PROJECT_DURATION, animType:members.some(l=>l.svgDuration>0)?'SMIL':'static', groupMembers, dateModified:new Date().toISOString()};
    const existing = libraryAssets.find(a=>a.sourceLayerId===group.id);
    return existing ? await libUpdate(existing.id,{...payload,version:(existing.version||1)+1}) : await libCreate({...payload,version:1});
  } catch(error) { showToast('✕ Group transfer failed: '+error.message); return {success:false,error:error.message}; }
}

function restoreLibraryGroup(asset) {
  const created = [];
  try {
    asset.groupMembers.forEach(member=>validateLibrarySvg(member.svgContent));
    for (const member of asset.groupMembers) {
      const layer = importSvgAsLayer(member.svgContent,member.name,'preserve');
      if (!layer) throw new Error('Could not restore '+member.name);
      created.push(layer); layer.role = member.role || 'Custom'; layer.locked = !!member.locked;
      layer.responsiveMode = member.responsiveMode || 'fit'; layer.libraryAssetId = asset.id;
    }
    const group = makeLayerGroup(created.map(l=>l.id),asset.name);
    created.forEach((layer,index)=> { group.memberState[layer.id] = structuredClone(asset.groupMembers[index].memberState || {}); });
    Timeline.syncNewLayer(); renderLayerTree(); renderGroupInspector(group);
    showToast('✓ Group restored · children remain available to Ungroup');
  } catch(error) {
    created.forEach(layer=>layer.el.remove()); layers = layers.filter(l=>!created.includes(l)); renderLayerTree(); showToast('✕ '+error.message);
  }
}

function disableAutoSortForManualOrder() {
  autoSortEnabled = false;
  const button = document.getElementById('auto-sort-btn');
  if (button) { button.textContent = '↕ Sort: Off'; button.style.opacity = '0.45'; }
}

function syncLayerDomOrder() {
  const root = svgDoc?.getElementById('root-wrapper') || svgDoc;
  if (root) layers.forEach(layer => root.appendChild(layer.el));
}

function moveTreeSelection(direction, groupId = null) {
  const ids = groupId
    ? new Set(layerGroups.find(group => group.id === groupId)?.layerIds || [])
    : new Set(getSelectedLayers().map(layer => layer.id));
  if (!ids.size) return;
  disableAutoSortForManualOrder();
  const selected = layers.filter(layer => ids.has(layer.id));
  const rest = layers.filter(layer => !ids.has(layer.id));
  const firstIndex = Math.min(...layers.map((layer, index) => ids.has(layer.id) ? index : Infinity));
  const insertAt = Math.max(0, Math.min(rest.length, firstIndex + (direction > 0 ? 1 : -1)));
  rest.splice(insertAt, 0, ...selected);
  layers = rest;
  syncLayerDomOrder(); renderLayerTree();
}

function resetGroupMemberLayout(layer, responsiveMode) {
  if (!layer) return;
  const key = getSemanticFormatKey(svgWidth, svgHeight);
  const current = layer.formatLayouts?.[key];
  layer.responsiveMode = responsiveMode || 'fit';
  layer.formatLayouts = current ? { [key]: current } : {};
  layer._formatBase = { W: svgWidth, H: svgHeight, capture: captureLayerGeometry(layer, svgWidth, svgHeight) };
  saveCurrentLayerFormatLayout(layer);
}

function dissolveLayerGroup(group, remainingIds = group.layerIds) {
  remainingIds.forEach(id => {
    const layer = layers.find(item => item.id === id);
    resetGroupMemberLayout(layer, group.memberState?.[id]?.responsiveMode || 'fit');
  });
}

function makeLayerGroup(memberIds, name) {
  if (memberIds.length < 2) return null;
  const members = new Set(memberIds);
  const previousState = new Map();
  layerGroups.forEach(group => group.layerIds.forEach(id => {
    if (members.has(id)) previousState.set(id, group.memberState?.[id] || {});
  }));
  const ordered = layers.filter(layer => members.has(layer.id)).map(layer => layer.id);
  if (ordered.length < 2) return null;
  layerGroups = layerGroups.map(group => ({ ...group, layerIds: group.layerIds.filter(id => !members.has(id)), memberState: Object.fromEntries(Object.entries(group.memberState || {}).filter(([id]) => !members.has(id))) })).filter(group => group.layerIds.length > 1);
  const memberState = {};
  ordered.forEach(id => {
    const layer = layers.find(item => item.id === id);
    memberState[id] = previousState.get(id) || { responsiveMode: layer.responsiveMode || getDefaultModeForLayer(layer) };
    resetGroupMemberLayout(layer, 'fit');
  });
  const group = { id: 'group-' + Date.now().toString(36), name: name || automaticGroupName(layers.filter(layer => members.has(layer.id)), layerGroups), layerIds: ordered, memberState };
  layerGroups.push(group);
  collapsedLayerGroups.add(group.id);
  disableAutoSortForManualOrder();
  selectLayerGroup(group);
  return group;
}

function ungroupLayers(groupId) {
  const group = layerGroups.find(item => item.id === groupId);
  if (group) dissolveLayerGroup(group);
  layerGroups = layerGroups.filter(item => item.id !== groupId);
  collapsedLayerGroups.delete(groupId);
  renderLayerTree(); renderInspector(selectedLayerId);
}

function removeLayerFromGroups(layerId) {
  const next = [];
  layerGroups.forEach(group => {
    if (!group.layerIds.includes(layerId)) { next.push(group); return; }
    const remaining = group.layerIds.filter(id => id !== layerId);
    const memberState = Object.fromEntries(Object.entries(group.memberState || {}).filter(([id]) => id !== layerId));
    if (remaining.length > 1) next.push({ ...group, layerIds: remaining, memberState });
    else {
      if (remaining.length) dissolveLayerGroup({ ...group, memberState }, remaining);
      collapsedLayerGroups.delete(group.id);
    }
  });
  layerGroups = next;
}

function copySelectedLayers() {
  const selected = getSelectedLayers();
  if (!selected.length) return showToast('Select layers to copy');
  internalLayerClipboard = selected.map(layer => layer.id);
  const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  wrapper.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  selected.forEach(layer => wrapper.appendChild(layer.el.cloneNode(true)));
  const svgText = serializeArtwork(wrapper);
  navigator.clipboard?.writeText(svgText)?.catch(() => {});
  showToast(`${selected.length} layer${selected.length === 1 ? '' : 's'} copied`);
}

function pasteSelectedLayers() {
  const sources = internalLayerClipboard.map(id => layers.find(layer => layer.id === id)).filter(Boolean);
  if (!sources.length) return showToast('No copied layers available');
  const sourceIds = new Set(sources.map(layer => layer.id));
  const sourceGroup = layerGroups.find(group => group.layerIds.length === sourceIds.size && group.layerIds.every(id => sourceIds.has(id)));
  const duplicates = sources.map(source => duplicateLayer(source.id, { select: false, quiet: true })).filter(Boolean);
  duplicates.forEach(layer => { layer.data.x += 20; layer.data.y += 20; commitLayerData(layer); });
  selectedLayerIds = new Set(duplicates.map(layer => layer.id));
  selectedLayerId = duplicates.at(-1)?.id || null;
  selectionAnchorId = selectedLayerId;
  if (sourceGroup && duplicates.length > 1) makeLayerGroup(duplicates.map(layer => layer.id), nextLayerName(sourceGroup.name, layerGroups, true));
  renderLayerTree(); renderInspector(selectedLayerId); updateTransformOverlay();
  showToast(`${duplicates.length} layer${duplicates.length === 1 ? '' : 's'} pasted`);
}

async function pasteFromSystemClipboard() {
  try {
    if (navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const svgType = item.types.find(type => type === 'image/svg+xml');
        const imageType = item.types.find(type => type.startsWith('image/'));
        if (svgType) {
          const text = await (await item.getType(svgType)).text();
          const layer = importSvgAsLayer(text, 'Clipboard SVG', 'preserve');
          if (layer) { selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('SVG pasted from clipboard'); }
        }
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
          const file = new File([blob], `clipboard.${ext}`, { type: imageType });
          window.importLayerFile({ target: { files: [file], value: '' } });
          return;
        }
        if (item.types.includes('text/html')) {
          const html = await (await item.getType('text/html')).text();
          const parsed = new DOMParser().parseFromString(html, 'text/html');
          const svg = parsed.querySelector('svg');
          if (svg) {
            const layer = importSvgAsLayer(serializeArtwork(svg), 'Clipboard SVG', 'preserve');
            if (layer) { selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('SVG pasted from clipboard'); }
          }
        }
        if (item.types.includes('text/plain')) {
          const text = await (await item.getType('text/plain')).text();
          if (/<svg[\s>]/i.test(text)) {
            const layer = importSvgAsLayer(text, 'Clipboard SVG', 'preserve');
            if (layer) { selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('SVG pasted from clipboard'); }
          }
          if (text.trim()) {
            const layer = createTextLayer({ content: text.trim() });
            selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('Text pasted from clipboard');
          }
        }
      }
    }
    const text = await navigator.clipboard?.readText?.();
    if (text?.trim()) {
      if (/<svg[\s>]/i.test(text)) {
        const layer = importSvgAsLayer(text, 'Clipboard SVG', 'preserve');
        if (layer) { selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('SVG pasted from clipboard'); }
      }
      const layer = createTextLayer({ content: text.trim() });
      selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); return showToast('Text pasted from clipboard');
    }
    showToast('Clipboard has no supported image, SVG, or text');
  } catch (error) {
    showToast('Clipboard access was blocked by the browser');
  }
}

// ── Render Project Tree ──
function renderLayerTree() {
  autoSortLayers();
  const list = document.getElementById('layer-list');
  const badge = document.getElementById('pt-multi-badge');
  if (badge) {
    if (selectedLayerIds.size > 1) {
      badge.textContent = selectedLayerIds.size + ' layers selected';
      badge.classList.add('show');
    } else {
      badge.classList.remove('show');
    }
  }
  list.innerHTML = '';
  const reversed = [...layers].reverse();
  const renderedGroups = new Set();
  reversed.forEach(layer => {
    const group = layerGroups.find(item => item.layerIds.includes(layer.id));
    if (!group) { buildPTItem(list, layer); return; }
    if (renderedGroups.has(group.id)) return;
    renderedGroups.add(group.id);
    const groupWrap = document.createElement('div');
    groupWrap.className = 'pt-group-wrap' + (group.layerIds.every(id => selectedLayerIds.has(id)) ? ' pt-selected' : '');
    groupWrap.dataset.groupId = group.id;
    const groupHead = document.createElement('button');
    groupHead.className = 'pt-group-head';
    groupHead.type = 'button';
    groupHead.innerHTML = `<strong style="flex:1"></strong><span style="opacity:.55">${group.layerIds.length}</span><span>${collapsedLayerGroups.has(group.id) ? '▸' : '▾'}</span>`;
    groupHead.querySelector('strong').textContent = group.name;
    groupHead.title = 'Click to select group · double-click to expand/collapse · right-click for group actions';
    groupHead.setAttribute('aria-expanded', String(!collapsedLayerGroups.has(group.id)));
    groupHead.onclick = event => { event.stopPropagation(); selectLayerGroup(group); };
    groupHead.ondblclick = event => { event.stopPropagation(); collapsedLayerGroups.has(group.id) ? collapsedLayerGroups.delete(group.id) : collapsedLayerGroups.add(group.id); renderLayerTree(); };
    const preview = document.createElement('span'); preview.className = 'pt-group-thumb';
    if (svgDoc) preview.append(buildSharedThumbElement({ svgContent: serializeArtwork(groupArtwork(svgDoc, getTreeGroupLayers(group), group.name)), size: 40, time: PROJECT_DURATION / 2 }));
    groupHead.prepend(preview);
    groupWrap.appendChild(groupHead);
    const actions = document.createElement('div'); actions.className = 'pt-group-actions';
    for (const [label, title, run] of [
      ['✎', 'Rename group', () => renameTreeGroup(group)],
      ['⤓', getTreeGroupLayers(group).some(l=>l.type==='video') ? 'Export group PNG' : 'Export group SVG', () => saveInFormat(getTreeGroupLayers(group).some(l=>l.type==='video') ? 'png' : 'svg', group.id, {name: group.name})],
      ['⊕', 'Add group to Library', () => libAddFromLayerId(group.id)],
      ['⊟', 'Ungroup', () => ungroupLayers(group.id)]
    ]) { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.title = title; button.setAttribute('aria-label', title); button.onclick = run; actions.append(button); }
    groupWrap.append(actions);
    if (!collapsedLayerGroups.has(group.id)) {
      const children = document.createElement('div');
      children.className = 'pt-group-children';
      reversed.filter(item => group.layerIds.includes(item.id)).forEach(item => buildPTItem(children, item));
      groupWrap.appendChild(children);
    }
    list.appendChild(groupWrap);
  });
  updateMediaStackingOrder();
  syncTimingUI(layers, PROJECT_DURATION);
  recordHistoryState();
}

function updateMediaStackingOrder() {
  // Keep images and all other SVG content in the same order as the tree.
  syncLayerDomOrder();
  layers.forEach(layer => {
    const overlay = videoOverlays[layer.id];
    if (overlay) mountVideoInLayer(layer, overlay);
  });
}

function layerTypeBadge(layer) {
  const typeIcons = { svg: '▣', text: '𝐓', video: '▶', image: '🖼' };
  return typeIcons[layer.type] || '▣';
}

// ══════════════════════════════════════════════════════════
// SHARED FROZEN-SNAPSHOT THUMBNAIL HELPER
// ══════════════════════════════════════════════════════════

/**
 * Serialize an SVG element paused at a specific time.
 * Mounts a clone off-screen, seeks, pauses, serializes, removes.
 */
function serializeSvgPausedAtTime(svgEl, time) {
  const clone = svgEl.cloneNode(true);
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-99999px;top:-99999px;width:1px;height:1px;overflow:hidden';
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    if (typeof clone.setCurrentTime === 'function') clone.setCurrentTime(Math.max(0, Number(time) || 0));
    if (typeof clone.pauseAnimations === 'function') clone.pauseAnimations();
  } catch(err) { console.warn('[Thumb] pause at time failed', err); }
  const text = serializeArtwork(clone);
  host.remove();
  return text;
}

/**
 * Build a frozen data-URI for a layer's SVG element paused at snapshot time.
 * Used by both Tree and Library paths.
 */
function _buildFrozenThumbDataURI(svgEl, W, H, pauseTime) {
  try {
    const ns = 'http://www.w3.org/2000/svg';
    // Build a wrapper SVG
    const wrapper = document.createElementNS(ns, 'svg');
    wrapper.setAttribute('xmlns', ns);
    wrapper.setAttribute('width', W); wrapper.setAttribute('height', H);
    wrapper.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    wrapper.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', svgWidth); bg.setAttribute('height', svgHeight);
    bg.setAttribute('fill', '#08111C');
    wrapper.appendChild(bg);
    wrapper.appendChild(svgEl.cloneNode(true));
    // Pause wrapper in-place
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-99999px;top:-99999px;width:1px;height:1px;overflow:hidden';
    host.appendChild(wrapper);
    document.body.appendChild(host);
    try {
      if (typeof wrapper.setCurrentTime === 'function') wrapper.setCurrentTime(Math.max(0, Number(pauseTime) || 0));
      if (typeof wrapper.pauseAnimations === 'function') wrapper.pauseAnimations();
    } catch(e){}
    const serialized = serializeArtwork(wrapper);
    host.remove();
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serialized);
  } catch(e) { return ''; }
}

// ── Compatibility wrapper — all paths use the frozen snapshot helper ──
function generateLayerThumbURI(layer) {
  if (!layer || !layer.el) return '';
  const t = getLayerSnapshotTime(layer);
  return _buildFrozenThumbDataURI(layer.el, 120, 120, t);
}

// ── Build live animated SVG el for thumb hover ──
function buildLiveThumbSvg(layer) {
  try {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
    svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const bgr = document.createElementNS(ns, 'rect');
    bgr.setAttribute('width', svgWidth); bgr.setAttribute('height', svgHeight);
    bgr.setAttribute('fill', '#08111C');
    svg.appendChild(bgr);
    svg.appendChild(layer.el.cloneNode(true));
    svg.style.display = 'block';
    return svg;
  } catch(e) { return null; }
}

// Legacy alias (kept for any callers)
function generateLayerThumb(layer) { return generateLayerThumbURI(layer) || null; }

function updateTextColorBadges() {
  document.querySelectorAll('[data-text-paint-layer]').forEach(badge => {
    const layer = layers.find(item => item.id === badge.dataset.textPaintLayer);
    const target = layer && svgTextElements(layer.el)[Number(badge.dataset.textPaintIndex)];
    if (!target) return;
    const state = readPaintState(svgDoc, target, 'fill');
    const stops = state.gradientData?.stops;
    badge.style.background = stops?.length ? 'linear-gradient(90deg,' + stops.map(stop => stop.hex + ' ' + stop.pos + '%').join(',') + ')' : state.hex;
    badge.style.opacity = state.gradientActive ? state.paintOpacity : state.alpha;
  });
}
window.addEventListener('artwork:changed', updateTextColorBadges);

function appendLayerTextEditors(container, layer, inspector = false) {
  ['click','dblclick','keydown','pointerdown','dragstart'].forEach(type => container.addEventListener(type, event => {event.stopPropagation(); if(type==='dragstart')event.preventDefault();}));
  const elements = svgTextElements(layer.el);
  elements.forEach((element, index) => {
    const item = document.createElement('div');
    item.className = 'text-caption-item';
    const header = document.createElement('div');
    header.className = 'text-caption-header';
    const label = document.createElement('span');
    label.className = 'layer-text-path';
    label.textContent = textElementLabel(layer.el, element, index);
    const badge = document.createElement('button');
    badge.type = 'button'; badge.className = 'text-color-badge';
    badge.dataset.textPaintLayer = layer.id; badge.dataset.textPaintIndex = index;
    badge.title = 'Text color · Smart Color Picker';
    badge.setAttribute('aria-label', label.textContent + ' color');
    badge.onclick = event => { event.stopPropagation(); openLayerColorPicker(layer.id, 'fill', layerPaintTargets(layer).indexOf(svgTextElements(layer.el)[index])); };
    const select = document.createElement('button'); select.type='button'; select.className='text-select-button'; select.title='Select this text'; select.setAttribute('aria-pressed','false'); select.append(label);
    const changed = () => { recordHistoryState(); updateTransformOverlay(); };
    const selectThis = () => selectCaption(layer,index,changed);
    select.onclick = selectThis;
    const remove = document.createElement('button'); remove.type='button'; remove.className='caption-remove';remove.textContent='×';remove.title='Remove this text';remove.setAttribute('aria-label','Remove '+label.textContent);
    remove.disabled=layer.locked;
    remove.onclick = () => { if(layer.locked || !removeCaption(layer,index))return; clearTextSelection();ensureLayerTextProps(layer);applyLayerTiming(layer);renderLayerTree();renderInspector(layer.id);recordHistoryState(); };
    header.append(select, badge, remove); item.append(header);
    addPositionControls(item,layer,index,changed);
    container.appendChild(item);
    const editor = document.createElement('textarea');
    bindTextEditor(editor, layer.id, index);
    editor.setAttribute('aria-label', textElementLabel(layer.el, element, index));
    editor.value = readSvgText(element);
    editor.placeholder = 'Text content…';
    editor.rows = Math.min(6, Math.max(2, editor.value.split('\n').length));
    if (inspector) editor.style.cssText = "width:100%;box-sizing:border-box;background:#0F1F34;border:1px solid #19E6FF44;color:#19E6FF;font-family:monospace;font-size:11px;padding:6px 8px;outline:none;resize:vertical;min-height:44px;line-height:1.4";
    editor.onclick = event => {event.stopPropagation();selectThis();};
    editor.onfocus = selectThis;
    editor.oninput = () => {
      const target = svgTextElements(layer.el)[index];
      if (!target) return;
      if (index === 0 && layer.textProps) layer.textProps.content = editor.value;
      writeSvgText(target, editor.value);
      syncTextEditors(layer.id, editor.value, index);
      recordHistoryState();
    };
    item.appendChild(editor);
    item.appendChild(createTextTimeline(layer, index, {getDuration: () => PROJECT_DURATION, onChange: () => { applyLayerTiming(layer); Timeline.syncNewLayer(); recordHistoryState(); }}));
    queueMicrotask(updateTextColorBadges);
  });
  const add = document.createElement('button');add.type='button';add.className='caption-add';add.textContent='+ Text';add.disabled=layer.locked;
  add.onclick = () => { const index=appendCaption(layer,{width:svgWidth,height:svgHeight});if(index===null)return;ensureLayerTextProps(layer);editingTextLayerId=layer.id;expandedTextSections.add(layer.id);inspectorOpenSections.add('textprops');renderLayerTree();renderInspector(layer.id);selectCaption(layer,index,()=>{recordHistoryState();updateTransformOverlay();});recordHistoryState(); };
  container.append(add);
}

function buildPTItem(list, layer) {
  const editableText = true;
  if (editableText) ensureLayerTextProps(layer);
  const isSelected = selectedLayerIds.has(layer.id) || layer.id === selectedLayerId;

  const wrap = document.createElement('div');
  wrap.className = 'pt-item-wrap' +
    (isSelected ? ' pt-selected' : '') +
    (!layer.visible ? ' pt-hidden' : '');
  wrap.dataset.id = layer.id;
  wrap.draggable = true;
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('role', 'treeitem');
  wrap.setAttribute('aria-selected', isSelected ? 'true' : 'false');

  // ── Main row: thumbnail LEFT + info RIGHT ──
  const row = document.createElement('div');
  row.className = 'pt-item';
  row.style.cssText = 'display:flex;align-items:flex-start;gap:7px;padding:5px 6px;cursor:pointer;min-height:52px';

  // Drag handle (left edge)
  const handle = document.createElement('span');
  handle.className = 'pt-drag-handle';
  handle.textContent = '⠿';
  handle.title = 'Drag to reorder';
  handle.style.cssText = 'cursor:grab;color:rgba(245,158,11,0.3);font-size:12px;align-self:center;flex-shrink:0;line-height:1';

  // Thumbnail (square, left)
  const thumbWrap = document.createElement('div');
  thumbWrap.className = 'pt-thumb-wrap';
  thumbWrap.style.cssText = 'flex-shrink:0;align-self:center';

  const sharedThumb = buildSharedThumbElement({ layer, size: 42, playOnHover: true });
  thumbWrap.appendChild(sharedThumb);
  thumbWrap.onclick = e => { e.stopPropagation(); ptSelect(layer.id, e); };

  // Right info column
  const infoCol = document.createElement('div');
  infoCol.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;justify-content:center;align-self:center';

  // Row 1: badge + name
  const nameRow = document.createElement('div');
  nameRow.style.cssText = 'display:flex;align-items:center;gap:4px;min-width:0';

  const badge = document.createElement('span');
  badge.style.cssText = 'font-size:10px;flex-shrink:0;color:#f59e0b;line-height:1';
  badge.textContent = layerTypeBadge(layer);

  const nameEl = document.createElement('span');
  nameEl.className = 'pt-name';
  nameEl.textContent = layer.name;
  nameEl.title = 'Double-click to rename';
  nameEl.style.cssText = 'font-size:10px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;letter-spacing:0.5px';

  nameEl.ondblclick = e => { e.stopPropagation(); startRename(layer.id, nameEl); };

  // Role sub-label
  const roleLabel = document.createElement('span');
  roleLabel.style.cssText = 'font-size:6.5px;color:rgba(245,158,11,0.5);letter-spacing:2px;text-transform:uppercase;flex-shrink:0';
  roleLabel.textContent = (layer.role||layer.type||'').slice(0,8);

  nameRow.append(nameEl);

  // Row 2: action buttons
  const acts = document.createElement('div');
  acts.className = 'pt-actions';
  acts.style.cssText = 'display:grid;grid-template-columns:repeat(3,18px);gap:2px;flex-shrink:0;opacity:0.55;transition:opacity 0.1s';

  const editBtn = makePTBtn('✎', 'Edit layer settings', () => openLayerSettings(layer.id), 'ptb-edit');
  const visBtn  = makePTBtn(layer.visible ? '👁' : '○', 'Toggle visibility', () => executeLayerAction('visibility', layer.id), 'ptb-vis');
  const dupBtn  = makePTBtn('⧉', 'Duplicate',  () => executeLayerAction('duplicate', layer.id), 'ptb-dup');
  const libBtn  = makePTBtn('⊕', 'Library',    () => sendToLibrary(layer.id),  'ptb-lib');
  const saveBtn = makePTBtn('⤓', 'Save SVG',   () => exportLayerSVG(layer.id), 'ptb-save');
  const delBtn  = makePTBtn('✕', 'Delete',      () => executeLayerAction('delete', layer.id), 'ptb-del');
  saveBtn.title = 'Export layer';
  saveBtn.onclick = e => { e.stopPropagation(); openLayerSettings(layer.id); requestAnimationFrame(() => document.querySelector('#inspector-content .export-control .export-batch-picker')?.focus()); };
  acts.append(editBtn, visBtn, dupBtn, libBtn, saveBtn, delBtn);
  infoCol.append(nameRow, roleLabel);
  const actionRail = document.createElement('div');
  actionRail.className = 'pt-action-rail';
  const meta = document.createElement('div');
  meta.className = 'pt-action-meta';
  meta.append(badge, handle);
  actionRail.append(meta, acts);
  row.append(thumbWrap, infoCol, actionRail);
  actionRail.addEventListener('click', e => e.stopPropagation());
  actionRail.addEventListener('dblclick', e => e.stopPropagation());

  // Hover → show buttons
  row.addEventListener('mouseenter', () => { acts.style.opacity = '1'; });
  row.addEventListener('mouseleave', () => { acts.style.opacity = isSelected ? '1' : '0.55'; });
  if (isSelected) acts.style.opacity = '1';

  // Inline text edit for text layers and SVG layers containing text.
  const textEditDiv = document.createElement('div');
  textEditDiv.className = 'pt-text-edit' + (isSelected && editingTextLayerId === layer.id && editableText ? ' show' : '');
  if (editableText) {
    const details = document.createElement('details');
    details.open=expandedTextSections.has(layer.id);
    details.ontoggle=()=>{if(details.isConnected){if(details.open)expandedTextSections.add(layer.id);else expandedTextSections.delete(layer.id);}};
    const summary = document.createElement('summary');
    summary.textContent = 'Text';
    details.appendChild(summary);
    appendLayerTextEditors(details, layer);
    textEditDiv.appendChild(details);
  }

  row.onclick = e => {
    if (e.target.closest('.ptb') || e.target.closest('.pt-drag-handle') || e.target.closest('.pt-thumb-wrap') || e.target.closest('.layer-name-input')) return;
    // Replacing an already selected label between click and dblclick prevents
    // the browser from delivering its rename gesture to that label.
    if (e.target.closest('.pt-name') && selectedLayerId === layer.id && selectedLayerIds.size === 1 && !e.ctrlKey && !e.metaKey && !e.shiftKey) return;
    ptSelect(layer.id, e);
  };
  row.ondblclick = e => {
    if (e.target.closest('.pt-name')) return;
    ptSelect(layer.id, null);
    centerLayer(layer.id);
  };

  const timingDetails = document.createElement('details');
  timingDetails.className = 'pt-timing-edit';
  timingDetails.open=expandedTreeTimingSections.has(layer.id);
  timingDetails.ontoggle=()=>{if(timingDetails.isConnected){if(timingDetails.open)expandedTreeTimingSections.add(layer.id);else expandedTreeTimingSections.delete(layer.id);}};
  timingDetails.hidden = !(isSelected && editingTextLayerId === layer.id);
  const timingSummary = document.createElement('summary');
  timingSummary.textContent = 'Timing';
  timingDetails.append(timingSummary, createTimingUI(layer, { getDuration: () => PROJECT_DURATION, onChange: () => commitTimingEdit(layer), slider: true, numbers: false }));
  ['click', 'dblclick', 'keydown', 'pointerdown', 'dragstart'].forEach(type => timingDetails.addEventListener(type, e => e.stopPropagation()));
  wrap.append(row, textEditDiv, timingDetails);
  wrap.onkeydown = e => ptKeyNav(e, layer.id);
  setupPTDrag(wrap, layer.id);
  list.appendChild(wrap);
}

function makePTBtn(icon, title, cb, extraClass) {
  const b = document.createElement('button');
  b.className = 'ptb' + (extraClass ? ' ' + extraClass : '');
  b.textContent = icon;
  b.title = title;
  b.onclick = e => { e.stopPropagation(); cb(); };
  return b;
}

function buildPropsPanel(layer) {
  // Properties now shown in the Inspector panel on the right
  return document.createDocumentFragment();
}

// ── Multiselect ──
function ptSelect(id, e) {
  clearTextSelection();
  // Auto-switch to Layer Designer when a layer is selected
  if (id && document.getElementById('ai-mode-layer-body')?.style.display === 'none') {
    setAIMode('layer');
  }
  const ctrlOrCmd = !!(e && (e.ctrlKey || e.metaKey));
  const shift = !!(e && e.shiftKey);
  const reversed = [...layers].reverse();

  if (ctrlOrCmd) {
    // Ctrl/Control (Cmd on macOS) toggles one layer without clearing the
    // existing selection.  Shift+Ctrl is treated as an additive range.
    if (shift && selectionAnchorId) {
      const a = reversed.findIndex(l => l.id === selectionAnchorId);
      const b = reversed.findIndex(l => l.id === id);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        reversed.slice(lo, hi + 1).forEach(l => selectedLayerIds.add(l.id));
      }
    } else if (selectedLayerIds.has(id)) {
      selectedLayerIds.delete(id);
    } else {
      selectedLayerIds.add(id);
    }

    if (selectedLayerIds.size === 0) {
      selectedLayerId = null;
      selectionAnchorId = null;
    } else {
      // If the lead was toggled off, promote a remaining selected layer so
      // the inspector and transform overlay never point at a ghost layer.
      selectedLayerId = selectedLayerIds.has(id)
        ? id
        : (selectedLayerIds.has(selectedLayerId) ? selectedLayerId : reversed.find(l => selectedLayerIds.has(l.id))?.id);
      if (!selectedLayerIds.has(selectionAnchorId)) selectionAnchorId = selectedLayerId;
    }
  } else if (shift && selectionAnchorId) {
    const a = reversed.findIndex(l => l.id === selectionAnchorId);
    const b = reversed.findIndex(l => l.id === id);
    if (a >= 0 && b >= 0) {
      const [lo, hi] = a < b ? [a, b] : [b, a];
      selectedLayerIds.clear();
      reversed.slice(lo, hi + 1).forEach(l => selectedLayerIds.add(l.id));
    } else {
      selectedLayerIds.clear();
      selectedLayerIds.add(id);
      selectionAnchorId = id;
    }
    selectedLayerId = id;
  } else {
    selectedLayerIds.clear();
    selectedLayerIds.add(id);
    selectedLayerId = id;
    selectionAnchorId = id;
  }

  renderLayerTree();
  renderInspector(selectedLayerId);
  updateTransformOverlay();
  // Keep the selected row visible without expanding text editors.
  const wrap2 = selectedLayerId ? document.querySelector(`.pt-item-wrap[data-id="${selectedLayerId}"]`) : null;
  if (wrap2) {
    wrap2.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    // Selection alone never opens inline text editing.
  }
}

// ── Keyboard navigation ──
function ptKeyNav(e, id) {
  const reversed = [...layers].reverse();
  const idx = reversed.findIndex(l => l.id === id);
  if (e.key === 'ArrowUp' && idx > 0) {
    e.preventDefault();
    ptSelect(reversed[idx - 1].id, e);
    document.querySelector(`[data-id="${reversed[idx-1].id}"]`)?.focus();
  } else if (e.key === 'ArrowDown' && idx < reversed.length - 1) {
    e.preventDefault();
    ptSelect(reversed[idx + 1].id, e);
    document.querySelector(`[data-id="${reversed[idx+1].id}"]`)?.focus();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    executeLayerAction('delete', id);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    toggleEditPanel(id);
  } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    executeLayerAction('duplicate', id);
  }
}

// ── Drag-to-reorder (pointer events, works on touch) ──
function setupPTDrag(wrap, id) {
  let dragY = 0, isDragging = false, ghost = null, capturedPointer = null;
  const cancelDrag=()=>{isDragging=false;ghost?.remove();ghost=null;wrap.classList.remove('pt-dragging');document.querySelectorAll('.pt-drag-over').forEach(n=>n.classList.remove('pt-drag-over'));if(capturedPointer!==null&&wrap.hasPointerCapture(capturedPointer))wrap.releasePointerCapture(capturedPointer);capturedPointer=null;};
  wrap.addEventListener('pointercancel',cancelDrag);wrap.addEventListener('lostpointercapture',cancelDrag);
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape')cancelDrag();});

  wrap.addEventListener('pointerdown', e => {
    if (!e.target.closest('.pt-drag-handle') || layers.find(layer=>layer.id===id)?.locked) return;
    e.preventDefault();
    capturedPointer=e.pointerId;wrap.setPointerCapture(e.pointerId);
    isDragging = false;
    dragY = e.clientY;
    wrap.classList.add('pt-dragging');

    ghost = wrap.cloneNode(true);
    ghost.style.cssText = `position:fixed;left:${wrap.getBoundingClientRect().left}px;top:${wrap.getBoundingClientRect().top}px;width:${wrap.offsetWidth}px;opacity:0.7;z-index:500;background:rgba(10,18,30,0.95);border:1px solid rgba(245,158,11,0.5);pointer-events:none;`;
    document.body.appendChild(ghost);
  }, { passive: false });

  wrap.addEventListener('pointermove', e => {
    if (!wrap.hasPointerCapture(e.pointerId)) return;
    const dy = e.clientY - dragY;
    if (!isDragging && Math.abs(dy) > 4) isDragging = true;
    if (!isDragging) return;
    ghost.style.top = (parseInt(ghost.style.top) + (e.clientY - dragY)) + 'px';
    dragY = e.clientY;
    // Highlight drop target
    document.querySelectorAll('.pt-item-wrap').forEach(w => w.classList.remove('pt-drag-over'));
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pt-item-wrap');
    if (el && el !== wrap) el.classList.add('pt-drag-over');
  });

  wrap.addEventListener('pointerup', e => {
    if (!wrap.hasPointerCapture(e.pointerId)) return;
    wrap.classList.remove('pt-dragging');
    if (ghost) { ghost.remove(); ghost = null; }
    if (!isDragging) return;
    const target = document.querySelector('.pt-item-wrap.pt-drag-over');
    document.querySelectorAll('.pt-item-wrap').forEach(w => w.classList.remove('pt-drag-over'));
    if (target && target.dataset.id !== id) {
      ptReorderDrop(id, target.dataset.id);
    }
    isDragging = false;
  });
}

function ptReorderDrop(dragId, targetId) {
  const fromIdx = layers.findIndex(l => l.id === dragId);
  const toIdx   = layers.findIndex(l => l.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return;
  // Manual reorder disables auto-sort
  if (autoSortEnabled) {
    autoSortEnabled = false;
    const btn = document.getElementById('auto-sort-btn');
    if (btn) { btn.textContent = '↕ Sort: Off'; btn.style.opacity = '0.45'; }
    showToast('Auto-sort disabled — layers manually ordered');
  }
  const [item] = layers.splice(fromIdx, 1);
  layers.splice(toIdx, 0, item);
  const parent = item.el.parentNode;
  if (parent) layers.forEach(l => parent.appendChild(l.el));
  renderLayerTree();
}

// ── Duplicate layer ──
function duplicateLayer(id, options = {}) {
  const layer = layers.find(l => l.id === id);
  if (!layer) return null;
  const newG = stripMediaPreviews(layer.el.cloneNode(true));
  const newId = 'layer-dup-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  newG.id = newId;
  layer.el.parentNode.insertBefore(newG, layer.el.nextSibling);
  const newLayer = {
    id: newId, name: nextLayerName(layer.name, layers, true), type: layer.type,
    visible: layer.visible, locked: false, el: newG,
    data: { ...layer.data }, timing: { ...layer.timing },
    animMode: layer.animMode, svgDuration: layer.svgDuration,
    textProps: layer.textProps ? structuredClone(layer.textProps) : undefined,
    paintSettings: layer.paintSettings ? structuredClone(layer.paintSettings) : undefined,
    mediaFile: layer.mediaFile,
    role: layer.role, anchor: layer.anchor,
    marginXPct: layer.marginXPct, marginYPct: layer.marginYPct,
    responsive: layer.responsive, responsiveMode: layer.responsiveMode,
    mediaFrame: layer.mediaFrame ? { ...layer.mediaFrame } : undefined,
    mediaSize: layer.mediaSize ? { ...layer.mediaSize } : undefined,
    mediaUrl: layer.mediaUrl,
    chromaKey: layer.chromaKey || null,
    chromaTolerance: layer.chromaTolerance ?? 50,
    mediaImage: layer.mediaImage,
    mediaElement: layer.type === 'video' ? newG.querySelector('rect') : layer.type === 'image' ? newG.querySelector('image') : undefined,
    settings: layer.settings ? { ...layer.settings } : undefined,
    formatLayouts: layer.formatLayouts ? structuredClone(layer.formatLayouts) : {}
  };
  if (layer.mediaUrl && layer.type === 'image') {
    newLayer.onRemove = () => releaseImportedMediaUrl(layer.mediaUrl, newId);
  }
  if (videoOverlays[id]) {
    const origOv = videoOverlays[id];
    const vid = document.createElement('video');
    vid.src = origOv.url; vid.loop = true; vid.muted = origOv.el.muted;
    vid.style.cssText = origOv.el.style.cssText; vid.volume = origOv.el.volume;
    document.getElementById('canvas-wrap').appendChild(vid);
    const keyCanvas = createVideoKeyCanvas();
    document.getElementById('canvas-wrap').appendChild(keyCanvas);
    videoOverlays[newId] = { el: vid, canvas: keyCanvas, url: origOv.url, file: origOv.file, chromaRaf: 0 };
    applyDataToVideo(vid, newLayer.data, newLayer.mediaFrame, keyCanvas);
    if (newLayer.chromaKey) {
      vid.style.visibility = 'hidden';
      keyCanvas.style.display = 'block';
    }
    newLayer.onVisibilityChange = v => { vid.style.display = v ? '' : 'none'; keyCanvas.style.display = v && newLayer.chromaKey ? 'block' : 'none'; };
    newLayer.onRemove = () => { stopVideoKeyPreview(videoOverlays[newId]); keyCanvas.remove(); vid.remove(); releaseImportedMediaUrl(origOv.url, newId); delete videoOverlays[newId]; };
    if (Timeline.playing) vid.play();
  }
  layers.splice(layers.indexOf(layer) + 1, 0, newLayer);
  if (newLayer.chromaKey) startVideoKeyPreview(newLayer);
  if (options.select !== false) {
    selectedLayerIds.clear(); selectedLayerIds.add(newId); selectedLayerId = newId; selectionAnchorId = newId;
  }
  if (!options.quiet) { renderLayerTree(); showToast('Layer duplicated'); }
  return newLayer;
}

// ── Send to Library (unified via libAddFromLayerId) ──
function sendToLibrary(id) {
  libAddFromLayerId(id);
}

// ── Per-layer snapshots (kept for compatibility) ──
const layerSnapshots = {};

function snapshotSelectedLayer(fmtKeyArg) {
  const layer = layers.find(l => l.id === selectedLayerId);
  if (!layer) return;
  const key = fmtKeyArg || getSemanticFormatKey(svgWidth, svgHeight);
  const snapTime = getLayerSnapshotTime(layer);
  layer.thumbSnapshot = {
    time: snapTime,
    formatKey: key,
    data: { ...layer.data },
    responsiveMode: layer.responsiveMode,
    aspectLocked: getLayerAspectLocked(layer)
  };
  layer.thumbSnapshotTime = snapTime;
  saveCurrentLayerFormatLayout(layer);
  if (!layerSnapshots[layer.id]) layerSnapshots[layer.id] = {};
  layerSnapshots[layer.id][key] = { ...layer.data };
  showToast('📷 Snapshot saved for ' + key);
}

function applyLayerSnapshot(layer, fmtKeyArg, newW, newH) {
  const key = fmtKeyArg || getSemanticFormatKey(newW, newH);
  const snap = layer.formatLayouts?.[key] || layerSnapshots[layer.id]?.[key];
  if (!snap) return false;
  Object.assign(layer.data, snap);
  return true;
}

// ── Snap state ──
window.snapEnabled = false;
function getSnapEnabled() { return Boolean(window.snapEnabled); }
function setSnapEnabled(value) {
  window.snapEnabled = Boolean(value);
  const btn = document.getElementById('snapToggleBtn');
  if (btn) { btn.textContent = window.snapEnabled ? '⊕ Snap On' : '⊕ Snap'; btn.style.color = window.snapEnabled ? '#f59e0b' : '#888'; }
}
function toggleSnapEnabled() { setSnapEnabled(!window.snapEnabled); showToast('Snap: ' + (window.snapEnabled ? 'on' : 'off')); }
window.toggleSnapEnabled = toggleSnapEnabled;

let layerBoxesVisible = localStorage.getItem('mf-layer-boxes-visible') !== '0';

function setLayerBoxesVisible(value) {
  layerBoxesVisible = Boolean(value);
  localStorage.setItem('mf-layer-boxes-visible', layerBoxesVisible ? '1' : '0');
  const btn = document.getElementById('toggleLayerBoxesBtn');
  if (btn) {
    btn.textContent = layerBoxesVisible ? '☑ Boxes' : '☐ Boxes';
    btn.classList.toggle('active', layerBoxesVisible);
  }
  updateTransformOverlay();
}

window.toggleLayerBoxes = function() {
  setLayerBoxesVisible(!layerBoxesVisible);
};

// ── Clear format layout cache ──
let useSavedFormatLayouts = false;

window.clearFormatLayouts = function() {
  layers.forEach(l => { l.formatLayouts = {}; });
  renderLayerTree();
  if (selectedLayerId) renderInspector(selectedLayerId);
  updateTransformOverlay();
  showToast('Format layout cache cleared — switch format to rebuild');
};

// ── Layout validation ──
function isValidFormatLayout(layer, saved, W, H) {
  if (!saved) return false;
  const sx = Number(saved.scaleX), sy = Number(saved.scaleY);
  const x = Number(saved.x), y = Number(saved.y);
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return false;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (Math.abs(sx) < 0.001 || Math.abs(sy) < 0.001) return false;
  if (Math.abs(sx) > 50 || Math.abs(sy) > 50) return false;
  if (x < -W * 3 || x > W * 4) return false;
  if (y < -H * 3 || y > H * 4) return false;
  return true;
}

// ── Layer visibility check ──
function isLayerVisible(layer, W, H) {
  const b = getLayerBox(layer);
  return !(b.x + b.w < 0 || b.y + b.h < 0 || b.x > W || b.y > H);
}

// ── Auto-sort ──
let autoSortEnabled = true;
const ROLE_SORT_ORDER = {
  'Background':0,'Decorative Background':1,'Effect':2,'Overlay':3,
  'Logo':4,'Icon':5,'Badge':5,'Main Title':6,'Subtitle':7,
  'Button':8,'Footer':9,'Watermark':10,'Custom':11
};

function autoSortLayers() {
  if (!autoSortEnabled || layerGroups.length) return;
  const sorted = [...layers].sort((a,b)=>{
    const ra = ROLE_SORT_ORDER[a.role||'Custom']??11;
    const rb = ROLE_SORT_ORDER[b.role||'Custom']??11;
    return ra - rb;
  });
  // Only reorder if different
  const changed = sorted.some((l,i)=>l.id!==layers[i]?.id);
  if (!changed) return;
  layers.length = 0;
  sorted.forEach(l=>layers.push(l));
  const parent = layers[0]?.el?.parentNode;
  if (parent) layers.forEach(l=>parent.appendChild(l.el));
}

// ── Tree thumb slider (tree items) ──
function initThumbSlider() {
  const slider = document.getElementById('thumbSizeSlider');
  const valEl  = document.getElementById('thumbSizeVal');
  if (!slider) return;
  const saved = localStorage.getItem('mfSmilStudioThumbSize');
  if (saved) slider.value = saved;
  const applySize = () => {
    const sz = slider.value;
    document.documentElement.style.setProperty('--thumb-size', sz + 'px');
    if (valEl) valEl.textContent = sz;
    localStorage.setItem('mfSmilStudioThumbSize', sz);
  };
  applySize();
  slider.oninput = applySize;
}

// ── Library thumb slider ──
function initLibThumbSlider() {
  const slider = document.getElementById('libThumbSizeSlider');
  if (!slider) return;
  const saved = localStorage.getItem('mfLibThumbSize');
  if (saved) slider.value = saved;
  const applySize = () => {
    const sz = parseInt(slider.value);
    document.documentElement.style.setProperty('--lib-thumb-size', sz + 'px');
    localStorage.setItem('mfLibThumbSize', sz);
  };
  applySize();
  slider.oninput = () => { applySize(); libRender(); };
}

// ══════════════════════════════════════════════════════════
// INSPECTOR — simplified, merged, single-scroll
// ══════════════════════════════════════════════════════════
function layerPaintTargets(layer) {
  if (!layer?.el) return [];
  const selector = 'path,rect,circle,ellipse,line,polyline,polygon,text';
  const targets = [...layer.el.querySelectorAll(selector)];
  if (layer.el.matches?.(selector)) targets.unshift(layer.el);
  return targets;
}

function layerPaintColor(layer, attr) {
  let value = layer.paintSettings?.[attr] || (attr === 'fill' ? layer.textProps?.color : null);
  const targets = layerPaintTargets(layer);
  if (!value) {
    const target = targets.find(item => item.getAttribute(attr) || item.style?.getPropertyValue(attr));
    value = target?.getAttribute(attr) || target?.style?.getPropertyValue(attr) || (target && getComputedStyle(target)[attr]) || '';
  }
  if (String(value).startsWith('url(#')) {
    const id = String(value).slice(5, -1);
    const stop = svgDoc?.getElementById(id)?.querySelector('stop');
    value = stop?.getAttribute('stop-color') || stop?.style?.stopColor || '#ffffff';
  }
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  const rgb = String(value).match(/\d+/g);
  return rgb?.length >= 3 ? '#' + rgb.slice(0, 3).map(part => Number(part).toString(16).padStart(2, '0')).join('') : '#ffffff';
}

function applyLayerPaintSettings(layer) {
  if (!layer || !svgDoc) return;
  const targets = layerPaintTargets(layer);
  applyPaint(svgDoc, layer, targets);
  Object.entries(layer.paintSettings?.targetPaints || {}).forEach(([index,paintSettings]) => {
    const target = targets[Number(index)];
    if (target) applyPaint(svgDoc, {id:layer.id+'-part-'+index,paintSettings,timing:layer.timing}, [target]);
  });
  paintScopes(layer).forEach(target=>{
    if(!target.hasAttribute('data-mf-target-paint'))return;
    const paintSettings=scopePaintSettings(layer,target,targets);
    applyPaint(svgDoc,{id:paintScopeKey(layer,target),paintSettings,timing:layer.timing},scopedPaintTargets(target));
  });
  syncLayerPaintEffects(svgDoc,layer,textTimelineRanges(layer,PROJECT_DURATION));
}

function setLayerPaint(layer, attr, payload, refresh = true, targetIndex = null) {
  if (!layer || !payload) return;
  const owner = layer;
  const target=targetIndex===null?null:typeof targetIndex==='number'?layerPaintTargets(owner)[targetIndex]:targetIndex;
  if(targetIndex!==null&&(!target||!owner.el.contains(target)))return;
  if(payload.effectOnly&&payload.effect){
    setScopeEffect(target||owner.el,attr,payload.effect);
    syncLayerPaintEffects(svgDoc,owner,textTimelineRanges(owner,PROJECT_DURATION));
    try{svgDoc.setCurrentTime(Timeline.currentTime);}catch{}
    recordHistoryState();if(refresh)renderInspector(owner.id);return;
  }
  scopedPaintTargets(target||owner.el).forEach(t=>t.removeAttribute('data-mf-effect-base-'+attr));
  if (target) {
    const paintSettings = scopePaintSettings(owner,target,layerPaintTargets(owner));
    layer = {...owner, id:paintScopeKey(owner,target), el:target, type:'svg', paintSettings};
  }
  if (!layer.paintSettings) layer.paintSettings = {};
  const isGradient = payload.gradientActive && payload.gradientData?.stops?.length;
  const gradientKey = attr === 'fill' ? 'gradient' : 'strokeGradient';
  if (isGradient) {
    const previous = layer.paintSettings[gradientKey] || {};
    layer.paintSettings[gradientKey] = {
      ...payload.gradientData,
      stops: payload.gradientData.stops.map(stop => ({ ...stop, pos: Math.max(0, Math.min(1, Number(stop.pos) / 100)) })),
      type: payload.gradientData.type || 'linear',
      radius: Number(payload.gradientData.radius ?? 50),
      angle: Number(payload.gradientData.angle) || 0,
      animate: payload.effect && payload.effect.type !== 'existing' ? false : previous.animate || false,
      intensity: previous.intensity ?? 50,
      loop: previous.loop || 'indefinite',
    };
    layer.paintSettings[attr] = payload.hex || '#ffffff';
    layer.paintSettings[attr + 'Opacity'] = Number(payload.paintOpacity ?? previous.paintOpacity ?? 1);
  } else {
    const rgba = payload.rgba;
    layer.paintSettings[attr] = rgba && Number(rgba.a) < 1
      ? 'rgba(' + Math.round(rgba.r) + ',' + Math.round(rgba.g) + ',' + Math.round(rgba.b) + ',' + Math.max(0, Math.min(1, Number(rgba.a))) + ')'
      : (payload.hex || '#ffffff');
    layer.paintSettings[gradientKey] = null;
    layer.paintSettings[attr + 'Opacity'] = 1;
  }
  if (layer.type === 'text' && attr === 'fill' && !isGradient) {
    layer.textProps.color = payload.hex || '#ffffff';
    layer.textProps.gradientEnabled = false;
  }
  if(target){
    target.setAttribute('data-mf-target-paint',JSON.stringify(layer.paintSettings));
    applyPaint(svgDoc,layer,scopedPaintTargets(target));
  }else if (layer.type === 'text') applyTextProps(layer);
  else applyLayerPaintSettings(layer);
  if (payload.effect) setScopeEffect(target||owner.el,attr,payload.effect);
  syncLayerPaintEffects(svgDoc,owner,textTimelineRanges(owner,PROJECT_DURATION));
  cleanGeneratedPaint(svgDoc);
  try{svgDoc.setCurrentTime(Timeline.currentTime);}catch{}
  recordHistoryState();
  if (refresh) renderInspector(owner.id);
}

window.addEventListener('paint:open',event=>{
  const target=event.detail?.target;const layer=layers.find(item=>item.el===target||item.el.contains(target));
  if(layer)openLayerColorPicker(layer.id,event.detail.attr||'fill',target);
});

function pickerParentAllowed(origin) {
  let url;
  try { url = new URL(origin); } catch { return false; }
  const host = url.hostname;
  return (url.protocol === 'https:' && ['smdeltart.com', 'caddeltai.com'].includes(host)) ||
    (url.protocol === 'https:' && /^[a-z0-9-]+\.(smdeltart|caddeltai)\.com$/.test(host)) ||
    (url.protocol === 'https:' && /^smdeltart[a-z0-9-]*\.vercel\.app$/.test(host)) ||
    (['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(host));
}

function openLayerColorPicker(layerId, attr, requestedTarget = null) {
  const layer = layers.find(item => item.id === layerId);
  if (!layer) return;
  const host = document.createElement('div');
  host.className = 'layer-picker-host';
  const frame = document.createElement('iframe');
  frame.title = 'Color picker';
  frame.allow = 'clipboard-write';
  frame.src = new URL('./smart-color-picker.html?embed=overlay', location.href).href;
  host.appendChild(frame);
  document.body.appendChild(host);
  const remoteUrl = new URL(frame.src);
  const localUrl = new URL('/smart-color-picker.html?embed=overlay', location.href);
  const targets = paintScopes(layer);
  let targetIndex = typeof requestedTarget==='number' ? layerPaintTargets(layer)[requestedTarget] : requestedTarget;
  if(targetIndex===undefined)targetIndex=null;
  if (targets.length > 1) {
    const scope = document.createElement('select');
    scope.setAttribute('aria-label','SVG paint target');
    scope.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);max-width:90vw;padding:6px;background:#132332;color:white;border:1px solid #19e6ff;border-radius:4px;z-index:1';
    scope.add(new Option('Whole layer','all'));
    targets.forEach((target,index) => {
      const path=[];for(let node=target;node&&layer.el.contains(node);node=node.parentElement){path.unshift(node.id||node.localName);if(node===layer.el)break;}
      scope.add(new Option(path.join(' / ')+' · '+attr,String(index)));
    });
    scope.value = targetIndex===null?'all':String(targets.indexOf(targetIndex));
    scope.onchange = () => { targetIndex = scope.value === 'all' ? null : targets[Number(scope.value)]; lastPickerState = ''; syncPicker(); };
    host.appendChild(scope);
  }
  const paintState = () => {
    const scope=targetIndex||layer.el;
    const target=scope.matches('g,svg,a')?scopedPaintTargets(scope).find(n=>n.matches('path,rect,circle,ellipse,polygon,text,tspan,use'))||scope:scope;
    const paint = targetIndex === null ? layer.paintSettings : scopePaintSettings(layer,scope,layerPaintTargets(layer));
    const state=readPaintState(svgDoc,target,attr,paint||{});
    if(scope.matches('g,svg,a'))state.effect=readPaintEffect(svgDoc,scope,attr,null);
    return state;
  };
  let lastPickerState = '';
  const syncPicker = () => {
    const data = paintState();
    const key = JSON.stringify(data);
    if (key === lastPickerState) return;
    lastPickerState = key;
    frame.contentWindow?.postMessage({ type: 'smart-widget', action: 'scp:set', data }, activeOrigin);
  };
  let activeOrigin = remoteUrl.origin;
  let settled = false;
  let pickerReady = false;
  let loadTimer;
  const close = () => {
    if (settled) return;
    settled = true;
    clearTimeout(loadTimer);
    window.removeEventListener('message', onMessage);
    window.removeEventListener('artwork:changed', syncPicker);
    document.removeEventListener('keydown', onEscape);
    host.remove();
  };
  const fallbackToLocal = () => {
    if (settled || activeOrigin === localUrl.origin) return;
    clearTimeout(loadTimer);
    activeOrigin = localUrl.origin;
    frame.src = localUrl.href;
    loadTimer = setTimeout(() => {
      if (settled) return;
      close();
      const native = document.querySelector('[data-paint-native="' + layerId + '-' + attr + '"]');
      if (native) native.click();
      showToast('Embedded picker unavailable; use the native color control');
    }, 5000);
  };
  const sendOpen = () => frame.contentWindow?.postMessage({
    type: 'smart-widget', action: 'scp:open', data: { ...paintState(), theme: 'dark' },
  }, activeOrigin);
  function onMessage(event) {
    if (event.source !== frame.contentWindow || event.origin !== activeOrigin) return;
    const message = event.data;
    if (!message || message.type !== 'smart-widget') return;
    if (message.action === 'scp:ready') { pickerReady = true; clearTimeout(loadTimer); return; }
    if (!pickerReady) return;
    if (!['scp:color', 'scp:validate', 'scp:close'].includes(message.action)) return;
    if (message.action === 'scp:close') { close(); return; }
    setLayerPaint(layer, attr, message.data, message.action==='scp:validate', targetIndex);
    lastPickerState = JSON.stringify(paintState());
  }
  function onEscape(event) { if (event.key === 'Escape') close(); }
  window.addEventListener('message', onMessage);
  window.addEventListener('artwork:changed', syncPicker);
  document.addEventListener('keydown', onEscape);
  frame.addEventListener('load', () => {
    clearTimeout(loadTimer);
    if (remoteUrl.origin !== localUrl.origin && activeOrigin === remoteUrl.origin && !pickerParentAllowed(location.origin)) { fallbackToLocal(); return; }
    sendOpen();
    if (activeOrigin === localUrl.origin) {
      loadTimer = setTimeout(() => {
        if (settled) return;
        close();
        const native = document.querySelector('[data-paint-native="' + layerId + '-' + attr + '"]');
        if (native) native.click();
        showToast('Embedded picker did not respond; use the native color control');
      }, 4000);
    }
  });
  loadTimer = setTimeout(fallbackToLocal, 8000);
}

let editingTextLayerId = null;
const expandedTextSections = new Set();
const expandedTreeTimingSections = new Set();

function openLayerSettings(id) {
  const layer = layers.find(item => item.id === id);
  if (!layer) return;
  const hasText = layer.type === 'text' || !!layerTextElement(layer);
  editingTextLayerId = id;
  inspectorOpenSections.add('paint');
  if (hasText) ensureLayerTextProps(layer);
  selectLayer(id);
  requestAnimationFrame(() => {
    if (selectedLayerId === id && !getSelectedTreeGroup()) document.querySelector('#inspector-content [data-section=paint]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

const inspectorOpenSections = new Set(['transform','general','timing','rolelayout','actions','paint']);

function renderInspector(id) {
  const group = getSelectedTreeGroup();
  if (group && group.layerIds.includes(id)) { renderGroupInspector(group); return; }
  updateAISelectionDisplay();
  const empty = document.getElementById('inspector-empty');
  const content = document.getElementById('inspector-content');
  if (!id) { empty.style.display = ''; content.style.display = 'none'; return; }
  const layer = layers.find(l => l.id === id);
  if (!layer) { empty.style.display = ''; content.style.display = 'none'; return; }
  empty.style.display = 'none'; content.style.display = '';
  content.innerHTML = '';

  const d = layer.data;
  const timing = normalizeTiming(layer, PROJECT_DURATION);
  const isLogo = (layer.role === 'Logo' || layer.name.toLowerCase().includes('logo'));
  const hasEditableText = true;
  if (hasEditableText) ensureLayerTextProps(layer);

  // Compute display W/H from bBox
  let dispW = Math.round(svgWidth * (d.scaleX || 1));
  let dispH = Math.round(svgHeight * (d.scaleY || 1));
  let baseW = svgWidth, baseH = svgHeight;
  try {
    const bbox = getLayerBBox(layer);
    if (bbox.width > 0) {
      dispW = Math.round(bbox.width * (d.scaleX || 1));
      dispH = Math.round(bbox.height * (d.scaleY || 1));
      baseW = bbox.width;
      baseH = bbox.height;
    }
  } catch(e){}

  function mkSection(key, title, bodyFn) {
    const sec = document.createElement('div');
    sec.className = 'insp-section' + (inspectorOpenSections.has(key) ? ' open' : '');
    sec.dataset.section = key;
    const hdr = document.createElement('div');
    hdr.className = 'insp-section-header';
    hdr.innerHTML = `<span class="insp-delta"><svg width="10" height="10" viewBox="0 0 12 12"><polygon points="6,9 1,3 11,3" fill="none" stroke="#f59e0b" stroke-width="1.5"/></svg></span><span class="insp-section-title">${title}</span>`;
    hdr.onclick = () => {
      sec.classList.toggle('open');
      if (sec.classList.contains('open')) inspectorOpenSections.add(key);
      else inspectorOpenSections.delete(key);
    };
    const body = document.createElement('div');
    body.className = 'insp-body';
    bodyFn(body);
    sec.append(hdr, body);
    content.appendChild(sec);
  }

  function iRow(lbl, el) {
    const row = document.createElement('div'); row.className = 'irow';
    row.innerHTML = `<span class="ilbl">${lbl}</span>`;
    row.appendChild(el); return row;
  }
  function iInput(val, type, step) {
    const i = document.createElement('input'); i.className='iinp'; i.type=type||'text'; i.value=val; if(step) i.step=step; return i;
  }
  function iHalf(val, type, step) {
    const i = document.createElement('input'); i.className='iinp-half'; i.type=type||'number'; i.value=val; if(step) i.step=step; return i;
  }
  function iSelect(options, current) {
    const s = document.createElement('select'); s.className='iinp';
    options.forEach(([v,t])=>{ const o=document.createElement('option'); o.value=v; o.textContent=t; if(v===current) o.selected=true; s.appendChild(o); });
    return s;
  }

  // ── GENERAL: Name + Visibility + Lock ──
  mkSection('general', `${layerTypeBadge(layer)} ${layer.type.toUpperCase()} · ${layer.name.slice(0,14)}`, body => {
    const ni = iInput(layer.name);
    ni.onchange = () => { layer.name = ni.value.trim() || layer.name; renderLayerTree(); };
    body.appendChild(iRow('Name', ni));

    // Visibility + Lock in one row
    const flagRow = document.createElement('div');
    flagRow.style.cssText = 'display:flex;gap:4px;margin-top:2px';

    const visBtn = document.createElement('button');
    visBtn.className = 'insp-apply-btn';
    visBtn.style.cssText = `flex:1;padding:5px 4px;font-size:9px;border-color:${layer.visible?'rgba(56,189,248,0.5)':'rgba(248,113,113,0.5)'};color:${layer.visible?'#38bdf8':'#f87171'}`;
    visBtn.textContent = layer.visible ? '👁 Visible' : '○ Hidden';
    visBtn.onclick = () => executeLayerAction('visibility', id);
    flagRow.appendChild(visBtn);

    const lockBtn = document.createElement('button');
    lockBtn.className = 'insp-apply-btn';
    lockBtn.style.cssText = `flex:1;padding:5px 4px;font-size:9px;border-color:${layer.locked?'rgba(245,158,11,0.6)':'rgba(255,255,255,0.2)'};color:${layer.locked?'#f59e0b':'#ffffff'}`;
    lockBtn.textContent = layer.locked ? '🔒 Locked' : '🔓 Free';
    lockBtn.onclick = () => executeLayerAction('lock', id);
    flagRow.appendChild(lockBtn);
    body.appendChild(flagRow);

    const typeDisp = document.createElement('div');
    typeDisp.style.cssText='font-size:7px;color:rgba(255,255,255,0.35);letter-spacing:2px;padding:3px 0 0;text-transform:uppercase';
    typeDisp.textContent = `${layer.type} · ${layer.svgDuration ? layer.svgDuration.toFixed(2)+'s anim' : 'static'} · id:${id.slice(-6)}`;
    body.appendChild(typeDisp);
  });

  // ── TRANSFORM: slider+number controls ──
  mkSection('transform', 'Transform', body => {
    const modeButton = document.createElement('button');
    modeButton.className = 'insp-apply-btn';
    modeButton.style.cssText = 'width:100%;margin-bottom:6px';
    modeButton.textContent = handleMode === 'crop' ? '⌗ Crop ▾' : '↔ Resize ▾';
    modeButton.title = 'Switch Resize / Crop (also changes preview handles)';
    modeButton.onclick = toggleHandleMode;
    body.append(modeButton);
    if (handleMode === 'crop') { renderCropInspector(body, layer); return; }
    // Quick action buttons
    const actRow = document.createElement('div');
    actRow.style.cssText = 'display:flex;gap:3px;margin-bottom:6px';
    ['⊕ Ctr','⊡ Cont','↺ Rst'].forEach((lbl, i) => {
      const b = document.createElement('button');
      b.className = 'insp-apply-btn';
      b.style.cssText = 'flex:1;padding:5px 2px;font-size:8px';
      b.textContent = lbl;
      const cbs = [() => executeLayerAction('center', id), () => executeLayerAction('fit', id), () => executeLayerAction('reset', id)];
      b.onclick = cbs[i];
      actRow.appendChild(b);
    });
    body.appendChild(actRow);

    // Determine W/H lock default
    const isLogoLocal = isLogo;
    if (isLogoLocal && !TX._lockSet) { TX.aspectLocked = true; }

    function mkSliderNum(labelTxt, sliderMin, sliderMax, sliderStep, currentVal, inputId, ratioFn, onChange) {
      const row = document.createElement('div');
      row.className = 'tx-row';
      const lbl = document.createElement('span'); lbl.className = 'ilbl'; lbl.textContent = labelTxt;
      const sl = document.createElement('input'); sl.type = 'range';
      sl.min = sliderMin; sl.max = sliderMax; sl.step = sliderStep; sl.value = currentVal;
      const num = document.createElement('input'); num.type = 'number';
      num.className = 'tx-num'; num.id = inputId; num.step = sliderStep;
      num.min = sliderMin; num.max = sliderMax; num.value = currentVal;
      const ratio = document.createElement('span'); ratio.className = 'tx-ratio';
      if (ratioFn) ratio.textContent = ratioFn(currentVal);
      sl.oninput = () => {
        const value = Number(sl.value);
        num.value = value.toFixed(sliderStep < 1 ? 1 : 0);
        if (ratioFn) ratio.textContent = ratioFn(sl.value);
        onChange(value);
      };
      num.oninput = () => {
        // Do not commit a transient empty/partial number while the user is
        // typing. The old `|| 0` path could move or collapse a layer as soon
        // as its value field was cleared.
        if (num.value.trim() === '') return;
        const parsed = Number(num.value);
        if (!Number.isFinite(parsed)) return;
        const v = Math.max(sliderMin, Math.min(sliderMax, parsed));
        sl.value = v;
        if (ratioFn) ratio.textContent = ratioFn(v);
        onChange(v);
      };
      num.onblur = () => {
        const parsed = Number(num.value);
        if (num.value.trim() === '' || !Number.isFinite(parsed)) {
          const value = Number(sl.value);
          num.value = value.toFixed(sliderStep < 1 ? 1 : 0);
        }
      };
      row.append(lbl, sl, num);
      if (ratioFn) row.appendChild(ratio);
      return { row, sl, num };
    }

    // A full-canvas pixel range is too twitchy in a narrow inspector. Keep
    // direct number entry precise, while making each slider notch a useful
    // small movement.
    const positionStep = Math.max(1, Math.round(Math.min(svgWidth, svgHeight) / 160));
    const sizeStep = Math.max(1, Math.round(Math.min(baseW, baseH) / 160));

    // X
    const xRange = [-svgWidth * 0.5, svgWidth * 1.5];
    const xCtrl = mkSliderNum('X', xRange[0], xRange[1], positionStep, Math.round(d.x || 0), 'ins-x',
      v => (parseFloat(v) / svgWidth).toFixed(2),
      v => {
        const l2 = layers.find(ll => ll.id === id); if (!l2 || l2.locked) return;
        const delta = v - l2.data.x;
        getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
          target.data.x += delta; commitLayerData(target); saveCurrentLayerFormatLayout(target);
        });
        updateTransformOverlay(); updateInspectorHUD(l2);
      });
    body.appendChild(xCtrl.row);

    // Y
    const yRange = [-svgHeight * 0.5, svgHeight * 1.5];
    const yCtrl = mkSliderNum('Y', yRange[0], yRange[1], positionStep, Math.round(d.y || 0), 'ins-y',
      v => (parseFloat(v) / svgHeight).toFixed(2),
      v => {
        const l2 = layers.find(ll => ll.id === id); if (!l2 || l2.locked) return;
        const delta = v - l2.data.y;
        getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
          target.data.y += delta; commitLayerData(target); saveCurrentLayerFormatLayout(target);
        });
        updateTransformOverlay(); updateInspectorHUD(l2);
      });
    body.appendChild(yCtrl.row);

    // W/H with lock
    const lockRow = document.createElement('div'); lockRow.className = 'tx-row';
    const wLbl = document.createElement('span'); wLbl.className = 'ilbl'; wLbl.textContent = 'W';
    const wSl = document.createElement('input'); wSl.type = 'range';
    const minWpx = Math.max(TX.MIN_PX, Math.round(baseW * 0.02));
    const maxWpx = Math.max(minWpx, Math.round(baseW * 8));
    wSl.min = minWpx; wSl.max = maxWpx; wSl.step = sizeStep;
    wSl.value = Math.max(minWpx, Math.min(maxWpx, dispW));
    const wNum = document.createElement('input'); wNum.type = 'number';
    wNum.className = 'tx-num'; wNum.id = 'ins-w'; wNum.min = minWpx; wNum.max = maxWpx; wNum.step = sizeStep;
    wNum.value = Math.max(minWpx, Math.min(maxWpx, dispW));
    const _layerLocked = getLayerAspectLocked(layer);
    const lockBtn2 = document.createElement('button');
    lockBtn2.className = 'tx-lock-btn' + (_layerLocked ? ' locked' : '');
    lockBtn2.textContent = _layerLocked ? '🔒' : '🔓';
    lockBtn2.title = 'Toggle W/H aspect lock';
    lockBtn2.onclick = () => {
      const cur = getLayerAspectLocked(layer);
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => setLayerAspectLocked(target, !cur, true));
      TX.aspectLocked = !cur; // keep legacy compat
      lockBtn2.className = 'tx-lock-btn' + (!cur ? ' locked' : '');
      lockBtn2.textContent = !cur ? '🔒' : '🔓';
      showToast(!cur ? '🔒 Ratio locked' : '🔓 Ratio free');
    };
    lockRow.append(wLbl, wSl, wNum, lockBtn2);
    body.appendChild(lockRow);

    const hRow2 = document.createElement('div'); hRow2.className = 'tx-row';
    const hLbl = document.createElement('span'); hLbl.className = 'ilbl'; hLbl.textContent = 'H';
    const hSl = document.createElement('input'); hSl.type = 'range';
    const minHpx = Math.max(TX.MIN_PX, Math.round(baseH * 0.02));
    const maxHpx = Math.max(minHpx, Math.round(baseH * 8));
    hSl.min = minHpx; hSl.max = maxHpx; hSl.step = sizeStep;
    hSl.value = Math.max(minHpx, Math.min(maxHpx, dispH));
    const hNum = document.createElement('input'); hNum.type = 'number';
    hNum.className = 'tx-num'; hNum.id = 'ins-h'; hNum.min = minHpx; hNum.max = maxHpx; hNum.step = sizeStep;
    hNum.value = Math.max(minHpx, Math.min(maxHpx, dispH));
    hRow2.append(hLbl, hSl, hNum);
    body.appendChild(hRow2);

    function applyWH(newWpx, newHpx) {
      const l2 = layers.find(ll => ll.id === id); if (!l2 || l2.locked) return;
      if (!Number.isFinite(Number(newWpx)) || !Number.isFinite(Number(newHpx))) return;
      newWpx = Math.max(minWpx, Math.min(maxWpx, Number(newWpx)));
      newHpx = Math.max(minHpx, Math.min(maxHpx, Number(newHpx)));
      let bx = 0, by = 0, bw = baseW, bh = baseH;
      try { const bbo = getLayerBBox(l2); if(bbo.width>0){bx=bbo.x;by=bbo.y;bw=bbo.width;bh=bbo.height;} } catch(e){}
      const prevCX = l2.data.x + (bx + bw/2) * (l2.data.scaleX||1);
      const prevCY = l2.data.y + (by + bh/2) * (l2.data.scaleY||1);
      let sx = bw > 0 ? newWpx / bw : 1;
      let sy = bh > 0 ? newHpx / bh : 1;
      const layerLocked = getLayerAspectLocked(l2);
      if (layerLocked && bw > 0 && bh > 0) {
        const dominant = Math.abs(newWpx - dispW) >= Math.abs(newHpx - dispH) ? sx : sy;
        sx = sy = dominant;
      }
      const cl = clampScale(l2, sx, sy);
      const factorX = cl.sx / (l2.data.scaleX || 1);
      const factorY = cl.sy / (l2.data.scaleY || 1);
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
        const startSX = target.data.scaleX || 1, startSY = target.data.scaleY || 1;
        const startX = target.data.x, startY = target.data.y;
        const targetScale = clampScale(target, startSX * factorX, startSY * factorY);
        const actualFactorX = targetScale.sx / startSX;
        const actualFactorY = targetScale.sy / startSY;
        target.data.scaleX = targetScale.sx; target.data.scaleY = targetScale.sy;
        target.data.x = prevCX + (startX - prevCX) * actualFactorX;
        target.data.y = prevCY + (startY - prevCY) * actualFactorY;
        commitLayerData(target); saveCurrentLayerFormatLayout(target);
      });
      updateTransformOverlay(); updateInspectorHUD(l2);
    }

    wSl.oninput = () => {
      const nw = parseInt(wSl.value);
      wNum.value = nw;
      if (getLayerAspectLocked(layer) && baseW > 0 && baseH > 0) {
        const nh = Math.max(minHpx, Math.min(maxHpx, Math.round(nw * baseH / baseW)));
        hSl.value = nh; hNum.value = nh;
      }
      applyWH(parseInt(wNum.value), parseInt(hNum.value));
    };
    wNum.oninput = () => {
      if (wNum.value.trim() === '') return;
      const parsed = Number(wNum.value);
      if (!Number.isFinite(parsed)) return;
      const clampedW = Math.max(minWpx, Math.min(maxWpx, parsed));
      wSl.value = clampedW; wNum.value = clampedW;
      if (getLayerAspectLocked(layer) && baseW > 0 && baseH > 0) {
        const nh = Math.max(minHpx, Math.min(maxHpx, Math.round(clampedW * baseH / baseW)));
        hSl.value = nh; hNum.value = nh;
      }
      applyWH(parseInt(wNum.value), parseInt(hNum.value));
    };
    wNum.onblur = () => {
      const parsed = Number(wNum.value);
      if (wNum.value.trim() === '' || !Number.isFinite(parsed)) {
        wNum.value = Math.max(minWpx, Math.min(maxWpx, dispW));
      }
    };
    hSl.oninput = () => {
      const nh = parseInt(hSl.value);
      hNum.value = nh;
      if (getLayerAspectLocked(layer) && baseW > 0 && baseH > 0) {
        const nw = Math.max(minWpx, Math.min(maxWpx, Math.round(nh * baseW / baseH)));
        wSl.value = nw; wNum.value = nw;
      }
      applyWH(parseInt(wNum.value), parseInt(hNum.value));
    };
    hNum.oninput = () => {
      if (hNum.value.trim() === '') return;
      const parsed = Number(hNum.value);
      if (!Number.isFinite(parsed)) return;
      const clampedH = Math.max(minHpx, Math.min(maxHpx, parsed));
      hSl.value = clampedH; hNum.value = clampedH;
      if (getLayerAspectLocked(layer) && baseW > 0 && baseH > 0) {
        const nw = Math.max(minWpx, Math.min(maxWpx, Math.round(clampedH * baseW / baseH)));
        wSl.value = nw; wNum.value = nw;
      }
      applyWH(parseInt(wNum.value), parseInt(hNum.value));
    };
    hNum.onblur = () => {
      const parsed = Number(hNum.value);
      if (hNum.value.trim() === '' || !Number.isFinite(parsed)) {
        hNum.value = Math.max(minHpx, Math.min(maxHpx, dispH));
      }
    };

    // Rotation
    const rotCtrl = mkSliderNum('Rot', -180, 180, 0.5, (d.rotation || 0).toFixed(1), 'ins-rot', null,
      v => {
        const l2 = layers.find(ll => ll.id === id); if (!l2 || l2.locked) return;
        const delta = v - (l2.data.rotation || 0);
        getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
          target.data.rotation = (target.data.rotation || 0) + delta;
          commitLayerData(target); saveCurrentLayerFormatLayout(target);
        });
        updateTransformOverlay(); updateInspectorHUD(l2);
      });
    body.appendChild(rotCtrl.row);

    // Opacity
    const opCtrl = mkSliderNum('Op', 0, 100, 1, Math.round((d.opacity ?? 1) * 100), 'ins-op-pct', null,
      v => {
        const l2 = layers.find(ll => ll.id === id); if (!l2 || l2.locked) return;
        getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
          target.data.opacity = v / 100; commitLayerData(target); saveCurrentLayerFormatLayout(target);
        });
        updateTransformOverlay(); updateInspectorHUD(l2);
      });
    // Add % suffix label
    const pctLbl = document.createElement('span'); pctLbl.className = 'tx-ratio'; pctLbl.textContent = '%';
    opCtrl.row.appendChild(pctLbl);
    body.appendChild(opCtrl.row);

    // Hidden compat input for inspApplyGeometry
    const oiH = document.createElement('input'); oiH.type = 'hidden'; oiH.id = 'ins-op';
    oiH.value = d.opacity ?? 1; body.appendChild(oiH);

    // Live HUD readout
    const hudDiv = document.createElement('div');
    hudDiv.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:2px;margin-top:6px;padding:5px 4px;background:rgba(8,14,24,0.8);border:1px solid rgba(245,158,11,0.1);border-radius:3px';
    hudDiv.innerHTML=`
      <div><div style="font-size:6px;letter-spacing:2px;color:rgba(255,255,255,0.4)">X</div><div id="hud-x" style="font-size:9px;color:#f59e0b">${Math.round(d.x)} px</div></div>
      <div><div style="font-size:6px;letter-spacing:2px;color:rgba(255,255,255,0.4)">Y</div><div id="hud-y" style="font-size:9px;color:#f59e0b">${Math.round(d.y)} px</div></div>
      <div><div style="font-size:6px;letter-spacing:2px;color:rgba(255,255,255,0.4)">SCALE</div><div id="hud-scale" style="font-size:9px;color:#f59e0b">${Math.round((d.scaleX||1)*100)}%</div></div>
      <div><div style="font-size:6px;letter-spacing:2px;color:rgba(255,255,255,0.4)">ROT</div><div id="hud-rot" style="font-size:9px;color:#f59e0b">${(d.rotation||0).toFixed(1)}°</div></div>`;
    body.appendChild(hudDiv);
  });

  // ── ROLE & RESPONSIVE ──
  mkSection('rolelayout', 'Role & Responsive', body => {
    const roleS = iSelect(LAYER_ROLES.map(r=>[r,r]), layer.role||'Custom');
    roleS.onchange = () => {
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
        target.role = roleS.value;
        target.anchor = guessLayerAnchor(target.role);
        target.responsiveMode = defaultResponsiveMode(target.role);
      });
      renderLayerTree();
      renderInspector(id);
      showToast(`Role → ${roleS.value} · ${selectedLayerCountLabel(getSelectedLayers(id, { unlockedOnly: true }).length)}`);
    };
    body.appendChild(iRow('Role', roleS));

    const rmS = iSelect(RESPONSIVE_MODES.map(m=>[m.value, m.label]), layer.responsiveMode || defaultResponsiveMode(layer.role||'Custom'));
    rmS.onchange = () => {
      const mode = rmS.value;
      const { w, h } = getCurrentCanvasSize();
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
        target.responsiveMode = mode;
        if (!target.settings) target.settings = {};
        if (typeof target.settings.autoPosition === 'undefined')
          target.settings.autoPosition = getDefaultAutoPositionForLayer(target, mode);
        applyModeWithAutoPosition(target, mode, w, h);
        saveCurrentLayerFormatLayout(target);
        commitLayerData(target);
      });
      updateTransformOverlay();
      updateInspectorHUD(layer);
      renderLayerTree();
      showToast(`${mode} → ${getCurrentCanvasSize().key} · ${selectedLayerCountLabel(getSelectedLayers(id, { unlockedOnly: true }).length)}`);
    };
    body.appendChild(iRow('Mode', rmS));

    // Auto-position toggle
    const apRow = document.createElement('div'); apRow.className='irow'; apRow.style.justifyContent='space-between';
    apRow.innerHTML=`<span class="ilbl" style="width:auto;font-size:7px;letter-spacing:1px;color:rgba(255,255,255,0.5)">Auto Pos</span>`;
    const apCb = document.createElement('input'); apCb.type='checkbox'; apCb.className='iinp';
    if (!layer.settings) layer.settings = {};
    apCb.checked = layer.settings.autoPosition !== false;
    apCb.title = 'When enabled, mode changes auto-center/refit the layer';
    apCb.onchange = () => {
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => {
        if (!target.settings) target.settings = {};
        target.settings.autoPosition = apCb.checked;
        saveCurrentLayerFormatLayout(target);
      });
      showToast('Auto position: ' + (apCb.checked ? 'on' : 'off'));
    };
    apRow.appendChild(apCb); body.appendChild(apRow);

    const respRow = document.createElement('div'); respRow.className='irow'; respRow.style.justifyContent='space-between';
    respRow.innerHTML=`<span class="ilbl" style="width:auto">Responsive</span>`;
    const respCb = document.createElement('input'); respCb.type='checkbox'; respCb.className='iinp'; respCb.checked=layer.responsive!==false;
    respCb.onchange=()=>{
      getSelectedLayers(id, { unlockedOnly: true }).forEach(target => { target.responsive = respCb.checked; });
      showToast('Responsive: ' + (respCb.checked ? 'on' : 'off'));
    };
    respRow.appendChild(respCb); body.appendChild(respRow);

    const snapBtn = document.createElement('button'); snapBtn.className='insp-apply-btn'; snapBtn.style.marginTop='4px';
    snapBtn.textContent='📷 Snapshot Layout';
    snapBtn.onclick=()=>{ snapshotSelectedLayer(currentFmtKey||'1:1'); renderInspector(id); };
    body.appendChild(snapBtn);

    // Set as AI Reference button
    const refRow = document.createElement('div'); refRow.style.cssText='display:flex;gap:3px;margin-top:4px';
    const setRefBtn = document.createElement('button'); setRefBtn.className='insp-apply-btn'; setRefBtn.style.flex='1';
    const isRef = aiReference && aiReference.id === layer.id;
    setRefBtn.textContent = isRef ? '⭐ AI Ref (active)' : '⭐ Set AI Ref';
    setRefBtn.style.borderColor = isRef ? 'rgba(245,158,11,0.7)' : '';
    setRefBtn.style.color = isRef ? '#f59e0b' : '';
    setRefBtn.onclick=()=>{ setAIReferenceLayer(layer); renderInspector(id); showToast('⭐ AI Reference set: ' + layer.name); };
    const clrRefBtn = document.createElement('button'); clrRefBtn.className='insp-apply-btn'; clrRefBtn.style='flex:none;padding:5px 8px;font-size:8px';
    clrRefBtn.textContent='✕ Ref'; clrRefBtn.title='Clear AI Reference';
    clrRefBtn.onclick=()=>{ clearAIReferenceLayerLocal(); renderInspector(id); showToast('AI Reference cleared'); };
    refRow.append(setRefBtn, clrRefBtn); body.appendChild(refRow);

    // Diagnostics
    const diagBtn = document.createElement('button'); diagBtn.className='insp-apply-btn'; diagBtn.style.marginTop='2px;font-size:7px';
    diagBtn.textContent='🔍 Check Mode Result'; diagBtn.style.cssText='width:100%;padding:4px;font-size:7px;border-color:rgba(167,139,250,0.35);color:#a78bfa;margin-top:2px';
    diagBtn.onclick=()=>{ checkModeResult(layer); };
    body.appendChild(diagBtn);

    // Show existing snapshots
    const snapInfo = document.createElement('div');
    snapInfo.style.cssText='font-size:7px;color:rgba(245,158,11,0.5);letter-spacing:1px;margin-top:2px';
    const existingSnaps = (layerSnapshots[layer.id]) ? Object.keys(layerSnapshots[layer.id]).join(', ') : '—';
    snapInfo.textContent = 'Snapshots: ' + existingSnaps;
    body.appendChild(snapInfo);
  });

  // ── TEXT PROPS (native text and text-bearing SVG layers) ──
  if (hasEditableText) {
    mkSection('textprops', 'Text', body => {
      const tp = layer.textProps;
      appendLayerTextEditors(body, layer, true);
      if (!tp) return;

      // Size + Spacing on same row
      const szRow = document.createElement('div'); szRow.className='irow';
      szRow.innerHTML=`<span class="ilbl">Sz / Sp</span>`;
      const fi=iHalf(tp.fontSize,'number',1); fi.id='ins-text-size';
      fi.oninput=()=>{ tp.fontSize=parseFloat(fi.value)||72; applyTextProps(layer); };
      const sep5=document.createElement('span'); sep5.className='isep'; sep5.textContent='/';
      const lsI=iHalf(tp.letterSpacing,'number',1);
      lsI.oninput=()=>{ tp.letterSpacing=parseFloat(lsI.value)||0; applyTextProps(layer); };
      szRow.append(fi,sep5,lsI); body.appendChild(szRow);

      const ffI=iInput(tp.fontFamily);
      ffI.oninput=()=>{ tp.fontFamily=ffI.value; applyTextProps(layer); };
      body.appendChild(iRow('Font', ffI));

      const taS=iSelect([['middle','Center'],['start','Left'],['end','Right']], tp.textAnchor);
      taS.onchange=()=>{ tp.textAnchor=taS.value; applyTextProps(layer); };
      body.appendChild(iRow('Align', taS));

      // Color, gradients and color effects are centralized in Smart Color Picker via each text badge.
    });
  }

  // ── PAINT: fills, strokes and gradient motion ──
  if (layer.type === 'svg' || layer.type === 'text') {
    mkSection('paint', 'Paint', body => {
      const paint = layer.paintSettings || (layer.paintSettings = {});
      const targets = layerPaintTargets(layer);
      function colorHex(value, fallback) {
        if (/^#[0-9a-f]{6}$/i.test(value || '')) return value;
        const rgb = String(value || '').match(/rgba?\(\s*(\d+)\D+(\d+)\D+(\d+)/i);
        if (rgb) return '#' + rgb.slice(1, 4).map(part => Number(part).toString(16).padStart(2, '0')).join('');
        return fallback;
      }
      function currentValue(attr) { return layerPaintColor(layer, attr); }
      function addColorRow(attr, label) {
        const row = document.createElement('div');
        row.className = 'paint-color-row';
        const title = document.createElement('span');
        title.className = 'ilbl'; title.textContent = label;
        const badge = document.createElement('button');
        badge.type = 'button'; badge.className = 'paint-color-badge';
        badge.title = 'Open embedded color picker';
        badge.style.background = attr === 'fill' && paint.gradient?.stops?.length
          ? 'linear-gradient(' + (paint.gradient.angle || 0) + 'deg, ' + paint.gradient.stops.map(stop => stop.hex + ' ' + ((Number(stop.pos) || 0) <= 1 ? Number(stop.pos) * 100 : Number(stop.pos)) + '%').join(',') + ')'
          : colorHex(currentValue(attr), attr === 'fill' ? '#ffffff' : '#000000');
        badge.setAttribute('aria-label', 'Choose ' + label.toLowerCase() + ' color');
        badge.onclick = () => openLayerColorPicker(id, attr);
        const native = document.createElement('input');
        native.type = 'color'; native.className = 'paint-native-color';
        native.value = colorHex(currentValue(attr), attr === 'fill' ? '#ffffff' : '#000000');
        native.dataset.paintNative = id + '-' + attr;
        native.title = 'Native color picker fallback';
        native.oninput = () => {
          badge.style.background = native.value;
          setLayerPaint(layer, attr, { hex: native.value, rgba: { r: parseInt(native.value.slice(1, 3), 16), g: parseInt(native.value.slice(3, 5), 16), b: parseInt(native.value.slice(5, 7), 16), a: 1 } }, false);
        };
        row.append(title, badge, native);
        body.appendChild(row);
      }
      addColorRow('fill', 'Fill');
      addColorRow('stroke', 'Stroke');

      const strokeRow = document.createElement('div');
      strokeRow.className = 'paint-stroke-row';
      const strokeLabel = document.createElement('span'); strokeLabel.className = 'ilbl'; strokeLabel.textContent = 'Width';
      const width = document.createElement('input'); width.type = 'number'; width.min = '0'; width.max = '60'; width.step = '0.5'; width.className = 'iinp-half';
      width.value = paint.strokeWidth ?? targets.find(item => item.hasAttribute('stroke-width'))?.getAttribute('stroke-width') ?? 1;
      width.oninput = () => {
        const amount = Number(width.value);
        if (!Number.isFinite(amount) || amount < 0) return;
        paint.strokeWidth = amount;
        applyLayerPaintSettings(layer); recordHistoryState();
      };
      strokeRow.append(strokeLabel, width);
      body.appendChild(strokeRow);

      // Gradient motion and color effects are edited in the shared picker.
    });
  }

  // ── TIMING ──
  mkSection('timing', 'Timing', body => {
    body.appendChild(speedControl(layer,rate=>{
      getSelectedLayers(layer.id,{unlockedOnly:true}).forEach(target=>{target.timing.speed=rate;target.timing.mode=target.type==='video'?'baked':'original';target.animMode='preserve';applyLayerTiming(target);});
      Timeline.syncNewLayer();Timeline.seek(Timeline.currentTime);syncTimingUI(layers,PROJECT_DURATION);recordHistoryState();
    },()=>offerAdjustedLayerEnd(getSelectedLayers(layer.id,{unlockedOnly:true}))));
    body.appendChild(timingDebug(layer,{timeline:Timeline,video:videoOverlays[layer.id]?.el,getDuration:()=>PROJECT_DURATION,svg:()=>svgDoc}));
    body.appendChild(createTimingUI(layer, { getDuration: () => PROJECT_DURATION, onChange: () => commitTimingEdit(layer), slider: true }));

    // Delay + Loop on same row
    const dlRow = document.createElement('div'); dlRow.className='irow';
    dlRow.innerHTML=`<span class="ilbl">Delay</span>`;
    const delI=iHalf((timing.delay||0).toFixed(2),'number',0.1);
    delI.classList.add('timing-number');
    delI.min = '0'; delI.max = String(timing.endTime);
    delI.setAttribute('aria-label', 'Layer delay / in point in seconds');
    delI.dataset.timeField = 'delay';
    dlRow.dataset.timingLayer = layer.id;
    delI.oninput=()=>{
      if (delI.value === '' || !Number.isFinite(delI.valueAsNumber)) return;
      timing.startTime = Math.max(0, Math.min(timing.endTime, delI.valueAsNumber));
      timing.delay = timing.startTime;
      commitTimingEdit(layer);
    };
    delI.onchange = () => { commitTimingEdit(layer); delI.value = timing.startTime.toFixed(2); };
    const separ3=document.createElement('span'); separ3.className='isep'; separ3.textContent='s';
    const loopLabel=document.createElement('span'); loopLabel.style.cssText='font-size:8px;color:#19E6FF;opacity:0.4;margin-left:4px;letter-spacing:1px';
    loopLabel.textContent=layer.type==='svg'?'Repeat composition':'Loop';
    const loopC=document.createElement('input'); loopC.type='checkbox'; loopC.className='iinp'; loopC.checked=!!timing.loop;
    loopC.onchange=()=>{
      timing.loop=loopC.checked;
      if(timing.loop&&layer.type==='svg'){ensureSvgSourceClock(layer);if(!timing.compositionLoopDuration&&timing.finiteSequenceDuration>0)timing.compositionLoopDuration=timing.finiteSequenceDuration;if(!timing.compositionLoopDuration)showToast('Set a source-time composition loop duration; individual animation periods are unchanged.',5000);}
      applyLayerTiming(layer); recordHistoryState(); Timeline.syncNewLayer();
    };
    dlRow.append(delI,separ3,loopLabel,loopC); body.appendChild(dlRow);
    if(layer.type==='svg'){
      const loopDuration=iHalf(timing.compositionLoopDuration||'','number',.1);loopDuration.min='.001';loopDuration.placeholder='source seconds';loopDuration.disabled=!!layer.locked;loopDuration.title='Complete source timeline loop boundary, in source seconds. Not the longest individual animation period.';
      loopDuration.onchange=()=>{const n=Number(loopDuration.value);if(n>0){timing.compositionLoopDuration=n;if(timing.loop)ensureSvgSourceClock(layer);}else delete timing.compositionLoopDuration;applyLayerTiming(layer);Timeline.syncNewLayer();recordHistoryState();};
      body.appendChild(iRow('Loop duration',loopDuration));
    }

    if (layer.type === 'svg'||layer.type==='video') {
      const amS=iSelect([['preserve','Preserve'],['fit','Fit Project'],['loop','Loop']], layer.animMode||'preserve');
      amS.onchange=()=>{layer.animMode=amS.value;if(amS.value!=='fit')layer.timing.loop=amS.value==='loop';applyAnimMode(layer);Timeline.syncNewLayer();renderInspector(layer.id);recordHistoryState();offerAdjustedLayerEnd([layer]);};
      const durDisp=document.createElement('span'); durDisp.style.cssText='font-size:7px;color:#19E6FF;opacity:0.3;margin-left:4px';
      const sourceDuration=sourceDurationFor(layer,videoOverlays[layer.id]?.el);
      durDisp.textContent=sourceDuration?sourceDuration.toFixed(2)+'s source':'Source duration unknown';
      const amRow = iRow('Mode', amS); amRow.appendChild(durDisp);
      body.appendChild(amRow);
    }
  });

  // ── ACTIONS ──
  mkSection('actions', 'Actions', body => {
    const row1=document.createElement('div'); row1.style.cssText='display:flex;gap:3px;margin-bottom:3px';
    body.appendChild(createExportControl({ layer: true, target: layer, svg: svgDoc, getName: getProjectName, onSave: (format, settings) => saveInFormat(format, id, settings) }));
    const dupBtn=document.createElement('button'); dupBtn.className='insp-apply-btn'; dupBtn.style.flex='1';
    dupBtn.textContent='⧉ Dup'; dupBtn.onclick=()=>executeLayerAction('duplicate', id);
    const libBtn=document.createElement('button'); libBtn.className='insp-apply-btn'; libBtn.style.flex='1';
    libBtn.textContent='⊕ Lib'; libBtn.onclick=()=>sendToLibrary(id);
    row1.append(dupBtn,libBtn); body.appendChild(row1);
    if (layer.type === 'video' || layer.type === 'image') {
      const keyBtn = document.createElement('button');
      keyBtn.className = 'insp-apply-btn';
      keyBtn.style.cssText = 'width:100%;margin-bottom:3px;border-color:rgba(52,211,153,0.45);color:#34d399';
      keyBtn.textContent = layer.chromaKey ? 'Restore Background' : layer.type === 'video' ? 'Remove BG (Auto)' : 'Remove BG (Pick Color)';
      keyBtn.title = 'Remove a green, white, black, or picked background color';
      keyBtn.onclick = () => layer.type === 'video' ? toggleVideoBackgroundRemoval(id) : toggleImageBackgroundRemoval(id);
      body.appendChild(keyBtn);
      const keyChoices = document.createElement('div');
      keyChoices.style.cssText = 'display:flex;gap:3px;margin-bottom:3px';
      [['green', 'Green'], ['white', 'White'], ['black', 'Black']].forEach(([color, label]) => {
        const colorBtn = document.createElement('button');
        colorBtn.className = 'insp-apply-btn';
        colorBtn.style.flex = '1';
        colorBtn.textContent = label;
        colorBtn.onclick = () => applyLayerBackgroundRemoval(id, color);
        keyChoices.appendChild(colorBtn);
      });
      const eyeBtn = document.createElement('button');
      eyeBtn.className = 'insp-apply-btn';
      eyeBtn.style.cssText = 'width:100%;margin-bottom:3px';
      eyeBtn.textContent = '◉ Eyedropper';
      eyeBtn.onclick = () => pickBackgroundColor(id);
      body.append(keyChoices, eyeBtn);
      const toleranceRow = document.createElement('div');
      toleranceRow.style.cssText = 'display:flex;align-items:center;gap:5px;margin:3px 0 5px';
      const toleranceLabel = document.createElement('span');
      toleranceLabel.style.cssText = 'font-size:8px;color:#19E6FF;white-space:nowrap';
      toleranceLabel.textContent = 'Tolerance';
      const toleranceSlider = document.createElement('input');
      toleranceSlider.type = 'range';
      toleranceSlider.min = '0';
      toleranceSlider.max = '100';
      toleranceSlider.value = String(layer.chromaTolerance ?? 50);
      toleranceSlider.disabled = !layer.chromaKey;
      toleranceSlider.style.cssText = 'flex:1;min-width:0;accent-color:#34d399';
      toleranceSlider.title = 'Higher values remove a wider range of colors around the selected background';
      const toleranceValue = document.createElement('span');
      toleranceValue.style.cssText = 'font-size:8px;color:#19E6FF;width:20px;text-align:right';
      toleranceValue.textContent = toleranceSlider.value;
      toleranceSlider.oninput = () => {
        layer.chromaTolerance = Number(toleranceSlider.value);
        toleranceValue.textContent = toleranceSlider.value;
        recordHistoryState();
        if (!layer.chromaKey) return;
        if (layer.type === 'video') {
          const overlay = videoOverlays[id];
          const frame = layer.mediaFrame || { width: svgWidth, height: svgHeight };
          if (overlay) drawChromaKeyedFrame(overlay.el, overlay.canvas, layer.chromaKey, frame.width, frame.height, layer.chromaTolerance);
        } else {
          const keyedImage = drawChromaKeyedImage(layer.mediaImage, layer.chromaKey, layer.chromaTolerance);
          if (keyedImage) layer.mediaElement.setAttribute('href', keyedImage);
        }
      };
      toleranceRow.append(toleranceLabel, toleranceSlider, toleranceValue);
      body.appendChild(toleranceRow);
    }
    const delBtn=document.createElement('button'); delBtn.className='insp-apply-btn';
    delBtn.style.cssText='width:100%;border-color:rgba(239,68,68,0.45);color:#f87171;margin-top:2px';
    delBtn.textContent='✕ Remove Layer'; delBtn.onclick=()=>executeLayerAction('delete', id);
    body.appendChild(delBtn);
  });
  syncTimingUI(layers, PROJECT_DURATION);
}

// Read inspector geometry fields and apply to layer model
window.inspApplyGeometry = function(id) {
  const layer = layers.find(l => l.id === id);
  if (!layer || layer.locked) return;
  const x   = parseFloat(document.getElementById('ins-x')?.value ?? layer.data.x);
  const y   = parseFloat(document.getElementById('ins-y')?.value ?? layer.data.y);
  const w   = parseFloat(document.getElementById('ins-w')?.value);
  const h   = parseFloat(document.getElementById('ins-h')?.value);
  const rot = parseFloat(document.getElementById('ins-rot')?.value ?? 0);
  const opPctEl = document.getElementById('ins-op-pct');
  const op  = opPctEl ? parseFloat(opPctEl.value) / 100 : parseFloat(document.getElementById('ins-op')?.value ?? layer.data.opacity);

  let baseW = svgWidth, baseH = svgHeight;
  try { const bb = layer.el.getBBox(); if(bb.width>0){baseW=bb.width/(layer.data.scaleX||1); baseH=bb.height/(layer.data.scaleY||1);} } catch(e){}
  let sx = isNaN(w)||baseW===0 ? (layer.data.scaleX||1) : w/baseW;
  let sy = isNaN(h)||baseH===0 ? (layer.data.scaleY||1) : h/baseH;

  // Apply safety clamping
  const clamped = clampScale(layer, isNaN(sx)?1:sx, isNaN(sy)?1:sy);
  const clampedPos = clampLayerPos(layer, isNaN(x)?0:x, isNaN(y)?0:y);

  layer.data.x        = clampedPos.x;
  layer.data.y        = clampedPos.y;
  layer.data.scaleX   = clamped.sx;
  layer.data.scaleY   = clamped.sy;
  layer.data.rotation = isNaN(rot) ? 0 : rot;
  layer.data.opacity  = isNaN(op) ? 1 : Math.max(0, Math.min(1, op));
  commitLayerData(layer);
  updateTransformOverlay();
  updateInspectorHUD(layer);
};

// ══════════════════════════════════════════════════════════
// SAFE TRANSFORM SYSTEM
// ══════════════════════════════════════════════════════════

// Config
const TX = {
  OVERFLOW: 0.08,
  MIN_PX:   16,
  MAX_SCALE: 5.0,
  SNAP_DIST: 8,             // softer snapping (was 20)
  HANDLE_R: 6,
  aspectLocked: false,      // legacy global fallback only
};

// Get the scale factor from SVG coords → screen px
function svgToScreen() {
  const wrap = document.getElementById('canvas-wrap');
  return wrap ? wrap.clientWidth / svgWidth : 1;
}

// Get bbox of a layer in SVG coordinate space
function getLayerBBox(layer) {
  if (!layer || !layer.el) return null;
  try {
    const bb = layer.data.crop || layer.el.getBBox();
    if (bb.width === 0 && bb.height === 0) {
      // fallback for empty / text
      return { x: layer.data.x, y: layer.data.y, width: 80, height: 40 };
    }
    return bb;
  } catch(e) {
    return { x: layer.data.x, y: layer.data.y, width: 80, height: 40 };
  }
}

// Get the safe region (SVG coords) — canvas with overflow allowance
function safeRegion(overflowFactor) {
  const ov = overflowFactor ?? TX.OVERFLOW;
  return {
    minX: -svgWidth  * ov,
    minY: -svgHeight * ov,
    maxX:  svgWidth  * (1 + ov),
    maxY:  svgHeight * (1 + ov),
  };
}

// Clamp a layer's x,y so it stays recoverable
function clampLayerPos(layer, x, y) {
  const bb = getLayerBBox(layer);
  if (!bb) return { x, y };
  const sx = Number.isFinite(Number(layer.data.scaleX)) && Number(layer.data.scaleX) > 0
    ? Number(layer.data.scaleX) : 1;
  const sy = Number.isFinite(Number(layer.data.scaleY)) && Number(layer.data.scaleY) > 0
    ? Number(layer.data.scaleY) : 1;
  const w = bb.width * sx;
  const h = bb.height * sy;
  const reg = safeRegion();
  // Ensure at least a slice of the object remains visible
  const minX = reg.minX - w + TX.MIN_PX;
  const maxX = reg.maxX - TX.MIN_PX;
  const minY = reg.minY - h + TX.MIN_PX;
  const maxY = reg.maxY - TX.MIN_PX;
  const safeX = Number.isFinite(Number(x)) ? Number(x) : Number(layer.data.x) || 0;
  const safeY = Number.isFinite(Number(y)) ? Number(y) : Number(layer.data.y) || 0;
  return {
    x: Math.max(minX, Math.min(maxX, safeX)),
    y: Math.max(minY, Math.min(maxY, safeY)),
  };
}

// Clamp scale
function clampScale(layer, sx, sy) {
  const bb = getLayerBBox(layer);
  const currentSX = Number(layer?.data?.scaleX);
  const currentSY = Number(layer?.data?.scaleY);
  const baseW = bb ? bb.width  / (Number.isFinite(currentSX) && currentSX > 0 ? currentSX : 1) : svgWidth;
  const baseH = bb ? bb.height / (Number.isFinite(currentSY) && currentSY > 0 ? currentSY : 1) : svgHeight;
  const minSX = baseW > 0 ? Math.max(0.001, TX.MIN_PX / baseW) : 0.01;
  const minSY = baseH > 0 ? Math.max(0.001, TX.MIN_PX / baseH) : 0.01;
  const requestedSX = Number.isFinite(Number(sx)) ? Number(sx) : (currentSX > 0 ? currentSX : minSX);
  const requestedSY = Number.isFinite(Number(sy)) ? Number(sy) : (currentSY > 0 ? currentSY : minSY);
  return {
    sx: Math.max(minSX, Math.min(TX.MAX_SCALE, requestedSX)),
    sy: Math.max(minSY, Math.min(TX.MAX_SCALE, requestedSY)),
  };
}

// ── Center layer in canvas (uses current canvas size) ──
window.centerLayer = function(id) {
  const layer = id ? layers.find(l => l.id === id) : null;
  if (!layer) return;
  const { w, h } = getCurrentCanvasSize();
  const bb = getLayerBBox(layer);
  if (!bb) return;
  const cx = w / 2 - (bb.width  * (layer.data.scaleX || 1)) / 2 - bb.x * (layer.data.scaleX || 1);
  const cy = h / 2 - (bb.height * (layer.data.scaleY || 1)) / 2 - bb.y * (layer.data.scaleY || 1);
  layer.data.x = cx;
  layer.data.y = cy;
  commitLayerData(layer);
  saveCurrentLayerFormatLayout(layer);
  updateTransformOverlay();
  updateInspectorHUD(layer);
  showToast('⊕ Centered');
};

// ── Fit layer to canvas (uses current canvas size) ──
window.fitLayer = function(id) {
  const layer = id ? layers.find(l => l.id === id) : null;
  if (!layer) return;
  const { w, h } = getCurrentCanvasSize();
  const bb = getLayerBBox(layer);
  if (!bb || bb.width === 0 || bb.height === 0) return;
  const scaleToFit = Math.min(w / bb.width, h / bb.height) * 0.9;
  const clamped = clampScale(layer, scaleToFit, scaleToFit);
  layer.data.scaleX = clamped.sx;
  layer.data.scaleY = clamped.sy;
  const bw = bb.width  * layer.data.scaleX;
  const bh = bb.height * layer.data.scaleY;
  layer.data.x = w / 2 - bw / 2 - bb.x * layer.data.scaleX;
  layer.data.y = h / 2 - bh / 2 - bb.y * layer.data.scaleY;
  commitLayerData(layer);
  saveCurrentLayerFormatLayout(layer);
  updateTransformOverlay();
  updateInspectorHUD(layer);
  showToast('⊡ Fit to canvas');
};

// ── Reset layer transform ──
window.resetLayer = function(id) {
  const layer = id ? layers.find(l => l.id === id) : null;
  if (!layer) return;
  layer.data = makeLayerData();
  commitLayerData(layer);
  saveCurrentLayerFormatLayout(layer);
  updateTransformOverlay();
  updateInspectorHUD(layer);
  showToast('↺ Transform reset');
};

// ── Frame selected ──
// Safe area visibility toggle
let safeAreaVisible = true;
window.toggleSafeAreaVis = function() {
  safeAreaVisible = !safeAreaVisible;
  const btn = document.getElementById('safe-area-btn');
  if (btn) { btn.style.opacity = safeAreaVisible ? '1' : '0.35'; }
  updateTransformOverlay();
};

window.toggleOverlayLines = function(btn) {
  const overlay = document.getElementById('transform-overlay');
  const hidden = overlay?.classList.toggle('lines-hidden');
  if (btn) {
    btn.textContent = hidden ? '⊞ Lines' : '⊟ Lines';
    btn.style.color = hidden ? 'rgba(245,158,11,0.5)' : 'rgba(56,189,248,0.8)';
  }
  // Rebuild the overlay immediately. Format changes and CSS sizing can leave
  // the SVG overlay one frame behind, making the toggle appear ineffective.
  updateCanvasSize();
  updateTransformOverlay();
  requestAnimationFrame(updateTransformOverlay);
};

window.frameSel = function() {
  if (selectedLayerId) executeLayerAction('fit');
  else showToast('Select a layer first');
};

window.resetAllLayers = function() {
  if (!layers.length) return showToast('No layers to reset');
  layers.forEach(layer => {
    if (!layer.locked) {
      layer.data = makeLayerData();
      commitLayerData(layer);
    }
  });
  updateTransformOverlay();
  if (selectedLayerId) renderInspector(selectedLayerId);
  renderLayerTree();
  showToast('↺ All unlocked layer transforms reset');
};

// ── Frame all layers ──
window.frameAll = function() {
  if (!layers.length) return;
  layers.forEach(l => { if (l.visible) fitLayer(l.id); });
};

// ── Bring back out-of-bounds layer ──
window.bringBackToView = function() {
  if (!selectedLayerId) return;
  executeLayerAction('bring-back');
  document.getElementById('bring-back-btn').classList.remove('show');
};

// ── Check if layer is out of bounds ──
function isLayerOOB(layer) {
  if (!layer) return false;
  const bb = getLayerBBox(layer);
  if (!bb) return false;
  const x = layer.data.x + bb.x * (layer.data.scaleX || 1);
  const y = layer.data.y + bb.y * (layer.data.scaleY || 1);
  const w = bb.width  * (layer.data.scaleX || 1);
  const h = bb.height * (layer.data.scaleY || 1);
  // Out of bounds if entirely outside canvas + overflow region
  const reg = safeRegion(TX.OVERFLOW + 0.05);
  return (x + w < reg.minX || x > reg.maxX || y + h < reg.minY || y > reg.maxY);
}

// ══════════════════════════════════════════════════════════
// TRANSFORM OVERLAY
// ══════════════════════════════════════════════════════════
let txDragState = null; // active drag on canvas
let suppressCanvasClickUntil = 0;
let handleMode = 'resize';
const cropTool = createCropTool({
  group: () => { const g=getSelectedTreeGroup();return g?getTreeGroupLayers(g):null; },
  selected: id => getSelectedLayers(id, {unlockedOnly:true}),
  commit: commitLayerData, save: saveCurrentLayerFormatLayout,
  overlay: updateTransformOverlay, scale: svgToScreen,
  invalidate: invalidateCompositeFormatLayouts,
  finished: () => { suppressCanvasClickUntil=performance.now()+180; }
});
function toggleHandleMode() {
  if(txDragState?.active)return;
  handleMode=handleMode==='resize'?'crop':'resize';
  const button=document.getElementById('handle-mode-btn');
  if(button){button.textContent=handleMode==='crop'?'⌗ Crop':'↔ Resize';button.setAttribute('aria-pressed',String(handleMode==='crop'));}
  document.getElementById('transform-overlay')?.classList.toggle('crop-mode',handleMode==='crop');
  renderInspector(selectedLayerId);updateTransformOverlay();
}
function renderCropInspector(body,layer) {cropTool.inspector(body,layer);}
function updateCropInputs(layer) {cropTool.updateInputs(layer);}
function startCropDrag(event,layer,pos,frame) {cropTool.drag(event,layer,pos,frame);}

function drawMultiSelectionFrame(txSvg, ns, actualFrame, lead, count, screenScale, groupLocked = false) {
  const frame = previewControlFrame(actualFrame, screenScale);
  const bbox = document.createElementNS(ns, 'rect');
  bbox.setAttribute('class', 'tx-bbox tx-multi-frame');
  bbox.setAttribute('x', frame.x);
  bbox.setAttribute('y', frame.y);
  bbox.setAttribute('width', Math.max(1, frame.width));
  bbox.setAttribute('height', Math.max(1, frame.height));
  txSvg.appendChild(bbox);

  const dragArea = document.createElementNS(ns, 'rect');
  dragArea.setAttribute('class', 'tx-multi-drag-area');
  dragArea.setAttribute('x', frame.x);
  dragArea.setAttribute('y', frame.y);
  dragArea.setAttribute('width', Math.max(1, frame.width));
  dragArea.setAttribute('height', Math.max(1, frame.height));
  dragArea.style.fill = 'transparent';
  dragArea.style.cursor = (lead.locked || groupLocked) ? 'not-allowed' : 'move';
  dragArea.style.pointerEvents = 'all';
  dragArea.addEventListener('pointerdown', event => {
    startBodyDrag(event, lead);
  });
  txSvg.appendChild(dragArea);

  const label = document.createElementNS(ns, 'text');
  label.setAttribute('class', 'tx-label tx-multi-label');
  label.setAttribute('x', frame.x + frame.width / 2);
  label.setAttribute('y', frame.y - 8 / screenScale);
  label.setAttribute('text-anchor', 'middle');
  label.style.fontSize = `${10 / screenScale}px`;
  label.textContent = `${count} layers · ${Math.round(actualFrame.width)} × ${Math.round(actualFrame.height)}`;
  txSvg.appendChild(label);

  const handles = [
    [frame.x, frame.y, 'nw-resize', 'tl'],
    [frame.x + frame.width / 2, frame.y, 'n-resize', 'tm'],
    [frame.x + frame.width, frame.y, 'ne-resize', 'tr'],
    [frame.x, frame.y + frame.height / 2, 'w-resize', 'ml'],
    [frame.x + frame.width, frame.y + frame.height / 2, 'e-resize', 'mr'],
    [frame.x, frame.y + frame.height, 'sw-resize', 'bl'],
    [frame.x + frame.width / 2, frame.y + frame.height, 's-resize', 'bm'],
    [frame.x + frame.width, frame.y + frame.height, 'se-resize', 'br'],
  ];
  handles.forEach(([x, y, cursor, pos]) => {
    const handle = document.createElementNS(ns, 'rect');
    handle.setAttribute('class', 'tx-handle tx-multi-handle');
    const size = TX.HANDLE_R / screenScale;
    handle.setAttribute('x', x - size);
    handle.setAttribute('y', y - size);
    handle.setAttribute('width', size * 2);
    handle.setAttribute('height', size * 2);
    handle.style.cursor = cursor;
    handle.dataset.pos = pos;
    handle.addEventListener('pointerdown', event =>
      startGroupHandleDrag(event, lead, pos, actualFrame)
    );
    txSvg.appendChild(handle);
  });

  const rotHandle = document.createElementNS(ns, 'circle');
  rotHandle.setAttribute('class', 'tx-handle tx-multi-handle');
  rotHandle.setAttribute('cx', frame.x + frame.width / 2);
  rotHandle.setAttribute('cy', frame.y - 22 / screenScale);
  rotHandle.setAttribute('r', TX.HANDLE_R / screenScale);
  rotHandle.style.cursor = 'grab';
  rotHandle.style.fill = '#19E6FF44';
  rotHandle.addEventListener('pointerdown', event =>
    startRotateDrag(event, lead, actualFrame)
  );
  txSvg.appendChild(rotHandle);

  const rotLine = document.createElementNS(ns, 'line');
  rotLine.setAttribute('x1', frame.x + frame.width / 2);
  rotLine.setAttribute('y1', frame.y);
  rotLine.setAttribute('x2', frame.x + frame.width / 2);
  rotLine.setAttribute('y2', frame.y - 22 / screenScale);
  rotLine.style.stroke = '#19E6FF';
  rotLine.style.strokeWidth = '1';
  rotLine.style.opacity = '0.4';
  rotLine.style.pointerEvents = 'none';
  txSvg.appendChild(rotLine);
}

function updateTransformOverlay() {
  const txSvg = document.getElementById('tx-svg');
  if (!txSvg) return;
  txSvg.innerHTML = '';
  const ns = 'http://www.w3.org/2000/svg';
  const s = svgToScreen(); // px per SVG unit
  // Use the exact same coordinate system as the artwork. Previously every
  // overlay point was frozen in screen pixels; the canvas then continued its
  // CSS resize animation after a format change, leaving the drag target behind.
  txSvg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  txSvg.setAttribute('preserveAspectRatio', 'none');

  // Draw safe zone outline (canvas boundary)
  const sz = document.createElementNS(ns, 'rect');
  sz.setAttribute('class', 'tx-safe-zone');
  sz.setAttribute('x', 0); sz.setAttribute('y', 0);
  sz.setAttribute('width', svgWidth); sz.setAttribute('height', svgHeight);
  txSvg.appendChild(sz);

  // Lightweight center axes make the preview easier to read without adding
  // another interactive surface over the artwork. They are controlled by
  // the Lines toggle through the .tx-axis class.
  const axisX = document.createElementNS(ns, 'line');
  axisX.setAttribute('class', 'tx-axis');
  axisX.setAttribute('x1', svgWidth / 2); axisX.setAttribute('x2', svgWidth / 2);
  axisX.setAttribute('y1', 0); axisX.setAttribute('y2', svgHeight);
  txSvg.appendChild(axisX);
  const axisY = document.createElementNS(ns, 'line');
  axisY.setAttribute('class', 'tx-axis');
  axisY.setAttribute('x1', 0); axisY.setAttribute('x2', svgWidth);
  axisY.setAttribute('y1', svgHeight / 2); axisY.setAttribute('y2', svgHeight / 2);
  txSvg.appendChild(axisY);

  // Draw inner safe area (configurable margins)
  if (safeAreaVisible) {
    const saX = SAFE_AREA.left  * svgWidth;
    const saY = SAFE_AREA.top   * svgHeight;
    const saW = svgWidth  * (1 - SAFE_AREA.left - SAFE_AREA.right);
    const saH = svgHeight * (1 - SAFE_AREA.top  - SAFE_AREA.bottom);
    const saRect = document.createElementNS(ns, 'rect');
    saRect.setAttribute('x', saX); saRect.setAttribute('y', saY);
    saRect.setAttribute('width', saW); saRect.setAttribute('height', saH);
    saRect.style.fill = 'none';
    saRect.style.stroke = '#9CFF2E';
    saRect.style.strokeWidth = '0.7';
    saRect.style.strokeDasharray = '4 6';
    saRect.style.opacity = '0.18';
    saRect.style.pointerEvents = 'none';
    txSvg.appendChild(saRect);
  }

  const selectedVisibleLayers = layers.filter(layer =>
    layer.visible && selectedLayerIds.has(layer.id)
  );
  const selectedGroup = getSelectedTreeGroup();
  const selectedFrameLayers = selectedGroup ? getTreeGroupLayers(selectedGroup) : selectedVisibleLayers;
  const multiSelectionFrame = selectedFrameLayers.length > 1;

  // For each visible layer draw bounding box lightly
  layers.forEach(layer => {
    if (!layer.visible) return;
    const bb = getLayerBBox(layer);
    if (!bb) return;
    const sx = layer.data.scaleX || 1, sy = layer.data.scaleY || 1;
    const ox = layer.data.x || 0, oy = layer.data.y || 0;
    const visibleFrame = rotationSnapshot(layer, bb, svgDoc).bounds;
    const rx = visibleFrame.x, ry = visibleFrame.y;
    const rw = visibleFrame.width, rh = visibleFrame.height;
    const isSelected = selectedLayerIds.has(layer.id) || layer.id === selectedLayerId;
    if (!isSelected) {
      if (!layerBoxesVisible) return;
      // faint outline for non-selected
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('class', 'tx-layer-outline');
      r.setAttribute('x', rx); r.setAttribute('y', ry);
      r.setAttribute('width', rw); r.setAttribute('height', rh);
      r.style.pointerEvents = 'none';
      txSvg.appendChild(r);
      return;
    }
    // Secondary members of a multi-selection get a clear outline. The
    // aggregate frame below owns the shared handles for the whole selection.
    if (multiSelectionFrame || layer.id !== selectedLayerId) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('class', 'tx-bbox tx-secondary');
      r.setAttribute('x', rx); r.setAttribute('y', ry);
      r.setAttribute('width', rw); r.setAttribute('height', rh);
      r.style.pointerEvents = 'none';
      txSvg.appendChild(r);
      return;
    }
    // Selected layer — draw full handle set
    const bbox = document.createElementNS(ns, 'rect');
    bbox.setAttribute('class', 'tx-bbox');
    bbox.setAttribute('x', rx); bbox.setAttribute('y', ry);
    bbox.setAttribute('width', rw); bbox.setAttribute('height', rh);
    txSvg.appendChild(bbox);

    // Transparent drag area for moving layer
    const dragArea = document.createElementNS(ns, 'rect');
    dragArea.setAttribute('x', rx); dragArea.setAttribute('y', ry);
    dragArea.setAttribute('width', rw); dragArea.setAttribute('height', rh);
    dragArea.style.fill = 'transparent';
    dragArea.style.cursor = layer.locked ? 'not-allowed' : 'move';
    dragArea.style.pointerEvents = 'all';
    dragArea.addEventListener('pointerdown', e => {
      if (e.target.closest('.tx-handle')) return;
      startBodyDrag(e, layer);
    });
    txSvg.appendChild(dragArea);

    // Dimension label
    const lblW = Math.round(bb.width  * sx);
    const lblH = Math.round(bb.height * sy);
    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('class', 'tx-label');
    lbl.setAttribute('x', rx + rw / 2);
    lbl.setAttribute('y', ry - 6 / s);
    lbl.setAttribute('text-anchor', 'middle');
    lbl.style.fontSize = `${10 / s}px`;
    lbl.textContent = `${lblW} × ${lblH}`;
    txSvg.appendChild(lbl);

    // 8 handles: TL T TR L R BL B BR
    const handles = [
      [rx,        ry,        'nw-resize', 'tl'],
      [rx+rw/2,   ry,        'n-resize',  'tm'],
      [rx+rw,     ry,        'ne-resize', 'tr'],
      [rx,        ry+rh/2,   'w-resize',  'ml'],
      [rx+rw,     ry+rh/2,   'e-resize',  'mr'],
      [rx,        ry+rh,     'sw-resize', 'bl'],
      [rx+rw/2,   ry+rh,     's-resize',  'bm'],
      [rx+rw,     ry+rh,     'se-resize', 'br'],
    ];
    handles.forEach(([hx, hy, cursor, pos]) => {
      const h = document.createElementNS(ns, 'rect');
      h.setAttribute('class', 'tx-handle');
      const sz2 = TX.HANDLE_R / s;
      h.setAttribute('x', hx - sz2); h.setAttribute('y', hy - sz2);
      h.setAttribute('width', sz2*2); h.setAttribute('height', sz2*2);
      h.style.cursor = cursor;
      h.dataset.pos = pos;
      h.addEventListener('pointerdown', e => startHandleDrag(e, layer, pos, bb));
      txSvg.appendChild(h);
    });

    // Rotation handle (above top center)
    const rotH = document.createElementNS(ns, 'circle');
    rotH.setAttribute('cx', rx + rw/2);
    rotH.setAttribute('cy', ry - 22 / s);
    rotH.setAttribute('r', TX.HANDLE_R / s);
    rotH.setAttribute('class', 'tx-handle');
    rotH.style.cursor = 'grab';
    rotH.style.fill = '#19E6FF44';
    rotH.addEventListener('pointerdown', e => startRotateDrag(e, layer));
    txSvg.appendChild(rotH);
    // Connecting line
    const rotLine = document.createElementNS(ns, 'line');
    rotLine.setAttribute('x1', rx + rw/2); rotLine.setAttribute('y1', ry);
    rotLine.setAttribute('x2', rx + rw/2); rotLine.setAttribute('y2', ry - 22 / s);
    rotLine.style.stroke = '#19E6FF'; rotLine.style.strokeWidth = '1'; rotLine.style.opacity = '0.4';
    rotLine.style.pointerEvents = 'none';
    txSvg.appendChild(rotLine);

    // Check OOB
    const oob = isLayerOOB(layer);
    const bbb = document.getElementById('bring-back-btn');
    if (bbb) bbb.classList.toggle('show', oob);
  });

  if (multiSelectionFrame) {
    const lead = selectedFrameLayers.find(layer => layer.id === selectedLayerId)
      || selectedFrameLayers[selectedFrameLayers.length - 1];
    const boxes = selectedFrameLayers.map(layer => { const b = rotationSnapshot(layer, getLayerBBox(layer), svgDoc).bounds; return {x:b.x,y:b.y,w:b.width,h:b.height}; });
    const frame = {
      x: Math.min(...boxes.map(box => box.x)),
      y: Math.min(...boxes.map(box => box.y)),
      width: Math.max(...boxes.map(box => box.x + box.w)) - Math.min(...boxes.map(box => box.x)),
      height: Math.max(...boxes.map(box => box.y + box.h)) - Math.min(...boxes.map(box => box.y)),
    };
    drawMultiSelectionFrame(txSvg, ns, frame, lead, selectedFrameLayers.length, s, selectedGroup && selectedFrameLayers.some(layer => layer.locked));
  }

  // Draw snap guides if dragging
  if (txDragState?.guides) {
    txDragState.guides.forEach(g => {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('class', 'tx-guide');
      if (g.dir === 'h') {
        line.setAttribute('x1', 0); line.setAttribute('x2', svgWidth);
        line.setAttribute('y1', g.pos); line.setAttribute('y2', g.pos);
      } else {
        line.setAttribute('y1', 0); line.setAttribute('y2', svgHeight);
        line.setAttribute('x1', g.pos); line.setAttribute('x2', g.pos);
      }
      txSvg.appendChild(line);
    });
  }
  refreshLayerActionUI();
}

// ── Canvas drag-to-move layer ──
function startBodyDrag(e, layer) {
  const selectedGroup = getSelectedTreeGroup();
  const groupTargets = selectedGroup ? getTreeGroupLayers(selectedGroup) : null;
  if (layer.locked || (groupTargets && groupTargets.some(target => target.locked))) return;
  e.preventDefault(); e.stopPropagation();
  const s = svgToScreen();
  const startMouseX = e.clientX, startMouseY = e.clientY;
  const startX = layer.data.x, startY = layer.data.y;
  const targets = groupTargets || getSelectedLayers(layer.id, { unlockedOnly: true });
  const groupFrame = groupTargets ? getCompositeLayerFrame(groupTargets) : null;
  const starts = new Map(targets.map(target => [target.id, { x: target.data.x, y: target.data.y }]));
  txDragState = { type: 'move', layer, guides: [], active: false, targets };

  function onMove(ev) {
    const dx = (ev.clientX - startMouseX) / s;
    const dy = (ev.clientY - startMouseY) / s;
    if (!txDragState.active) {
      const screenDist = Math.sqrt((ev.clientX-startMouseX)**2 + (ev.clientY-startMouseY)**2);
      if (screenDist < 3) return;
      txDragState.active = true;
      if (groupTargets) invalidateCompositeFormatLayouts(groupTargets);
    }
    let nx = startX + dx, ny = startY + dy;
    const bb = getLayerBBox(layer);
    const sx2 = layer.data.scaleX || 1, sy2 = layer.data.scaleY || 1;
    const guides = [];

    // Snap only when user explicitly holds Shift or snapEnabled toggle is on
    if (getSnapEnabled() || ev.shiftKey) {
      const findSnapDelta = (values, targets, dir) => {
        const threshold = TX.SNAP_DIST / s;
        let best = null;
        values.forEach(value => targets.forEach(pos => {
          const delta = pos - value;
          if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best.delta))) {
            best = { delta, dir, pos };
          }
        }));
        if (best) guides.push({ dir: best.dir, pos: best.pos });
        return best?.delta || 0;
      };
      const objY = groupFrame ? groupFrame.y + dy : ny + bb.y * sy2;
      const objX = groupFrame ? groupFrame.x + dx : nx + bb.x * sx2;
      const objW = groupFrame?.width || bb.width * sx2;
      const objH = groupFrame?.height || bb.height * sy2;
      ny += findSnapDelta(
        [objY, objY + objH / 2, objY + objH],
        [0, svgHeight / 2, svgHeight],
        'h'
      );
      nx += findSnapDelta(
        [objX, objX + objW / 2, objX + objW],
        [0, svgWidth / 2, svgWidth],
        'v'
      );
    } else {
      // Show guides visually only — no position correction
      const threshold = TX.SNAP_DIST * 2 / s;
      [0, svgHeight/2, svgHeight].forEach(yPos => {
        const objY = groupFrame ? groupFrame.y + dy : ny + bb.y * sy2;
        const objH = groupFrame?.height || bb.height * sy2;
        if (Math.abs(objY - yPos) < threshold || Math.abs(objY + objH - yPos) < threshold)
          guides.push({ dir:'h', pos: yPos });
      });
      [0, svgWidth/2, svgWidth].forEach(xPos => {
        const objX = groupFrame ? groupFrame.x + dx : nx + bb.x * sx2;
        const objW = groupFrame?.width || bb.width * sx2;
        if (Math.abs(objX - xPos) < threshold || Math.abs(objX + objW - xPos) < threshold)
          guides.push({ dir:'v', pos: xPos });
      });
    }

    const applied = groupFrame
      ? clampCompositeTranslation(groupFrame, nx - startX, ny - startY)
      : (() => { const clamped = clampLayerPos(layer, nx, ny); return { x: clamped.x - startX, y: clamped.y - startY }; })();
    const appliedDx = applied.x;
    const appliedDy = applied.y;
    targets.forEach(target => {
      const start = starts.get(target.id);
      target.data.x = start.x + appliedDx;
      target.data.y = start.y + appliedDy;
      commitLayerData(target);
      saveCurrentLayerFormatLayout(target);
    });
    txDragState.guides = guides;
    updateTransformOverlay();
    updateInspectorHUD(layer);
  }
  function onUp() {
    if (txDragState?.active) suppressCanvasClickUntil = performance.now() + 180;
    txDragState = null;
    updateTransformOverlay();
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
  }
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
}

// ── Handle-based scale drag — center-stable resizing ──
function startGroupHandleDrag(e, layer, pos, frame) {
  if (handleMode === 'crop') return startCropDrag(e, layer, pos, frame);
  const selectedGroup = getSelectedTreeGroup();
  const groupTargets = selectedGroup ? getTreeGroupLayers(selectedGroup) : null;
  if (layer.locked || (groupTargets && groupTargets.some(target => target.locked))) return;
  e.preventDefault(); e.stopPropagation(); e.target.setPointerCapture(e.pointerId);
  const screenScale = svgToScreen();
  const startMX = e.clientX, startMY = e.clientY;
  const startFrame = { ...frame };
  const targets = groupTargets || getSelectedLayers(layer.id, { unlockedOnly: true });
  const starts = new Map(targets.map(target => [
    target.id,
    {
      data: { ...target.data },
      bb: getLayerBBox(target),
      box: getLayerBox(target),
    }
  ]));

  const startRight = startFrame.x + startFrame.width;
  const startBottom = startFrame.y + startFrame.height;
  const pivotX = pos.includes('l') ? startRight : pos.includes('r') ? startFrame.x : startFrame.x + startFrame.width / 2;
  const pivotY = pos.includes('t') ? startBottom : pos.includes('b') ? startFrame.y : startFrame.y + startFrame.height / 2;
  const minWidth = Math.max(TX.MIN_PX, 1);
  const minHeight = Math.max(TX.MIN_PX, 1);
  let handleActive = false;

  function onMove(event) {
    if (!handleActive) {
      const distance = Math.hypot(event.clientX - startMX, event.clientY - startMY);
      if (distance < 3) return;
      handleActive = true;
      if (groupTargets) invalidateCompositeFormatLayouts(groupTargets);
    }

    const dx = (event.clientX - startMX) / screenScale;
    const dy = (event.clientY - startMY) / screenScale;
    let nextLeft = startFrame.x;
    let nextTop = startFrame.y;
    let nextRight = startRight;
    let nextBottom = startBottom;

    if (pos.includes('l')) nextLeft = Math.min(startRight - minWidth, startFrame.x + dx);
    if (pos.includes('r')) nextRight = Math.max(startFrame.x + minWidth, startRight + dx);
    if (pos.includes('t')) nextTop = Math.min(startBottom - minHeight, startFrame.y + dy);
    if (pos.includes('b')) nextBottom = Math.max(startFrame.y + minHeight, startBottom + dy);

    let factorX = (nextRight - nextLeft) / Math.max(startFrame.width, 1);
    let factorY = (nextBottom - nextTop) / Math.max(startFrame.height, 1);
    if (event.shiftKey) {
      const factor = Math.abs(factorX - 1) >= Math.abs(factorY - 1) ? factorX : factorY;
      factorX = factorY = Math.max(0.001, factor);
      if (pos.includes('l')) nextLeft = startRight - startFrame.width * factorX;
      if (pos.includes('r')) nextRight = startFrame.x + startFrame.width * factorX;
      if (pos.includes('t')) nextTop = startBottom - startFrame.height * factorY;
      if (pos.includes('b')) nextBottom = startFrame.y + startFrame.height * factorY;
    }

    if (groupTargets) {
      factorX = clampCompositeScale(targets, 'x', factorX);
      factorY = clampCompositeScale(targets, 'y', factorY);
      targets.forEach(target => {
        const start = starts.get(target.id);
        if (!start?.bb || !start.box) return;
        const nextScaleX = start.data.scaleX * factorX;
        const nextScaleY = start.data.scaleY * factorY;
        const nextBoxX = pivotX + (start.box.x - pivotX) * factorX;
        const nextBoxY = pivotY + (start.box.y - pivotY) * factorY;
        target.data.scaleX = nextScaleX; target.data.scaleY = nextScaleY;
        target.data.x = nextBoxX - start.bb.x * nextScaleX;
        target.data.y = nextBoxY - start.bb.y * nextScaleY;
        commitLayerData(target);
        saveCurrentLayerFormatLayout(target);
      });
    } else {
      targets.forEach(target => {
        const start = starts.get(target.id);
        if (!start?.bb || !start.box) return;
        const nextScale = clampScale(target, start.data.scaleX * factorX, start.data.scaleY * factorY);
        const actualFactorX = nextScale.sx / Math.max(start.data.scaleX, 0.0001);
        const actualFactorY = nextScale.sy / Math.max(start.data.scaleY, 0.0001);
        const nextBoxX = pivotX + (start.box.x - pivotX) * actualFactorX;
        const nextBoxY = pivotY + (start.box.y - pivotY) * actualFactorY;
        target.data.scaleX = nextScale.sx; target.data.scaleY = nextScale.sy;
        target.data.x = nextBoxX - start.bb.x * nextScale.sx;
        target.data.y = nextBoxY - start.bb.y * nextScale.sy;
        const safe = clampLayerPos(target, target.data.x, target.data.y);
        target.data.x = safe.x; target.data.y = safe.y;
        commitLayerData(target);
        saveCurrentLayerFormatLayout(target);
      });
    }
    updateTransformOverlay();
    updateInspectorHUD(layer);
  }

  function onUp() {
    if (handleActive) suppressCanvasClickUntil = performance.now() + 180;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
  }

  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
}

function startHandleDrag(e, layer, pos, bb) {
  if (handleMode === 'crop') return startCropDrag(e, layer, pos);
  if (layer.locked) return;
  e.preventDefault(); e.stopPropagation(); e.target.setPointerCapture(e.pointerId);
  const s = svgToScreen();
  const startMX = e.clientX, startMY = e.clientY;
  const startSX = layer.data.scaleX || 1, startSY = layer.data.scaleY || 1;
  const startX  = layer.data.x, startY = layer.data.y;
  const baseW = bb.width || 1, baseH = bb.height || 1;
  const targets = getSelectedLayers(layer.id, { unlockedOnly: true });
  const starts = new Map(targets.map(target => [target.id, {
    x: target.data.x, y: target.data.y,
    scaleX: target.data.scaleX || 1, scaleY: target.data.scaleY || 1
  }]));

  // Compute center in SVG coords at drag start
  const startCX = startX + (bb.x + baseW / 2) * startSX;
  const startCY = startY + (bb.y + baseH / 2) * startSY;

  const pivotX = pos.includes('l') ? startX + (bb.x + baseW) * startSX
    : pos.includes('r') ? startX + bb.x * startSX : startCX;
  const pivotY = pos.includes('t') ? startY + (bb.y + baseH) * startSY
    : pos.includes('b') ? startY + bb.y * startSY : startCY;

  let handleActive = false;
  function onMove(ev) {
    if (!handleActive) {
      const screenDist = Math.sqrt((ev.clientX-startMX)**2 + (ev.clientY-startMY)**2);
      if (screenDist < 3) return;
      handleActive = true;
    }
    const dx = (ev.clientX - startMX) / s;
    const dy = (ev.clientY - startMY) / s;
    let dsx = 0, dsy = 0;
    if (pos.includes('r')) dsx =  dx / baseW;
    if (pos.includes('l')) dsx = -dx / baseW;
    if (pos.includes('b')) dsy =  dy / baseH;
    if (pos.includes('t')) dsy = -dy / baseH;
    let nsx = startSX + dsx;
    let nsy = startSY + dsy;
    if (getLayerAspectLocked(layer)) {
      // Lock the current visual ratio. Using baseW/baseH here mixes the SVG
      // geometry ratio with the transform scale and causes handle mismatch
      // whenever scaleX and scaleY are not both 1.
      const scaleRatio = startSY / Math.max(startSX, 0.0001);
      if (Math.abs(dsx) >= Math.abs(dsy)) {
        nsx = nsx;
        nsy = nsx * scaleRatio;
      } else {
        nsy = nsy;
        nsx = nsy / Math.max(scaleRatio, 0.0001);
      }
    }
    const clamped = clampScale(layer, nsx, nsy);
    const factorX = clamped.sx / startSX;
    const factorY = clamped.sy / startSY;
    targets.forEach(target => {
      const start = starts.get(target.id);
      const targetScale = clampScale(target, start.scaleX * factorX, start.scaleY * factorY);
      const actualFactorX = targetScale.sx / start.scaleX;
      const actualFactorY = targetScale.sy / start.scaleY;
      target.data.scaleX = targetScale.sx;
      target.data.scaleY = targetScale.sy;
      target.data.x = pivotX + (start.x - pivotX) * actualFactorX;
      target.data.y = pivotY + (start.y - pivotY) * actualFactorY;
      commitLayerData(target);
      saveCurrentLayerFormatLayout(target);
    });
    updateTransformOverlay();
    updateInspectorHUD(layer);
  }
  function onUp() {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
  }
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
}

// ── Rotation drag ──
function startRotateDrag(e, layer, frame = null) {
  const selectedGroup = getSelectedTreeGroup();
  const groupTargets = selectedGroup ? getTreeGroupLayers(selectedGroup) : null;
  if (layer.locked || (groupTargets && groupTargets.some(target => target.locked))) return;
  const targets = groupTargets || getSelectedLayers(layer.id, { unlockedOnly: true });
  if (!targets.length) return;
  const startPoint = canvasPointFromEvent(e);
  if (!startPoint) return;
  e.preventDefault(); e.stopPropagation();
  // Measure once, before changing any transform. The pivot never follows the
  // changing axis-aligned bounds during this gesture.
  const starts = new Map(targets.map(target => [target.id, rotationSnapshot(target, getLayerBBox(target), svgDoc)]));
  const pivot = targets.length === 1 ? starts.get(targets[0].id).center : rotationPivot([...starts.values()]);
  const startAngle = Number(layer.data.rotation) || 0;
  let previousAngle = Math.atan2(startPoint.y-pivot.y,startPoint.x-pivot.x)*180/Math.PI;
  let accumulated = 0, moved = false;
  function onMove(event) {
    if (event.pointerId !== e.pointerId) return;
    const point = canvasPointFromEvent(event); if (!point) return;
    const angle = Math.atan2(point.y-pivot.y,point.x-pivot.x)*180/Math.PI;
    accumulated += shortestAngleDelta(previousAngle,angle); previousAngle = angle;
    const delta = event.shiftKey ? Math.round((startAngle+accumulated)/15)*15-startAngle : accumulated;
    if (!moved && Math.abs(delta)<0.000001) return;
    if (!moved && groupTargets) invalidateCompositeFormatLayouts(groupTargets);
    moved = true;
    txDragState = {active:true};
    for (const target of targets) {
      Object.assign(target.data, rotateAroundPivot(starts.get(target.id),pivot,delta));
      commitLayerData(target); saveCurrentLayerFormatLayout(target);
    }
    updateTransformOverlay(); updateInspectorHUD(layer);
  }
  function onUp(event) {
    if (event.pointerId !== e.pointerId) return;
    if (moved) { suppressCanvasClickUntil = performance.now()+180; recordHistoryState(); }
    txDragState = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
    updateTransformOverlay();
  }
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
}

function canvasPointFromEvent(event) {
  const wrap = document.getElementById('canvas-wrap');
  const rect = wrap?.getBoundingClientRect();
  if (!rect?.width || !rect?.height) return null;
  return {
    x: (event.clientX - rect.left) * svgWidth / rect.width,
    y: (event.clientY - rect.top) * svgHeight / rect.height
  };
}

/** Visible layers beneath a preview point, ordered from front to back. */
function getLayersAtCanvasPoint(point) {
  if (!point) return [];
  return [...layers].reverse().filter(layer => {
    if (!layer.visible) return false;
    if (!isLayerActiveAtTime(layer, Timeline.currentTime)) return false;
    const box = getLayerBox(layer);
    return point.x >= box.x && point.x <= box.x + box.w &&
      point.y >= box.y && point.y <= box.y + box.h;
  });
}

/**
 * Resolve a preview event back to the layer element that was actually
 * painted below the pointer. The transform overlay sits above the artwork
 * while a layer is selected, so event.target alone is not enough: use the
 * complete hit-test stack and walk each node back to its registered layer.
 */
function layerForPreviewNode(node) {
  let current = node;
  while (current && current !== document) {
    // Most layers are registered as a <g>, but imported/project SVGs can
    // expose a <path> (or another SVG element) as the layer root. Resolve
    // both the exact root and any descendant shape back to its owning layer.
    const layer = layers.find(item =>
      item.el === current || item.el?.contains?.(current)
    );
    if (layer) return layer;
    current = current.parentNode;
  }
  return null;
}

function getPreviewLayerAtEvent(event) {
  const direct = layerForPreviewNode(event?.target);
  if (direct && direct.visible && isLayerActiveAtTime(direct, Timeline.currentTime)) {
    return direct;
  }

  // The transform overlay can be the direct event target. elementsFromPoint
  // still exposes the SVG artwork beneath it, allowing a click on an
  // overlapping layer to select the visible item rather than the selected
  // layer's transparent drag rectangle.
  const stack = typeof document.elementsFromPoint === 'function'
    ? document.elementsFromPoint(event.clientX, event.clientY)
    : [];
  for (const node of stack) {
    const layer = layerForPreviewNode(node);
    if (layer && layer.visible && isLayerActiveAtTime(layer, Timeline.currentTime)) {
      return layer;
    }
  }
  return null;
}

function selectAdjacentLayer(fromId = selectedLayerId, direction = 1) {
  const treeOrder = [...layers].reverse();
  if (!treeOrder.length) return null;
  const currentIndex = treeOrder.findIndex(layer => layer.id === fromId);
  const startIndex = currentIndex >= 0 ? currentIndex : (direction > 0 ? -1 : 0);
  const targetIndex = (startIndex + direction + treeOrder.length) % treeOrder.length;
  const target = treeOrder[targetIndex];
  selectLayer(target.id);
  showToast(`${direction > 0 ? '↓' : '↑'} ${target.name} · ${direction > 0 ? 'next' : 'previous'} in layer tree`);
  return target;
}

function selectNextLayerInTree(fromId = selectedLayerId) {
  return selectAdjacentLayer(fromId, 1);
}

function selectPreviousLayerInTree(fromId = selectedLayerId) {
  return selectAdjacentLayer(fromId, -1);
}

function selectPreviewLayer(event, cycleBelow = false, fallbackToTree = false, cycleFromId = selectedLayerId) {
  // A normal preview click selects the layer actually under the pointer and
  // goes through the same multi-selection path as the Project Tree. Ctrl/Cmd
  // therefore toggles a preview layer without destroying tree selection.
  if (!cycleBelow) {
    const paintedLayer = getPreviewLayerAtEvent(event);
    if (paintedLayer) {
      ptSelect(paintedLayer.id, event);
      showToast(event?.ctrlKey || event?.metaKey
        ? `${selectedLayerIds.has(paintedLayer.id) ? 'Added' : 'Removed'} ${paintedLayer.name}`
        : `Selected ${paintedLayer.name}`);
      return;
    }
  }

  const hits = getLayersAtCanvasPoint(canvasPointFromEvent(event));
  if (!hits.length) {
    if (cycleBelow && fallbackToTree) selectNextLayerInTree(cycleFromId);
    else if (!cycleBelow) selectLayer(null);
    return;
  }
  let target = hits[0];
  if (cycleBelow) {
    const currentIndex = hits.findIndex(layer => layer.id === cycleFromId);
    if (hits.length === 1 && currentIndex === 0 && fallbackToTree) {
      selectNextLayerInTree(cycleFromId);
      return;
    }
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % hits.length : 0;
    target = hits[nextIndex];
  }
  if (cycleBelow) {
    // Overlap cycling is intentionally a single-layer navigation gesture.
    selectLayer(target.id);
  } else {
    // If the browser did not expose a painted SVG node (for example, an
    // empty/transparent layer), keep the normal preview click semantics and
    // preserve Ctrl/Cmd multi-selection.
    ptSelect(target.id, event);
  }
  showToast(cycleBelow && hits.length > 1
    ? `↓ ${target.name} (${hits.indexOf(target) + 1}/${hits.length})`
    : `Selected ${target.name}`);
}

// ── Canvas selection: click selects; Shift-click/double-click cycles overlap ──
function setupCanvasClickSelect() {
  const wrap = document.getElementById('canvas-wrap');
  if (!wrap) return;
  wrap.title = 'Click to select · Ctrl/Cmd-click for multiple · Shift-click cycles overlap';
  const isCanvasSurface = event => event.target.closest('#svg-container, #transform-overlay');
  let clickSequenceStartSelection = null;

  // Remember the selection before the first component click. Native click
  // events fire before dblclick, so this stable base lets repeated
  // double-clicks continue deeper instead of jumping back to the front.
  wrap.addEventListener('pointerdown', event => {
    if (event.button === 0 && event.detail <= 1 && isCanvasSurface(event)) {
      clickSequenceStartSelection = selectedLayerId;
    }
  }, true);

  wrap.addEventListener('click', event => {
    if (performance.now() < suppressCanvasClickUntil) return;
    if (!isCanvasSurface(event) || event.target.closest('.tx-handle')) return;
    if (event.shiftKey) {
      selectPreviewLayer(event, true, true);
      return;
    }
    selectPreviewLayer(event, false);
  });
  wrap.addEventListener('dblclick', event => {
    if (!isCanvasSurface(event) || event.shiftKey || event.target.closest('.tx-handle')) return;
    event.preventDefault();
    event.stopPropagation();
    selectPreviewLayer(event, true, true, clickSequenceStartSelection);
    clickSequenceStartSelection = selectedLayerId;
  });
}

function applyAnchorModeToLayer(layer, mode, quiet = false) {
  if (!layer || layer.locked || !ANCHOR_MODE_MAP[mode]) return;
  layer.responsiveMode = mode;
  positionLayerAtAnchor(layer, getAnchorForMode(mode), svgWidth, svgHeight);
  commitLayerData(layer);
  saveCurrentLayerFormatLayout(layer);
  if (!quiet) {
    updateTransformOverlay();
    updateInspectorHUD(layer);
    renderInspector(layer.id);
    renderLayerTree();
    showToast(`${ANCHOR_LABELS[layer.anchor]} anchored`);
  }
}

function refreshLayerActionUI() {
  const selected = getSelectedLayers(selectedLayerId);
  const editable = selected.filter(layer => !layer.locked);
  const selectedGroup = getSelectedTreeGroup();
  const groupLocked = selectedGroup && getTreeGroupLayers(selectedGroup).some(layer => layer.locked);
  const layer = layers.find(l => l.id === selectedLayerId);
  document.querySelectorAll('#canvas-action-rail [data-layer-action]').forEach(button => {
    button.disabled = editable.length === 0 || !!groupLocked;
    button.classList.toggle('active', selected.length > 0 && selected.every(item => button.dataset.layerAction === item.responsiveMode));
  });
  document.querySelectorAll('#layer-context-menu [data-layer-action^="anchor-"]').forEach(button => {
    button.classList.toggle('active', !!layer && button.dataset.layerAction === layer.responsiveMode);
  });
}

function executeLayerAction(action, layerId = selectedLayerId) {
  // Navigation is available even when the current layer is locked.
  if (action === 'next' || action === 'previous') {
    const target = action === 'next'
      ? selectNextLayerInTree(layerId)
      : selectPreviousLayerInTree(layerId);
    if (!target) showToast('No layers to navigate');
    refreshLayerActionUI();
    return;
  }

  const targets = getSelectedLayers(layerId);
  if (!targets.length) return showToast('Select a layer first');
  const editable = targets.filter(layer => !layer.locked);
  let affectedCount = editable.length;
  const lead = layers.find(layer => layer.id === selectedLayerId) || targets[targets.length - 1];
  const selectedGroup = getSelectedTreeGroup();
  const groupTargets = selectedGroup ? getTreeGroupLayers(selectedGroup) : null;
  const { w, h } = getCurrentCanvasSize();
  if (selectedGroup && groupTargets.some(layer => layer.locked)) return showToast('Unlock every layer in the group first');

  if (action === 'fit-selection') {
    if (!editable.length) return showToast('Unlock a selected layer first');
    const fitting = groupTargets || editable;
    invalidateCompositeFormatLayouts(fitting);
    const patches = fitSelectionPatches(fitting.map(layer => ({ data: layer.data, box: getLayerBBox(layer) })), w, h);
    fitting.forEach((layer, i) => Object.assign(layer.data, patches[i]));
    fitting.forEach(layer => { commitLayerData(layer); saveCurrentLayerFormatLayout(layer); });
  } else if (action.startsWith('anchor-')) {
    if (selectedGroup) applyCompositeResponsiveMode(groupTargets, action, w, h);
    else editable.forEach(layer => applyAnchorModeToLayer(layer, action, true));
  } else if (['fill', 'fit', 'stretch'].includes(action)) {
    if (selectedGroup) applyCompositeResponsiveMode(groupTargets, action, w, h);
    else editable.forEach(layer => {
      layer.responsiveMode = action;
      applyModeWithAutoPosition(layer, action, w, h);
      commitLayerData(layer);
      saveCurrentLayerFormatLayout(layer);
    });
  } else {
    switch (action) {
      case 'center':
        if (selectedGroup) applyCompositeResponsiveMode(groupTargets, 'center', w, h);
        else editable.forEach(layer => centerLayerInCanvas(layer, w, h));
        break;
      case 'reset':
        editable.forEach(layer => { layer.data = makeLayerData(); commitLayerData(layer); saveCurrentLayerFormatLayout(layer); });
        break;
      case 'bring-back':
        if (selectedGroup) applyCompositeResponsiveMode(groupTargets, 'bring-back', w, h);
        else editable.forEach(layer => { centerLayerInSafeArea(layer, w, h); saveCurrentLayerFormatLayout(layer); });
        break;
      case 'duplicate': {
        const sourceIds = targets.map(layer => layer.id);
        const newIds = [];
        sourceIds.forEach(id => {
          const duplicate = duplicateLayer(id, { select: false, quiet: true });
          if (duplicate) newIds.push(duplicate.id);
        });
        selectedLayerIds = new Set(newIds);
        selectedLayerId = newIds[newIds.length - 1] || null;
        selectionAnchorId = selectedLayerId;
        if (selectedGroup && newIds.length > 1) makeLayerGroup(newIds, nextLayerName(selectedGroup.name, layerGroups, true));
        affectedCount = newIds.length;
        break;
      }
      case 'lock': {
        const shouldLock = targets.some(layer => !layer.locked);
        targets.forEach(layer => { layer.locked = shouldLock; });
        affectedCount = targets.length;
        break;
      }
      case 'visibility': {
        const shouldShow = targets.some(layer => !layer.visible);
        targets.forEach(layer => {
          layer.visible = shouldShow;
          layer.el.style.display = shouldShow ? '' : 'none';
          if (layer.onVisibilityChange) layer.onVisibilityChange(shouldShow);
        });
        affectedCount = targets.length;
        break;
      }
      case 'delete':
        showConfirm(
          `Remove ${selectedLayerCountLabel(targets.length)}? This cannot be undone.`,
          () => {
            targets.map(layer => layer.id).forEach(removeLayer);
            renderInspector(selectedLayerId);
            updateTransformOverlay();
          }
        );
        return;
    }
  }

  renderLayerTree();
  renderInspector(selectedLayerId);
  updateTransformOverlay();
  if (lead && selectedLayerIds.has(lead.id)) updateInspectorHUD(lead);
  const skipped = targets.length - editable.length;
  showToast(`${action === 'fit-selection' ? 'Fit selection' : action === 'fit' ? 'Contain' : action} applied to ${selectedLayerCountLabel(affectedCount)}${skipped && affectedCount === editable.length ? ` · ${skipped} locked skipped` : ''}`);
  refreshLayerActionUI();
}

function setupLayerActionMenus() {
  const rail = document.getElementById('canvas-action-rail');
  const menu = document.getElementById('layer-context-menu');
  const viewer = document.getElementById('viewer-area');
  const layerList = document.getElementById('layer-list');
  if (!rail || !menu || !viewer || !layerList) return;

  let contextLayerId = null;
  const hide = () => { menu.hidden = true; contextLayerId = null; };
  const show = (event, layerId) => {
    const layer = layers.find(l => l.id === layerId);
    if (!layer) return;
    event.preventDefault();
    contextLayerId = layer.id;
    if (!selectedLayerIds.has(layer.id)) selectLayer(layer.id);
    else if (selectedLayerId !== layer.id) {
      selectedLayerId = layer.id;
      renderLayerTree(); renderInspector(layer.id); updateTransformOverlay();
    }
    document.getElementById('layer-context-title').textContent = layer.name;
    menu.hidden = false;
    refreshLayerActionUI();
    const menuW = menu.offsetWidth;
    const menuH = menu.offsetHeight;
    menu.style.left = `${Math.max(6, Math.min(event.clientX, window.innerWidth - menuW - 6))}px`;
    menu.style.top = `${Math.max(6, Math.min(event.clientY, window.innerHeight - menuH - 6))}px`;
  };

  rail.addEventListener('click', event => {
    const button = event.target.closest('[data-layer-action]');
    if (button && !button.disabled) executeLayerAction(button.dataset.layerAction);
  });
  menu.addEventListener('click', event => {
    const button = event.target.closest('[data-layer-action]');
    if (!button) return;
    const action = button.dataset.layerAction;
    const layerId = contextLayerId;
    hide();
    if (action === 'edit-settings') openLayerSettings(layerId);
    else executeLayerAction(action, layerId);
  });
  viewer.addEventListener('contextmenu', event => {
    if (event.target.closest('#canvas-action-rail')) return;
    if (selectedLayerId) show(event, selectedLayerId);
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !event.target.closest('#layer-context-menu')) hide();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  window.addEventListener('blur', hide);
  refreshLayerActionUI();
}

function setupTreeContextMenu() {
  const list = document.getElementById('layer-list');
  const menu = document.getElementById('tree-context-menu');
  if (!list || !menu) return;
  const hide = () => { menu.hidden = true; contextGroupId = null; };
  list.addEventListener('contextmenu', event => {
    const groupHead = event.target.closest('.pt-group-head');
    const groupWrap = groupHead?.closest('.pt-group-wrap[data-group-id]');
    const item = event.target.closest('.pt-item-wrap[data-id]');
    const group = groupWrap && layerGroups.find(entry => entry.id === groupWrap.dataset.groupId);
    if (!group && !item) return;
    event.preventDefault();
    contextGroupId = group?.id || null;
    if (group) selectLayerGroup(group);
    else if (!selectedLayerIds.has(item.dataset.id)) selectLayer(item.dataset.id);
    const title = document.getElementById('tree-context-title');
    if (title) title.textContent = group ? group.name : `${selectedLayerIds.size} selected`;
    menu.querySelector('[data-tree-action=ungroup]').disabled = !group;
    menu.querySelector('[data-tree-action=group]').disabled = selectedLayerIds.size < 2;
    menu.querySelector('[data-tree-action=paste-selected]').disabled = !internalLayerClipboard.length;
    const width = menu.offsetWidth, height = menu.offsetHeight;
    menu.style.left = `${Math.max(6, Math.min(event.clientX, innerWidth - width - 6))}px`;
    menu.style.top = `${Math.max(6, Math.min(event.clientY, innerHeight - height - 6))}px`;
    menu.hidden = false;
  });
  menu.addEventListener('click', event => {
    const button = event.target.closest('[data-tree-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.treeAction;
    const groupId = contextGroupId;
    hide();
    if (action === 'move-up') moveTreeSelection(1, groupId);
    else if (action === 'move-down') moveTreeSelection(-1, groupId);
    else if (action === 'group') makeLayerGroup([...selectedLayerIds]);
    else if (action === 'ungroup') ungroupLayers(groupId);
    else if (action === 'edit') groupId ? renameTreeGroup(layerGroups.find(g => g.id === groupId)) : openLayerSettings(selectedLayerId);
    else if (action === 'copy') copySelectedLayers();
    else if (action === 'paste-selected') pasteSelectedLayers();
    else if (action === 'paste-system') pasteFromSystemClipboard();
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !event.target.closest('#tree-context-menu')) hide();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
    const target = event.target instanceof Element ? event.target : document.body;
    const command = event.ctrlKey || event.metaKey;
    if (!command || target.closest('input,textarea,select,[contenteditable=true]')) return;
    if (event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) window.redo(); else window.undo();
    } else if (event.key.toLowerCase() === 'y') {
      event.preventDefault(); window.redo();
    } else if (event.key.toLowerCase() === 'c' && target.closest('#layer-list, #canvas-wrap')) {
      event.preventDefault(); copySelectedLayers();
    } else if (event.key.toLowerCase() === 'v' && target.closest('#layer-list, #canvas-wrap')) {
      event.preventDefault();
      if (internalLayerClipboard.length) pasteSelectedLayers(); else pasteFromSystemClipboard();
    }
  });
}

// ── Update inspector HUD ──
function updateInspectorHUD(layer) {
  if (!layer) return;
  const d = layer.data;
  if (handleMode === 'crop') { updateCropInputs(layer); return; }
  // HUD read-outs
  const xd = document.getElementById('hud-x'); if (xd) xd.textContent = Math.round(d.x) + ' px';
  const yd = document.getElementById('hud-y'); if (yd) yd.textContent = Math.round(d.y) + ' px';
  const sd = document.getElementById('hud-scale'); if (sd) sd.textContent = Math.round((d.scaleX || 1) * 100) + '%';
  const rd = document.getElementById('hud-rot'); if (rd) rd.textContent = ((d.rotation || 0)).toFixed(1) + '°';
  // Geometry inputs
  const xi = document.getElementById('ins-x'); if (xi) xi.value = Math.round(d.x);
  const yi = document.getElementById('ins-y'); if (yi) yi.value = Math.round(d.y);
  const ri = document.getElementById('ins-rot'); if (ri) ri.value = (d.rotation || 0).toFixed(1);
  const oi = document.getElementById('ins-op'); if (oi) oi.value = d.opacity ?? 1;
  const opPct = document.getElementById('ins-op-pct'); if (opPct) opPct.value = Math.round((d.opacity ?? 1) * 100);
  // W/H
  let dispW = Math.round(svgWidth * (d.scaleX || 1));
  let dispH = Math.round(svgHeight * (d.scaleY || 1));
  try {
    const bb = getLayerBBox(layer);
    if (bb.width > 0) {
      dispW = Math.round(bb.width * (d.scaleX || 1));
      dispH = Math.round(bb.height * (d.scaleY || 1));
    }
  } catch(e) {}
  const wi = document.getElementById('ins-w'); if (wi) wi.value = dispW;
  const hi = document.getElementById('ins-h'); if (hi) hi.value = dispH;
}

// ══════════════════════════════════════════════════════════
// AUTO-POSITION HELPERS
// ══════════════════════════════════════════════════════════

function getSafeAreaRect(W, H) {
  return {
    x: SAFE_AREA.left * W,
    y: SAFE_AREA.top  * H,
    w: W * (1 - SAFE_AREA.left - SAFE_AREA.right),
    h: H * (1 - SAFE_AREA.top  - SAFE_AREA.bottom),
  };
}

function centerLayerInCanvas(layer, targetW, targetH) {
  const box = getLayerBox(layer);
  layer.data.x += targetW / 2 - (box.x + box.w / 2);
  layer.data.y += targetH / 2 - (box.y + box.h / 2);
  commitLayerData(layer);
}

function centerLayerInSafeArea(layer, targetW, targetH) {
  const safe = getSafeAreaRect(targetW, targetH);
  const box  = getLayerBox(layer);
  layer.data.x += (safe.x + safe.w / 2) - (box.x + box.w / 2);
  layer.data.y += (safe.y + safe.h / 2) - (box.y + box.h / 2);
  commitLayerData(layer);
}

// ── keepLayerVisibleInSafeArea ──
function keepLayerVisibleInSafeArea(layer, W, H) {
  const safe = (typeof getSafeAreaRect === 'function') ? getSafeAreaRect(W, H) : { x: W*0.08, y: H*0.08, w: W*0.84, h: H*0.84 };
  let b = getLayerBox(layer);
  const outside = b.x + b.w < 0 || b.y + b.h < 0 || b.x > W || b.y > H;
  if (outside) {
    layer.data.x += safe.x + safe.w / 2 - (b.x + b.w / 2);
    layer.data.y += safe.y + safe.h / 2 - (b.y + b.h / 2);
    return;
  }
  const margin = 8;
  b = getLayerBox(layer);
  if (b.x < safe.x - margin) layer.data.x += safe.x - b.x;
  if (b.y < safe.y - margin) layer.data.y += safe.y - b.y;
  if (b.x + b.w > safe.x + safe.w + margin) layer.data.x -= (b.x + b.w) - (safe.x + safe.w);
  if (b.y + b.h > safe.y + safe.h + margin) layer.data.y -= (b.y + b.h) - (safe.y + safe.h);
}

function centerLayerUsingBBox(layer, bb, cx, cy) {
  const sx = Number(layer.data.scaleX || 1);
  const sy = Number(layer.data.scaleY || 1);
  layer.data.x = cx - (bb.x * sx) - (bb.width * sx) / 2;
  layer.data.y = cy - (bb.y * sy) - (bb.height * sy) / 2;
}

/**
 * Recalculate the layer origin from its visual center after a format change.
 * SVG layer data stores the group's origin, not its visible center, so simply
 * scaling x/y leaves layers offset whenever the canvas aspect ratio changes.
 */
function recalculateCenterAxes(layer, bb, centerX, centerY, scaleX = layer.data.scaleX, scaleY = layer.data.scaleY) {
  layer.data.scaleX = Number(scaleX || 1);
  layer.data.scaleY = Number(scaleY || 1);
  centerLayerUsingBBox(layer, bb, centerX, centerY);
}

function fitContainFromCapture(layer, cap, targetW, targetH, padding = 0.92) {
  const bb = cap.box.bb;
  const rawW = Math.max(1, bb.width);
  const rawH = Math.max(1, bb.height);
  const s = Math.min(targetW / rawW, targetH / rawH) * padding;

  recalculateCenterAxes(layer, bb, targetW / 2, targetH / 2, s, s);
}

function stretchFromCapture(layer, cap, targetW, targetH) {
  const bb = cap.box.bb;
  const rawW = Math.max(1, bb.width);
  const rawH = Math.max(1, bb.height);

  recalculateCenterAxes(layer, bb, targetW / 2, targetH / 2, targetW / rawW, targetH / rawH);
}

function horizontalStretchFromCapture(layer, cap, targetW, targetH) {
  fitContainFromCapture(layer, cap, targetW, targetH, 0.96);

  const bb = cap.box.bb;
  const after = getLayerBox(layer);
  if (after.w > 0) layer.data.scaleX *= targetW / after.w;
  recalculateCenterAxes(layer, bb, targetW / 2, targetH / 2, layer.data.scaleX, layer.data.scaleY);
}

function verticalStretchFromCapture(layer, cap, targetW, targetH) {
  fitContainFromCapture(layer, cap, targetW, targetH, 0.96);

  const bb = cap.box.bb;
  const after = getLayerBox(layer);
  if (after.h > 0) layer.data.scaleY *= targetH / after.h;
  recalculateCenterAxes(layer, bb, targetW / 2, targetH / 2, layer.data.scaleX, layer.data.scaleY);
}

function coverFromCapture(layer, cap, targetW, targetH) {
  const bb = cap.box.bb;
  const rawW = Math.max(1, bb.width);
  const rawH = Math.max(1, bb.height);
  const s = Math.max(targetW / rawW, targetH / rawH);
  recalculateCenterAxes(layer, bb, targetW / 2, targetH / 2, s, s);
}

function preserveMinimumStroke(layer) {
  try {
    layer.el.querySelectorAll('line,path,rect,circle,polyline,polygon').forEach(el => {
      const sw = parseFloat(el.getAttribute('stroke-width') || el.style.strokeWidth || '1');
      if (sw > 0 && sw < 1) el.setAttribute('stroke-width', '1');
      el.setAttribute('vector-effect', 'non-scaling-stroke');
    });
  } catch {}
}

function convertLogoTextMoveOnly(layer, cap, newW, newH) {
  const bb = cap.box.bb;
  const newCx = cap.centerXRatio * newW;
  const newCy = cap.centerYRatio * newH;

  recalculateCenterAxes(layer, bb, newCx, newCy, cap.box.sx, cap.box.sy);

  keepLayerVisibleInSafeArea(layer, newW, newH);
}

/**
 * Keep foreground artwork close to the 1:1 composition when the canvas
 * changes. Fitting every layer to the entire target canvas makes small
 * artwork jump dramatically on portrait and banner formats.
 */
function preserveForegroundComposition(layer, cap, oldW, oldH, newW, newH) {
  const bb = cap.box.bb;
  const ratioScale = Math.min(1, newW / Math.max(oldW, 1), newH / Math.max(oldH, 1));
  let sx = cap.box.sx * ratioScale;
  let sy = cap.box.sy * ratioScale;

  // If a very wide/tall format would still push foreground artwork outside
  // the safe area, scale it down without changing its visual proportions.
  const safeW = newW * (1 - SAFE_AREA.left - SAFE_AREA.right);
  const safeH = newH * (1 - SAFE_AREA.top - SAFE_AREA.bottom);
  const scaledW = Math.max(1, bb.width * sx);
  const scaledH = Math.max(1, bb.height * sy);
  const safeScale = Math.min(1, safeW / scaledW, safeH / scaledH);
  sx *= safeScale;
  sy *= safeScale;

  recalculateCenterAxes(
    layer,
    bb,
    cap.centerXRatio * newW,
    cap.centerYRatio * newH,
    sx,
    sy
  );
  keepLayerVisibleInSafeArea(layer, newW, newH);
}

function isCanvasSizedLayer(cap, oldW, oldH) {
  return cap.box.w >= oldW * 0.78 || cap.box.h >= oldH * 0.78;
}

function applyHardcodedFormatConversion(layer, cap, oldW, oldH, newW, newH) {
  const responsiveMode = layer.responsiveMode || getDefaultModeForLayer(layer);
  if (responsiveMode.startsWith('anchor-')) {
    layer.data.scaleX = cap.box.sx;
    layer.data.scaleY = cap.box.sy;
    positionLayerAtAnchor(layer, getAnchorForMode(responsiveMode, layer.anchor), newW, newH);
    return;
  }

  const family = getLayerFamily(layer);
  if (family === 'logo' || family === 'text') {
    preserveForegroundComposition(layer, cap, oldW, oldH, newW, newH);
    return;
  }

  if (family === 'background') {
    // Backgrounds are the one case where cropping is intentional.
    coverFromCapture(layer, cap, newW, newH);
    return;
  }

  if (family === 'frame' || family === 'effect') {
    if (isCanvasSizedLayer(cap, oldW, oldH)) {
      // Full-canvas decoration/effects follow the canvas edges.
      recalculateCenterAxes(
        layer,
        cap.box.bb,
        newW / 2,
        newH / 2,
        cap.box.sx * (newW / Math.max(oldW, 1)),
        cap.box.sy * (newH / Math.max(oldH, 1))
      );
    } else {
      preserveForegroundComposition(layer, cap, oldW, oldH, newW, newH);
    }
    preserveMinimumStroke(layer);
    return;
  }

  preserveForegroundComposition(layer, cap, oldW, oldH, newW, newH);
}

// ── applySelectedLayerMode: apply mode to selected layer using current canvas ──
function applySelectedLayerMode(mode) {
  const layer = layers.find(l => l.id === selectedLayerId);
  if (!layer) { showToast('Select a layer first'); return; }
  const { w, h, key } = getCurrentCanvasSize();
  applyModeWithAutoPosition(layer, mode, w, h);
  layer.responsiveMode = mode;
  saveCurrentLayerFormatLayout(layer);
  commitLayerData(layer);
  updateTransformOverlay();
  updateInspectorHUD(layer);
  renderLayerTree();
  showToast(`${mode.toUpperCase()} → ${key}`);
}

function getDefaultModeForLayer(layer) {
  const family = getLayerFamily(layer);
  if (family === 'background') return 'fill';
  if (family === 'logo')       return 'anchor-c';
  if (family === 'text')       return 'screen-space';
  if (family === 'frame')      return 'fit';
  if (family === 'effect')     return 'fill';
  return 'fit';
}

function getDefaultAutoPositionForLayer(layer, mode) {
  if (['fill','stretch','horizontal-stretch','vertical-stretch','cover','fit','fixed'].includes(mode)) return true;
  if (isLogoLike(layer) || isTextLike(layer)) return false;
  return true;
}

function applyCompositeResponsiveMode(targets, mode, targetW, targetH, { invalidateFormats = true } = {}) {
  if (!targets.length || targets.some(layer => layer.locked)) return false;
  if (invalidateFormats) invalidateCompositeFormatLayouts(targets);
  const frame = getCompositeLayerFrame(targets);
  if (!frame) return false;
  let factorX = 1, factorY = 1, x = frame.x, y = frame.y;
  if (mode === 'fill' || mode === 'stretch') {
    factorX = targetW / frame.width; factorY = targetH / frame.height; x = 0; y = 0;
  } else if (mode === 'fit' || mode === 'uniform-scale') {
    factorX = factorY = Math.min(targetW / frame.width, targetH / frame.height);
    x = (targetW - frame.width * factorX) / 2; y = (targetH - frame.height * factorY) / 2;
  } else if (mode === 'cover') {
    factorX = factorY = Math.max(targetW / frame.width, targetH / frame.height);
    x = (targetW - frame.width * factorX) / 2; y = (targetH - frame.height * factorY) / 2;
  } else if (mode === 'horizontal-stretch') {
    factorX = targetW / frame.width; x = 0; y = (targetH - frame.height) / 2;
  } else if (mode === 'vertical-stretch') {
    factorY = targetH / frame.height; x = (targetW - frame.width) / 2; y = 0;
  } else if (mode === 'center') {
    x = (targetW - frame.width) / 2; y = (targetH - frame.height) / 2;
  } else if (mode.startsWith('anchor-')) {
    const anchor = getAnchorForMode(mode, targets.at(-1).anchor || 'top-left');
    const lead = targets.at(-1);
    const marginX = Math.max(0, Number(lead.marginXPct ?? 0.05));
    const marginY = Math.max(0, Number(lead.marginYPct ?? 0.04));
    const position = anchorToAbs(anchor, marginX, marginY, frame.width / targetW, frame.height / targetH, targetW, targetH);
    x = position.x; y = position.y;
    targets.forEach(layer => { layer.anchor = anchor; layer.responsiveMode = mode; });
  } else if (mode === 'bring-back' || mode === 'fixed' || mode === 'screen-space') {
    const offset = clampCompositeTranslation(frame, 0, 0);
    x += offset.x; y += offset.y;
  }
  if (!mode.startsWith('anchor-') && !['center', 'bring-back'].includes(mode)) targets.forEach(layer => { layer.responsiveMode = mode; });
  transformCompositeLayers(targets, frame, x, y, factorX, factorY);
  return true;
}

function applyModeWithAutoPosition(layer, mode, targetW, targetH) {
  if (!layer.settings) layer.settings = {};

  const cap = captureLayerGeometry(layer, targetW, targetH);

  if (mode === 'fill' || mode === 'stretch') {
    stretchFromCapture(layer, cap, targetW, targetH);
    return;
  }
  if (mode === 'horizontal-stretch') {
    horizontalStretchFromCapture(layer, cap, targetW, targetH);
    return;
  }
  if (mode === 'vertical-stretch') {
    verticalStretchFromCapture(layer, cap, targetW, targetH);
    return;
  }
  if (mode === 'cover') {
    coverFromCapture(layer, cap, targetW, targetH);
    return;
  }
  if (mode === 'fit' || mode === 'uniform-scale') {
    fitContainFromCapture(layer, cap, targetW, targetH);
    return;
  }
  if (mode === 'fixed') {
    layer.data.scaleX = cap.box.sx;
    layer.data.scaleY = cap.box.sy;
    keepLayerVisibleInSafeArea(layer, targetW, targetH);
    return;
  }
  if (mode === 'screen-space') {
    // Preserve visual size; move with screen
    layer.data.scaleX = cap.box.sx;
    layer.data.scaleY = cap.box.sy;
    keepLayerVisibleInSafeArea(layer, targetW, targetH);
    return;
  }
  if (mode.startsWith('anchor-')) {
    layer.data.scaleX = cap.box.sx;
    layer.data.scaleY = cap.box.sy;
    positionLayerAtAnchor(layer, getAnchorForMode(mode, layer.anchor), targetW, targetH);
    return;
  }
  layer.data.scaleX = cap.box.sx;
  layer.data.scaleY = cap.box.sy;
  keepLayerVisibleInSafeArea(layer, targetW, targetH);
}

/** Apply current responsive mode immediately to a single layer using current canvas */
function applyResponsiveModeNow(layer) {
  if (!layer || !svgDoc) return;
  const { w, h } = getCurrentCanvasSize();
  const mode = layer.responsiveMode || getDefaultModeForLayer(layer);
  applyModeWithAutoPosition(layer, mode, w, h);
  updateTransformOverlay();
  updateInspectorHUD(layer);
  saveCurrentLayerFormatLayout(layer);
}

// Legacy stubs
window.liveEditLayer = function(id) { inspApplyGeometry(id); };
window.applyEditPanel = function(id) { inspApplyGeometry(id); };

// Wrappers for inline onclick handlers that need selectedLayerId
window.dupSelected     = () => { closeMenus(); if(selectedLayerId) executeLayerAction('duplicate'); };
window.delSelected     = () => { closeMenus(); if(selectedLayerId) executeLayerAction('delete'); };
window.centerSelected  = () => { closeMenus(); if(selectedLayerId) executeLayerAction('center'); };

window.exportLayerSVG = function(id) {
  return saveInFormat('svg', id);
};

function selectLayer(id) {
  clearTextSelection();
  selectedLayerId = id;
  selectedLayerIds.clear();
  if (id) selectedLayerIds.add(id);
  selectionAnchorId = id || null;
  renderLayerTree();
  renderInspector(id);
  updateTransformOverlay();
}

function toggleVisibility(id) {
  const layer = layers.find(l => l.id === id);
  if (!layer) return;
  layer.visible = !layer.visible;
  layer.el.style.display = layer.visible ? '' : 'none';
  if (layer.onVisibilityChange) layer.onVisibilityChange(layer.visible);
  renderLayerTree();
}

function toggleEditPanel(id) {
  openEditLayerId = (openEditLayerId === id) ? null : id;
  renderLayerTree();
}

function startRename(id, nameEl) {
  const layer = layers.find(l => l.id === id);
  if (!layer) return;
  const inp = document.createElement('input');
  inp.className = 'layer-name-input';
  inp.value = layer.name;
  nameEl.replaceWith(inp);
  inp.focus();
  inp.select();
  const commit = () => {
    layer.name = inp.value.trim() || layer.name;
    renderLayerTree();
  };
  inp.onblur = commit;
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') commit(); };
}

function moveLayer(id, dir) {
  const idx = layers.findIndex(l => l.id === id);
  if (idx < 0) return;
  const newIdx = idx - dir; // tree is reversed display; dir=−1 means visually up=SVG later
  if (newIdx < 0 || newIdx >= layers.length) return;
  const tmp = layers[idx]; layers[idx] = layers[newIdx]; layers[newIdx] = tmp;
  // reorder in DOM
  const parent = layers[0].el.parentNode;
  layers.forEach(l => parent.appendChild(l.el));
  renderLayerTree();
}

function confirmRemoveLayer(id) {
  const layer = layers.find(l => l.id === id);
  showConfirm(
    `Remove layer "${layer?.name}"? This cannot be undone.`,
    () => removeLayer(id)
  );
}

function removeLayer(id) {
  const layer = layers.find(l => l.id === id);
  if (!layer) return;
  layer.el.remove();
  const retained = historyEnabled && [...historyPast, ...historyFuture, historySnapshot].filter(Boolean).some(state => state.layers.some(item => item.ref === layer));
  if (retained) {
    historyDetachedLayers.add(layer);
    const overlay = videoOverlays[id];
    if (overlay) { overlay.el.pause(); overlay.el.style.display = 'none'; overlay.canvas.style.display = 'none'; removeVideoVolumeControl(id); }
  } else if (layer.onRemove) layer.onRemove();
  layers = layers.filter(l => l.id !== id);
  selectedLayerIds.delete(id);
  removeLayerFromGroups(id);
  if (selectionAnchorId === id) selectionAnchorId = null;
  if (selectedLayerId === id) {
    selectedLayerId = [...layers].reverse().find(l => selectedLayerIds.has(l.id))?.id || null;
    selectionAnchorId = selectedLayerId;
    renderInspector(selectedLayerId);
  }
  if (openEditLayerId === id) openEditLayerId = null;
  renderLayerTree();
}

window.newLayer = function() { showLayerTypeDialog(); };

window.addBlankSvgLayer = function() {
  if (!svgDoc) return;
  const id = 'layer-svg-' + Date.now().toString(36);
  const g = document.createElementNS('http://www.w3.org/2000/svg','g'); g.id = id;
  (svgDoc.getElementById('root-wrapper')||svgDoc).appendChild(g);
  const layer = { id, name: 'SVG Layer', type: 'svg', visible: true, locked: false, el: g, data: makeLayerData(), timing: makeLayerTiming(), animMode: 'preserve', svgDuration: 0, role: 'Custom', anchor: 'top-left', responsiveMode: 'uniform-scale', marginXPct: 0.05, marginYPct: 0.04, responsive: true };
  layers.push(layer); selectLayer(id); renderLayerTree();
};

window.addTextLayer = function() {
  if (!svgDoc) return;
  const layer = createTextLayer({ content: 'New Text', fontSize: 72 });
  layer.name = 'Text Layer';
  selectLayer(layer.id); renderLayerTree();
};

function showLayerTypeDialog() {
  showConfirm(
    'Add: SVG (blank), Text, or cancel. Use Import for file-based layers.',
    null,
    [
      { label: '▣ Blank SVG', action: () => {
        const id = 'layer-svg-' + Date.now().toString(36);
        const g = document.createElementNS('http://www.w3.org/2000/svg','g');
        g.id = id;
        (svgDoc.getElementById('root-wrapper')||svgDoc).appendChild(g);
        const layer = { id, name: 'SVG Layer', type: 'svg', visible: true, locked: false, el: g, data: makeLayerData(), timing: makeLayerTiming(), animMode: 'preserve', svgDuration: 0 };
        layers.push(layer);
        selectLayer(id);
        renderLayerTree();
      }},
      { label: '𝐓 Text Layer', action: () => {
        const layer = createTextLayer({ content: 'New Text', fontSize: 72 });
        layer.name = 'Text Layer';
        selectLayer(layer.id);
        renderLayerTree();
      }}
    ]
  );
}

window.triggerImportG = function() { document.getElementById('file-input-g').click(); };
window.triggerImportLayer = function() { document.getElementById('file-input-layer').click(); };
window.triggerAIVisualImport = function() { document.getElementById('ai-visual-file-input')?.click(); };

window.importGFile = function(event) {
  const file = event.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    if (!svgDoc) return;
    const layer = importSvgAsLayer(e.target.result, file.name.replace('.svg',''));
    if (layer) { selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer(); }
  };
  reader.readAsText(file);
  event.target.value = '';
};

function repositionVideoOverlays() {
  layers.forEach(layer => {
    if (!layer.mediaSize || !layer.mediaElement) return;
    layer.mediaFrame = fitImportedMediaFrame(layer.mediaSize.width, layer.mediaSize.height);
    const frame = layer.mediaFrame;
    layer.mediaElement.setAttribute('x', frame.x);
    layer.mediaElement.setAttribute('y', frame.y);
    layer.mediaElement.setAttribute('width', frame.width);
    layer.mediaElement.setAttribute('height', frame.height);
    if (layer.type === 'image') layer.mediaElement.setAttribute('preserveAspectRatio', 'none');
  });
  Object.entries(videoOverlays).forEach(([id, overlay]) => {
    const layer = layers.find(item => item.id === id);
    if (layer) applyDataToVideo(overlay.el, layer.data, layer.mediaFrame, overlay.canvas);
  });
}

window.importLayerFile = function(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (!svgDoc) { showToast('Create a project before importing media'); return; }
  const ext = file.name.split('.').pop().toLowerCase();
  const isSvg = ext === 'svg' || file.type === 'image/svg+xml';
  const isVideo = ['webm','mp4','mov'].includes(ext) || file.type.startsWith('video/');
  const isImage = !isSvg && (file.type.startsWith('image/') || ['png','jpg','jpeg','webp','gif','avif','bmp'].includes(ext));
  if (!isVideo && !isImage && !isSvg) { showToast('Unsupported file type'); return; }

  if (isVideo) {
    const url = URL.createObjectURL(file);
    const id = 'layer-video-' + Date.now().toString(36);
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    g.id = id;
    const label = document.createElementNS('http://www.w3.org/2000/svg','title');
    label.textContent = file.name;
    g.appendChild(label);
    const frameRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    frameRect.setAttribute('x', '0');
    frameRect.setAttribute('y', '0');
    frameRect.setAttribute('width', svgWidth);
    frameRect.setAttribute('height', svgHeight);
    frameRect.setAttribute('fill', 'none');
    frameRect.setAttribute('stroke', 'none');
    frameRect.setAttribute('pointer-events', 'none');
    g.appendChild(frameRect);
    (svgDoc?.getElementById('root-wrapper') || svgDoc)?.appendChild(g);

    const wrap = document.getElementById('canvas-wrap');
    const vid = document.createElement('video');
    vid.src = url;
    vid.loop = false;
    vid.autoplay = false;
    vid.muted = false;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;object-fit:contain;pointer-events:none;mix-blend-mode:normal;z-index:10;';
    wrap.appendChild(vid);
    const keyCanvas = createVideoKeyCanvas();
    wrap.appendChild(keyCanvas);
    videoOverlays[id] = { el: vid, canvas: keyCanvas, url, file, chromaRaf: 0 };
    showVideoVolumeControl(id, vid, file.name);

    const layerObj = {
      id, name: file.name.replace(/\.[^.]+$/, ''), type: 'video',
      visible: true, locked: false, el: g,
      data: makeLayerData(), timing: makeLayerTiming(), animMode: 'preserve', svgDuration: 0,
      role: 'Overlay', anchor: 'top-left', responsiveMode: 'screen-space', marginXPct: 0, marginYPct: 0, responsive: true,
      mediaFrame: { x: 0, y: 0, width: svgWidth, height: svgHeight },
      mediaElement: frameRect,
      mediaSize: null,
      mediaUrl: url,
      chromaKey: null,
      chromaTolerance: 50,
      settings: { aspectLocked: true },
      onVisibilityChange: v => { vid.style.display = v ? '' : 'none'; keyCanvas.style.display = v && layerObj.chromaKey ? 'block' : 'none'; },
      onRemove: () => { stopVideoKeyPreview(videoOverlays[id]); keyCanvas.remove(); vid.remove(); releaseImportedMediaUrl(url, id); delete videoOverlays[id]; removeVideoVolumeControl(id); }
    };
    layers.push(layerObj);
    applyDataToVideo(vid, layerObj.data, layerObj.mediaFrame, keyCanvas);
    vid.addEventListener('loadedmetadata', async () => {
      if (!layers.includes(layerObj)) return;
      const width = vid.videoWidth;
      const height = vid.videoHeight;
      if (!(width > 0 && height > 0)) return;
      layerObj.mediaSize = { width, height };
      // Rendered files contain baked timing: never reactivate a reference speed.
      layerObj.timing.speed=1;layerObj.timing.mode='baked';layerObj.timing.sourceStart=0;layerObj.timing.trimStart=0;
      layerObj.mediaFrame = fitImportedMediaFrame(width, height);
      const frame = layerObj.mediaFrame;
      frameRect.setAttribute('x', frame.x);
      frameRect.setAttribute('y', frame.y);
      frameRect.setAttribute('width', frame.width);
      frameRect.setAttribute('height', frame.height);
      applyDataToVideo(vid, layerObj.data, frame, keyCanvas);
      updateTransformOverlay();
      if (selectedLayerId === layerObj.id) renderInspector(layerObj.id);
      Timeline.syncNewLayer();
      if('preservesPitch' in vid)vid.preservesPitch=true;
      try {
        const result=await resolveMediaDuration(url,Number(vid.duration));
        if(!layers.includes(layerObj))return;
        layerObj.mediaSize.duration=result.duration;layerObj.timing.sourceDuration=result.duration;
        layerObj.mediaSize.durationMethod=result.method;
        layerObj.timing.endTime=Math.min(PROJECT_DURATION,timingStart(layerObj.timing)+result.duration);
        offerMediaImportTiming(layerObj);
      } catch(error) {showToast(error.message,7000);}
      if(layers.includes(layerObj)){applyLayerTiming(layerObj);Timeline.syncNewLayer();renderInspector(layerObj.id);recordHistoryState();}
    }, { once: true });
    Timeline.syncNewLayer();
    selectLayer(id);
    renderLayerTree();
    event.target.value = '';
    return;
  }

  if (isImage) {
    const url = URL.createObjectURL(file);
    if (!svgDoc) { URL.revokeObjectURL(url); return; }
    const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    const id = 'layer-img-' + Date.now().toString(36);
    g.id = id;
    const img = document.createElementNS('http://www.w3.org/2000/svg','image');
    img.setAttribute('href', url);
    img.setAttribute('x', '0');
    img.setAttribute('y', '0');
    img.setAttribute('width', svgWidth);
    img.setAttribute('height', svgHeight);
    img.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    g.appendChild(img);
    rootWrapper.appendChild(g);
    const layer = {
      id, name: file.name.replace(/\.[^.]+$/, ''), type: 'image', visible: true, locked: false,
      el: g, data: makeLayerData(), timing: makeLayerTiming(), animMode: 'preserve', svgDuration: 0,
      role: 'Background', anchor: 'top-left', responsiveMode: 'fit', marginXPct: 0, marginYPct: 0,
      responsive: true, settings: { aspectLocked: true },
      mediaFile: file, mediaElement: img, mediaImage: null, mediaSize: null, mediaFrame: { x: 0, y: 0, width: svgWidth, height: svgHeight }, mediaUrl: url, chromaKey: null, chromaTolerance: 50,
      onRemove: () => releaseImportedMediaUrl(url, id)
    };
    layers.push(layer);
    const probe = new Image();
    probe.onload = () => {
      if (!layers.includes(layer)) return;
      layer.mediaImage = probe;
      layer.mediaSize = { width: probe.naturalWidth, height: probe.naturalHeight };
      const frame = fitImportedMediaFrame(probe.naturalWidth, probe.naturalHeight);
      layer.mediaFrame = frame;
      img.setAttribute('x', frame.x);
      img.setAttribute('y', frame.y);
      img.setAttribute('width', frame.width);
      img.setAttribute('height', frame.height);
      img.setAttribute('preserveAspectRatio', 'none');
      updateTransformOverlay();
      if (selectedLayerId === layer.id) renderInspector(layer.id);
      showToast('Image imported');
    };
    probe.onerror = () => {
      if (!layers.includes(layer)) return;
      layers.splice(layers.indexOf(layer), 1);
      g.remove();
      releaseImportedMediaUrl(url, id);
      renderLayerTree();
      showToast('This image format is not supported by your browser');
    };
    probe.src = url;
    Timeline.syncNewLayer();
    selectLayer(id);
    renderLayerTree();
    event.target.value = '';
    return;
  }

  if (isSvg) {
    // Show anim mode picker before import
    const fname = file.name.replace(/\.svg$/i,'');
    showAnimModeDialog(fname, animMode => {
      const reader = new FileReader();
      reader.onload = ev => {
        if (!svgDoc) { showToast('Create a project before importing media'); return; }
        try {
          const svgText = ev.target.result;
          const savedDocument=parseSmartSvg(svgText).svg;
          if(editorCompositionEntries(savedDocument)){window.triggerSmartImport();siProcessFiles([file]);showToast('Saved composition detected — Smart Import preserves its independent layer speeds.',5000);return;}
          const hasCssAnimation = /@keyframes|animation(?:-name)?\s*:/i.test(svgText);
          const layer = importSvgAsLayer(svgText, fname, animMode);
          if (!layer) { showToast('Could not parse this SVG file'); return; }
          selectLayer(layer.id); renderLayerTree(); Timeline.syncNewLayer();
          showToast(layer.svgDuration > 0
            ? `✓ ${fname} imported · ${animMode} · detected ${layer.svgDuration.toFixed(2)}s`
            : `✓ ${fname} imported as a new layer${hasCssAnimation ? ' · CSS animation preserved' : ''}`);
        } catch (error) {
          console.error('SVG import failed:', error);
          showToast('SVG import failed: ' + (error.message || 'invalid SVG'));
        }
      };
      reader.onerror = () => showToast('Could not read this SVG file');
      reader.readAsText(file);
    });
    event.target.value = '';
  }
};

/** Show animation mode dialog before SVG import */
function showAnimModeDialog(name, cb) {
  showConfirm(
    `Import "${name}" — choose animation timing mode:`,
    null,
    [
      { label: 'Preserve (keep original)', action: () => cb('preserve') },
      { label: 'Match project to adjusted media duration', action: () => cb('match') },
      { label: 'Fit media to project (explicit speed)', action: () => cb('fit') },
      { label: 'Loop (repeat indefinitely)', action: () => cb('loop') }
    ]
  );
}

// ── Video volume controls ──
const videoVolumeControls = {};

function showVideoVolumeControl(id, vid, filename) {
  removeVideoVolumeControl(id); // clear old
  const ctrlPanel = document.getElementById('ctrl-panel');
  const sec = document.createElement('div');
  sec.className = 'ctrl-section';
  sec.id = 'vid-vol-' + id;
  sec.innerHTML = `
    <div class="ctrl-label">📹 ${filename.replace(/\.[^.]+$/,'').slice(0,16)}</div>
    <div class="edit-row" style="gap:6px;align-items:center">
      <span class="info-line" style="opacity:0.6;width:32px">VOL</span>
      <input type="range" min="0" max="1" step="0.01" value="${vid.volume}"
        style="flex:1;accent-color:#19E6FF;height:3px"
        oninput="setVideoVolume('${id}', this.value)"/>
      <span id="vid-vol-pct-${id}" class="info-line" style="width:28px;text-align:right">${Math.round(vid.volume*100)}%</span>
    </div>
    <button class="btn btn-full" onclick="saveExportSettings('${id}')" style="margin-top:2px">⤓ Save 6s Settings</button>
    <div id="vid-vol-status-${id}" class="info-line" style="min-height:12px"></div>`;
  // Insert before the AI section
  const aiSec = ctrlPanel.querySelector('.ctrl-section:last-child');
  ctrlPanel.insertBefore(sec, aiSec);
  videoVolumeControls[id] = sec;
}

function removeVideoVolumeControl(id) {
  const old = document.getElementById('vid-vol-' + id);
  if (old) old.remove();
  delete videoVolumeControls[id];
}

window.setVideoVolume = function(id, val) {
  const ov = videoOverlays[id];
  if (ov) { ov.el.volume = parseFloat(val); ov.el.muted = parseFloat(val) === 0; recordHistoryState(); }
  const pct = document.getElementById('vid-vol-pct-' + id);
  if (pct) pct.textContent = Math.round(parseFloat(val) * 100) + '%';
};

window.saveExportSettings = function(id) {
  const ov = videoOverlays[id];
  const statusEl = document.getElementById('vid-vol-status-' + id);
  const settings = {
    exportDuration: PROJECT_DURATION,
    repeatMode: document.getElementById('repeat-select').value,
    svgWidth, svgHeight,
    appName: currentAppName,
    videoLayerId: id,
    videoVolume: ov ? ov.el.volume : 1,
    videoMuted: ov ? ov.el.muted : false,
    timestamp: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = getExportBaseName() + '.json'; a.click();
  URL.revokeObjectURL(url);
  if (statusEl) { statusEl.textContent = '✓ Saved'; setTimeout(() => { if(statusEl) statusEl.textContent=''; }, 2000); }
};

// Shared export name
function getExportBaseName() {
  return getProjectName().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').trim() || 'Untitled Project';
}

window.saveAllSVG = function() {
  if (!svgDoc) return;
  const exported=prepareSvgExport(deriveSvgExportTiming(svgDoc,svgDoc.cloneNode(true)),{width:svgWidth,height:svgHeight,kind:'canvas'});
  if(exported.hasAttribute('data-mf-export-warning')&&!confirm(exported.getAttribute('data-mf-export-warning')+' Continue SVG export?'))return;
  const serial = `<?xml version="1.0" encoding="UTF-8"?>\n` + serializeArtwork(exported);
  downloadText(getExportBaseName() + '.svg', serial);
};

// ── Project save payload ──
function serializeLayerSvg(layer) {
  if (!layer?.el) return '';
  try {
    const wrapper = snapshotLayerSvg(svgDoc, layer, { width: svgWidth, height: svgHeight, presentation:true });
    return `<?xml version="1.0" encoding="UTF-8"?>\n` +
      serializeArtwork(wrapper);
  } catch(e) {
    return '';
  }
}

function buildProjectData() {
  const savedAt = new Date().toISOString();
  return {
    version: '2.0',
    svgContext: captureSvgContext(svgDoc),
    // Smart Import is a temporary queue, not part of an editable project package.
    meta: {
      savedAt,
      appName: 'Media Forge Banner Maker',
      projectName: getProjectName(),
    },
    settings: {
      projectDuration: PROJECT_DURATION,
      svgWidth,
      svgHeight,
      repeatMode: document.getElementById('repeat-select')?.value || 'indefinite',
      activeFormat: currentFmtKey || document.querySelector('.fmt-tab.active')?.dataset?.fmt || '1:1',
      exportFormats: getExportPreferences(),
    },
    groups: layerGroups.map(group => ({ ...group, layerIds: [...group.layerIds], memberState: structuredClone(group.memberState || {}) })),
    layers: layers.map(l => ({
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      locked: l.locked,
      role: l.role,
      anchor: l.anchor,
      responsiveMode: l.responsiveMode || defaultResponsiveMode(l.role || 'Custom'),
      marginXPct: l.marginXPct,
      marginYPct: l.marginYPct,
      responsive: l.responsive,
      libraryAssetId: l.libraryAssetId,
      settings: l.settings || {},
      formatLayouts: l.formatLayouts || {},
      thumbSnapshot: l.thumbSnapshot || null,
      thumbSnapshotTime: l.thumbSnapshotTime || 0,
      data: { ...l.data },
      timing: { ...l.timing },
      animMode: l.animMode,
      svgDuration: l.svgDuration,
      isAIVisualSource: !!l.isAIVisualSource,
      textProps: l.textProps ? { ...l.textProps } : undefined,
      paintSettings: l.paintSettings ? structuredClone(l.paintSettings) : undefined,
      mediaFrame: l.mediaFrame ? { ...l.mediaFrame } : undefined,
      mediaSize: l.mediaSize ? { ...l.mediaSize } : undefined,
      chromaKey: l.chromaKey, chromaTolerance: l.chromaTolerance,
      media: (videoOverlays[l.id]?.url || l.mediaUrl) ? {
        path: videoOverlays[l.id]?.url || l.mediaUrl,
        volume: videoOverlays[l.id]?.el.volume, muted: videoOverlays[l.id]?.el.muted
      } : undefined,
      svgContent: (() => {
        try { return serializeArtwork(l.el); } catch(e) { return ''; }
      })(),
    })),
    // Embed full library snapshot in project for portability
    librarySnapshot: libraryAssets.map(a => ({ id: a.id, name: a.name, category: a.category })),
    aiMetadata: {
      lastAction: aiCurrentAction,
      selectedLayerId,
      visualReference: aiVisualReference ? {
        name: aiVisualReference.name,
        mimeType: aiVisualReference.mimeType,
        width: aiVisualReference.width,
        height: aiVisualReference.height,
        isSvg: aiVisualReference.isSvg,
        sourceDataUrl: aiVisualReference.sourceDataUrl,
        visionDataUrl: aiVisualReference.visionDataUrl,
      } : null,
    },
  };
}

function buildProjectSettingsData(projectData) {
  return {
    schema: 'smdeltart.mf-smil-studio.project-settings',
    version: 1,
    savedAt: projectData.meta.savedAt,
    project: projectData.meta,
    canvas: projectData.settings,
    ui: {
      linesVisible: !document.getElementById('transform-overlay')?.classList.contains('lines-hidden'),
      safeAreaVisible,
      layerBoxesVisible,
      snapEnabled: Boolean(window.snapEnabled),
      autoSortEnabled,
      currentFormat: currentFmtKey,
      thumbSize: parseInt(localStorage.getItem('mfSmilStudioThumbSize') || '42'),
      aiStyleStrength,
      exportFormats: getExportPreferences(),
    },
  };
}

function safeZipPart(value, fallback) {
  return String(value || fallback || 'item')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || fallback || 'item';
}

// ── Save Project (.json) ──
window.saveProjectJSON = function(returnBlob = false) {
  const projectData = buildProjectData();
  const json = JSON.stringify(projectData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  if (returnBlob === true) return blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = getExportBaseName() + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  showToast('✓ Project JSON saved');
};

// ── Save Project package (layers + settings + full SVG) ──
window.saveProjectZIP = async function(returnBlob = false) {
  if (!svgDoc) {
    showToast('⚠ No project canvas to save');
    return;
  }

  let JSZip;
  try {
    JSZip = await getJSZip();
  } catch(e) {
    showToast('⚠ ZIP unavailable — save Project JSON instead');
    return;
  }

  const zip = new JSZip();
  let packaged;
  try { packaged = await packageProjectMedia(zip, buildProjectData(), layers, videoOverlays); }
  catch (error) { showToast('⚠ ' + error.message + ' · ZIP not saved'); return; }
  const projectData = packaged.data;
  const settingsData = buildProjectSettingsData(projectData);
  const projectName = getExportBaseName();
  const layerIndex = [];

  zip.file('project.json', JSON.stringify(projectData, null, 2));
  zip.file('settings.json', JSON.stringify(settingsData, null, 2));

  const projectSvg = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    serializeArtwork(prepareSvgExport(deriveSvgExportTiming(svgDoc,svgDoc.cloneNode(true)),{width:svgWidth,height:svgHeight,kind:'canvas'}));
  zip.file('project.svg', packaged.rewrite(projectSvg));
  // Unadded queued files are intentionally omitted from project ZIPs.

  layers.forEach((layer, index) => {
    const path = `layers/${String(index + 1).padStart(2, '0')}-${safeZipPart(layer.name, 'layer')}-${safeZipPart(layer.id, 'layer')}.svg`;
    const svg = serializeLayerSvg(layer);
    if (svg) zip.file(path, packaged.rewrite(svg, '../'));
    layerIndex.push({
      id: layer.id,
      name: layer.name,
      type: layer.type,
      role: layer.role,
      visible: layer.visible,
      locked: layer.locked,
      file: svg ? path : null,
    });
  });

  zip.file('layers/index.json', JSON.stringify({
    schema: 'smdeltart.mf-smil-studio.layers',
    version: 1,
    projectName: projectData.meta.projectName,
    layers: layerIndex,
  }, null, 2));
  zip.file('manifest.json', JSON.stringify({
    schema: 'smdeltart.mf-smil-studio.project-package',
    version: 1,
    createdAt: projectData.meta.savedAt,
    projectName: projectData.meta.projectName,
    files: Object.keys(zip.files).filter(path => !zip.files[path].dir),
    layerCount: layerIndex.length,
  }, null, 2));

  let blob;
  try { blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }); }
  catch (error) { showToast('⚠ Could not create ZIP: ' + error.message); return; }
  if (returnBlob === true) return blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  showToast(`✓ Project ZIP saved · ${layerIndex.length} layers + settings`);
};

// The global Save buttons create the complete portable package. JSON-only
// export remains available through the explicit API for lightweight saves.
window.saveProject = function() {
  window.saveProjectZIP();
};

// ── Open Project ZIP (or legacy JSON) ──
window.triggerLoadProject = function() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.zip,.json,application/zip,application/x-zip-compressed,application/json';
  inp.onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = await readProjectFile(file, getJSZip);
      loadProject(data);
    } catch (error) {
      showToast('⚠ ' + (error.message || 'Could not open project'));
    }
  };
  inp.click();
};

function loadProject(data) {
  if (!data.version) { showToast('⚠ Unrecognized project format'); return; }
  Timeline.pause();
  layers.forEach(layer => layer.onRemove?.());
  setExportPreferences(data.packageSettings?.ui?.exportFormats || data.settings?.exportFormats || {});
  siClearQueue();
  // Apply settings
  if (data.settings) {
    PROJECT_DURATION = data.settings.projectDuration || 6;
    document.getElementById('project-dur').value = PROJECT_DURATION;
    svgWidth  = data.settings.svgWidth  || 1024;
    svgHeight = data.settings.svgHeight || 1024;
    currentFmtKey = data.settings.activeFormat || '1:1';
    const repSel = document.getElementById('repeat-select');
    if (repSel && data.settings.repeatMode) repSel.value = data.settings.repeatMode;
    if (data.meta?.projectName) setProjectName(data.meta.projectName);
  }
  if (data.aiMetadata?.visualReference?.sourceDataUrl) {
    aiVisualReference = { ...data.aiMetadata.visualReference };
    renderAIVisualReference();
  } else {
    aiVisualReference = null;
    renderAIVisualReference();
  }
  // Restore document-level paints, filters, styles and inherited SVG attributes
  // before mounting layers that reference them (including the embedded logo).
  initCanvas();
  restoreSvgContext(svgDoc, data.svgContext);
  // Restore layers
  layerGroups = [];
  if (data.layers) {
    data.layers.forEach(ld => {
      if (!ld.svgContent || (ld.type === 'video' && !ld.media?.path)) return;
      const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
      const parser = new DOMParser();
      const parsed = parser.parseFromString(ld.svgContent, 'image/svg+xml');
      const el = parsed.documentElement;
      if (!el) return;
      const imported = document.importNode(el, true);
      imported.id = ld.id;
      rootWrapper.appendChild(imported);
      const layer = {
        id: ld.id, name: ld.name, type: ld.type,
        visible: ld.visible, locked: ld.locked, el: imported,
        data: { ...ld.data }, timing: { ...ld.timing },
        animMode: ld.animMode, svgDuration: ld.svgDuration,
        textProps: ld.textProps ? { ...ld.textProps } : undefined,
        paintSettings: ld.paintSettings ? structuredClone(ld.paintSettings) : recoverPaintSettings(svgDoc, ld),
        role: ld.role || 'Custom',
        anchor: ld.anchor || 'top-left',
        responsiveMode: ld.responsiveMode || defaultResponsiveMode(ld.role || 'Custom'),
        marginXPct: ld.marginXPct ?? 0.05,
        marginYPct: ld.marginYPct ?? 0.04,
        responsive: ld.responsive !== false,
        libraryAssetId: ld.libraryAssetId,
        settings: ld.settings || {},
        formatLayouts: ld.formatLayouts || {},
        thumbSnapshot: ld.thumbSnapshot || null,
        thumbSnapshotTime: ld.thumbSnapshotTime || 0,
        isAIVisualSource: !!ld.isAIVisualSource,
      };
      if (!layer.visible) imported.style.display = 'none';
      layers.push(layer);
      restoreImportedMedia(layer, ld, data._mediaFiles, {overlays:videoOverlays,createCanvas:createVideoKeyCanvas,applyVideo:applyDataToVideo,startKey:startVideoKeyPreview,stopKey:stopVideoKeyPreview,release:releaseImportedMediaUrl,showVolume:showVideoVolumeControl,onReady:layer=>{if(layers.includes(layer)){Timeline.syncNewLayer();if(selectedLayerId===layer.id)renderInspector(layer.id);}},onWarning:message=>showToast(message,6000)});
    });
  }
  layerGroups = (data.groups || []).map(group => ({ ...group, layerIds: (group.layerIds || []).filter(id => layers.some(layer => layer.id === id)) })).filter(group => group.layerIds.length > 1);
  collapsedLayerGroups = new Set(layerGroups.map(group => group.id));
  if (layerGroups.length) disableAutoSortForManualOrder();
  const ui = data.packageSettings?.ui;
  if (ui) {
    autoSortEnabled = ui.autoSortEnabled ?? autoSortEnabled;
    window.snapEnabled = !!ui.snapEnabled;
    safeAreaVisible = ui.safeAreaVisible ?? safeAreaVisible;
    setLayerBoxesVisible(ui.layerBoxesVisible ?? layerBoxesVisible);
    document.getElementById('transform-overlay')?.classList.toggle('lines-hidden', ui.linesVisible === false);
    if (ui.thumbSize) {
      document.documentElement.style.setProperty('--thumb-size', ui.thumbSize + 'px');
      document.getElementById('thumbSizeSlider').value = ui.thumbSize;
      document.getElementById('thumbSizeVal').textContent = ui.thumbSize;
    }
    if (Number.isFinite(ui.aiStyleStrength)) aiStyleStrength = ui.aiStyleStrength;
  }
  updateCanvasSize();
  if (aiVisualReference) {
    const sourceLayer = layers.find(layer => layer.isAIVisualSource);
    if (sourceLayer) aiVisualReference.layerId = sourceLayer.id;
  }
  document.querySelectorAll('.fmt-tab[data-fmt]').forEach(button => button.classList.toggle('active', button.dataset.fmt === currentFmtKey));
  renderLayerTree();
  Timeline.syncNewLayer();
  Timeline.play(); setPlayActive();
  resetHistory();
  showToast('✓ Project loaded (v' + data.version + ')');
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── Modal ──
function showConfirm(msg, cb, extraBtns) {
  document.getElementById('confirm-msg').textContent = msg;
  document.getElementById('confirm-modal').classList.remove('hidden');
  confirmCallback = cb;
  const okBtn = document.getElementById('confirm-ok');
  const btnsEl = document.getElementById('modal-extra-btns');
  if (btnsEl) btnsEl.innerHTML = '';
  if (cb) {
    okBtn.style.display = '';
    okBtn.onclick = () => { cb(); closeModal(); };
  } else {
    okBtn.style.display = 'none';
  }
  if (extraBtns && btnsEl) {
    extraBtns.forEach(eb => {
      const b = document.createElement('button');
      b.className = 'modal-btn';
      b.textContent = eb.label;
      b.onclick = () => { closeModal(); eb.action(); };
      btnsEl.appendChild(b);
    });
  }
}
window.toggleAutoSort = function() {
  autoSortEnabled = !autoSortEnabled;
  const btn = document.getElementById('auto-sort-btn');
  if (btn) {
    btn.textContent = '↕ Sort: ' + (autoSortEnabled ? 'On' : 'Off');
    btn.style.opacity = autoSortEnabled ? '1' : '0.45';
  }
  if (autoSortEnabled) { autoSortLayers(); renderLayerTree(); showToast('Auto-sort enabled'); }
  else { recordHistoryState(); showToast('Auto-sort disabled'); }
};

window.closeModal = function() {
  document.getElementById('confirm-modal').classList.add('hidden');
  confirmCallback = null;
};

function showToast(msg, duration = 2400) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._tid);
  t._tid = setTimeout(() => t.classList.remove('show'), duration);
}

// ══════════════════════════════════════════════════════════
// UNIFIED TIMELINE CONTROLLER
// ══════════════════════════════════════════════════════════
const Timeline = (() => {
  let _t        = 0;       // current time in seconds
  let _playing  = false;
  let _rafId    = null;
  let _lastStamp = null;
  let _compositionPasses = 0;

  function _tick(stamp) {
    if (!_playing) return;
    if (_lastStamp !== null) {
      const delta = (stamp - _lastStamp) / 1000;
      _t += delta;
      const duration = Math.max(0.5, Number(PROJECT_DURATION) || 6);
      if(_t>=duration){
        _compositionPasses+=Math.floor(_t/duration);
        const setting=document.getElementById('repeat-select')?.value||'indefinite';
        if(setting!=='indefinite'&&_compositionPasses>=Math.max(1,Number(setting)||1)){_t=duration;_applyTime(_t);Timeline.pause();setPlayActive();return;}
        _t%=duration;
      }
    }
    _lastStamp = stamp;
    _applyTime(_t);
    _rafId = requestAnimationFrame(_tick);
  }

  function _applyTime(t) {
    // SVG SMIL
    if (svgDoc) {
      seekSvgClock(svgDoc,t);
    }
    // Layer in/out/delay timing follows the shared project clock.
    layers.forEach(layer => {
      const active = layer.visible !== false && isLayerActiveAtTime(layer, t);
      if (layer.el) layer.el.style.display = active ? '' : 'none';
      const overlay = videoOverlays[layer.id];
      const video = overlay?.el;
      if (!video) return;
      video.style.display = active ? '' : 'none';
      if (overlay.canvas) overlay.canvas.style.display = active && layer.chromaKey ? 'block' : 'none';
      if (!active) {
        video.pause();
        return;
      }
      const mediaTime = getVideoMediaTime(layer, t);
      if (Math.abs(video.currentTime - mediaTime) > (_playing ? 0.1 : 0.00001)) {
        try { video.currentTime = mediaTime; } catch(e){}
      }
      const vt=layer.timing||{},sourceDuration=sourceDurationFor(layer,video),span=adjustedDuration(vt,sourceDuration);
      const finished=!vt.loop&&span!==null&&t-timingStart(vt)>=span;
      if (!_playing || finished) video.pause();
      else if (video.paused) video.play().catch(() => {});
    });
    syncCssClock(svgDoc, t);
    refreshTextSelection();
    // Update scrubber UI if present
    const scrubber = document.getElementById('tl-scrubber');
    if (scrubber) scrubber.value = t;
    const timeDisp = document.getElementById('tl-time');
    if (timeDisp) timeDisp.textContent = t.toFixed(2) + 's';
    document.dispatchEvent(new Event('studio:timeline'));
  }

  return {
    get currentTime() { return _t; },
    get duration()    { return Math.max(0.5, Number(PROJECT_DURATION) || 6); },
    get playing()     { return _playing; },

    play() {
      if (_playing) return;
      if(_t>=PROJECT_DURATION){_t=0;_compositionPasses=0;}
      _playing = true;
      _lastStamp = null;
      layers.forEach(applyLayerTiming);
      cleanGeneratedPaint(svgDoc);
      // Timeline owns the clock in preview AND capture. Free-running SMIL
      // would advance again between explicit seeks, drifting from sampled frames.
      if (svgDoc) { try { svgDoc.pauseAnimations(); } catch(e){} }
      _applyTime(_t);
      _rafId = requestAnimationFrame(_tick);
    },

    pause() {
      _playing = false;
      if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
      _lastStamp = null;
      if (svgDoc) { try { svgDoc.pauseAnimations(); } catch(e){} }
      Object.values(videoOverlays).forEach(ov => { try { ov.el.pause(); } catch(e){} });
      document.dispatchEvent(new Event('studio:timeline'));
    },

    stop() {
      this.pause();
      _compositionPasses=0;
      _t = 0;
      _applyTime(0);
      if (svgDoc) { try { svgDoc.setCurrentTime(0); svgDoc.pauseAnimations(); } catch(e){} }
    },

    rewind() {
      const wasPlaying = _playing;
      this.stop();
      if (wasPlaying) this.play();
    },

    seek(t) {
      _t = Math.max(0, Math.min(this.duration, Number(t) || 0));
      _compositionPasses=0;
      _applyTime(_t);
    },

    // Called after SVG or video overlays change so new elements sync
    syncNewLayer() {
      layers.forEach(applyLayerTiming);
      cleanGeneratedPaint(svgDoc);
      _applyTime(_t);
    }
  };
})();

// Expose for export
window.Timeline = Timeline;

// ── Expose library IO functions globally for inline HTML handlers ──
window.libExportJSON = libExportJSON;
window.libImportJSON = libImportJSON;
window.libExportZIP  = libExportZIP;
window.libImportZIP  = libImportZIP;

// ── Init: load template SVG and extract each <g> as a layer ──
async function init() {
  requestAPISettings();
  checkAIHealth();
  setLayerBoxesVisible(layerBoxesVisible);
  initCanvas();
  updateCanvasSize();
  initThumbSlider();
  libInit();
  setupLibDropTarget();
  attachLayerDragScroll(document.getElementById('layer-list'), { canDrag: id => !layers.find(layer=>layer.id===id)?.locked });
  addLayerDragSupport();
  await loadComingSoonTemplate();
  await restoreCurrentProject(loadProject, showToast);
  startCurrentProjectStore({ build: buildProjectData, loadLayers: () => layers, overlays: videoOverlays, notify: showToast });
  renderLayerTree();
  resetHistory();
  initAIVisualSourceCollapse();
  renderAIVisualReference();
  updateCanvasSize();
  Timeline.play();
  setPlayActive();
  window.addEventListener('resize', () => { updateCanvasSize(); updateTransformOverlay(); });
  setupCanvasClickSelect();
  setupLayerActionMenus();
  setupTreeContextMenu();
}

window.playSVG = function() {
  if (!svgDoc) return;
  Timeline.play();
  setPlayActive();
  document.getElementById('status-info').innerHTML = '<span class="status-dot"></span>RUNNING';
};
window.pauseSVG = function() {
  if (!svgDoc) return;
  Timeline.pause();
  document.getElementById('btn-play').classList.remove('active');
  document.getElementById('btn-pause').classList.add('active');
  document.getElementById('status-info').innerHTML = '<span class="status-dot paused"></span>PAUSED';
};
window.restartSVG = function() {
  if (!svgDoc) return;
  Timeline.rewind();
  setPlayActive();
};
function setPlayActive() {
  document.getElementById('btn-play').classList.toggle('active', Timeline.playing);
  document.getElementById('btn-pause').classList.toggle('active', !Timeline.playing);
  document.dispatchEvent(new Event('studio:timeline'));
}
window.setRepeatMode = function(val) {
  if(!svgDoc)return;
  const repeat=val==='indefinite'?'indefinite':String(Math.max(1,Number(val)||1));
  svgDoc.setAttribute('data-mf-composition-repeat',repeat);
  const select=document.getElementById('repeat-select');if(select)select.value=repeat;
  // Restart the complete project clock. Never change an authored repeatCount.
  Timeline.rewind();recordHistoryState();
};

// ── AI Mode State ──
let aiCurrentMode  = 'project'; // 'project' | 'layer'
let aiProjectPlan  = [];        // [{name, role, description, timing, responsiveMode}]
let aiGenerating   = false;
let aiReference    = null;      // extracted style reference from a layer
let aiVisualReference = null;   // {sourceDataUrl, visionDataUrl, name, width, height}
let aiStyleStrength = parseInt(localStorage.getItem('mf-smil-studio-ai-style-strength') || '60');

window.toggleAIVisualSource = function(button) {
  const source = document.getElementById('ai-visual-source');
  const content = document.getElementById('ai-visual-source-content');
  if (!source || !content) return;
  const collapsed = source.classList.toggle('is-collapsed');
  if (button) {
    button.textContent = collapsed ? '+' : '−';
    button.setAttribute('aria-expanded', String(!collapsed));
    button.title = collapsed
      ? 'Expand visual conception source'
      : 'Collapse visual conception source';
  }
  try {
    localStorage.setItem('mf-ai-visual-source-collapsed', collapsed ? '1' : '0');
  } catch(e) {}
};

function initAIVisualSourceCollapse() {
  const source = document.getElementById('ai-visual-source');
  const button = document.getElementById('ai-visual-collapse-btn');
  if (!source || !button) return;
  let collapsed = false;
  try { collapsed = localStorage.getItem('mf-ai-visual-source-collapsed') === '1'; } catch(e) {}
  if (collapsed) {
    source.classList.add('is-collapsed');
    button.textContent = '+';
    button.setAttribute('aria-expanded', 'false');
    button.title = 'Expand visual conception source';
  }
}

function formatVisualMeta(reference) {
  if (!reference) return '';
  const kind = reference.isSvg ? 'SVG' : (reference.mimeType || 'IMAGE').replace('image/', '').toUpperCase();
  const dimensions = reference.width && reference.height ? ` · ${reference.width}×${reference.height}` : '';
  return `${kind}${dimensions} · vision ready`;
}

function renderAIVisualReference() {
  const preview = document.getElementById('ai-visual-preview');
  const nameEl = document.getElementById('ai-visual-name');
  const metaEl = document.getElementById('ai-visual-meta');
  const statusEl = document.getElementById('ai-visual-status');
  const layerBtn = document.getElementById('ai-visual-layer-btn');
  const clearBtn = document.getElementById('ai-visual-clear-btn');
  if (!preview || !nameEl || !metaEl) return;

  if (!aiVisualReference) {
    preview.innerHTML = '<span>＋</span>';
    nameEl.textContent = 'Add PNG, JPG, WEBP, or SVG';
    metaEl.textContent = 'AI vision can read composition, color, shape, and typography.';
    if (statusEl) statusEl.textContent = 'OPTIONAL';
    if (layerBtn) layerBtn.disabled = true;
    if (clearBtn) clearBtn.style.display = 'none';
    return;
  }

  preview.innerHTML = '';
  const image = document.createElement('img');
  image.src = aiVisualReference.sourceDataUrl;
  image.alt = '';
  preview.appendChild(image);
  nameEl.textContent = aiVisualReference.name;
  metaEl.textContent = formatVisualMeta(aiVisualReference);
  if (statusEl) statusEl.textContent = 'ATTACHED';
  if (layerBtn) layerBtn.disabled = false;
  if (clearBtn) clearBtn.style.display = '';
}

function buildAIVisualPromptBlock() {
  const timingContract=buildAITimingPrompt(layers,PROJECT_DURATION,selectedLayerId);
  if (!aiVisualReference) return timingContract;
  return timingContract + `\n\nVisual conception source attached: "${aiVisualReference.name}" (${aiVisualReference.width}×${aiVisualReference.height}).
Use the attached image as a visual reference for the full project: analyze its composition, subject, palette, shapes, typography, spacing, and overall identity. Preserve the important visual intent while creating an original, editable result. Translate photographic or raster details into clean SVG-friendly forms when appropriate.`;
}

function getAIVisualVisionUrl() {
  return aiVisualReference?.visionDataUrl || aiVisualReference?.sourceDataUrl || '';
}

async function awaitAIVisualReference(file, { addLayer = false } = {}) {
  if (!file) return;
  const statusEl = document.getElementById('ai-visual-status');
  if (statusEl) statusEl.textContent = 'READING…';
  try {
    aiVisualReference = await prepareVisionReference(file);
    renderAIVisualReference();
    if (addLayer) addAIVisualLayer();
    showToast(`✓ ${file.name} attached as visual source`);
  } catch (error) {
    aiVisualReference = null;
    renderAIVisualReference();
    showToast(`⚠ ${error.message}`);
  }
}

window.aiVisualFileSelected = function(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !isVisionFile(file)) {
    showToast('⚠ Choose a PNG, JPG, WEBP, GIF, AVIF, or SVG image');
    return;
  }
  awaitAIVisualReference(file);
};

window.addAIVisualLayer = function() {
  if (!aiVisualReference) {
    showToast('Import a visual source first');
    return;
  }
  if (!svgDoc) {
    showToast('Create a project canvas first');
    return;
  }
  if (aiVisualReference.layerId && layers.some(layer => layer.id === aiVisualReference.layerId)) {
    selectLayer(aiVisualReference.layerId);
    showToast('Source layer selected');
    return;
  }

  const ns = 'http://www.w3.org/2000/svg';
  const id = 'layer-reference-' + Date.now().toString(36);
  const g = document.createElementNS(ns, 'g');
  const image = document.createElementNS(ns, 'image');
  image.setAttribute('href', aiVisualReference.sourceDataUrl);
  image.setAttribute('x', '0');
  image.setAttribute('y', '0');
  image.setAttribute('width', svgWidth);
  image.setAttribute('height', svgHeight);
  image.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  image.setAttribute('data-ai-visual-source', 'true');
  g.id = id;
  g.appendChild(image);
  (svgDoc.getElementById('root-wrapper') || svgDoc).appendChild(g);

  const layer = {
    id,
    name: `Reference · ${aiVisualReference.name.replace(/\.[^.]+$/, '')}`,
    type: 'image',
    visible: true,
    locked: false,
    el: g,
    data: makeLayerData(),
    timing: makeLayerTiming(),
    animMode: 'preserve',
    svgDuration: 0,
    role: 'Reference',
    anchor: 'center',
    responsiveMode: 'fit',
    marginXPct: 0.04,
    marginYPct: 0.04,
    responsive: true,
    isAIVisualSource: true,
  };
  layers.push(layer);
  aiVisualReference.layerId = id;
  Timeline.syncNewLayer();
  selectLayer(id);
  renderLayerTree();
  showToast('◉ Source layer added to Project Tree');
};

window.clearAIVisualReference = function() {
  if (aiVisualReference?.layerId) {
    const sourceLayer = layers.find(layer => layer.id === aiVisualReference.layerId);
    if (sourceLayer?.isAIVisualSource) removeLayer(sourceLayer.id);
  }
  aiVisualReference = null;
  renderAIVisualReference();
  showToast('Visual source cleared');
};

// ── AI Style Presets ──
const AI_STYLE_PRESETS = { ...AI_PRESET_LIBRARY,
  'media-forge':    'Match Media Forge style: dark background #08111C, orange primary #f59e0b, cyan highlights #19E6FF, clean vector strokes, SMIL animated',
  'smart-dark':     'Match SmΔrt Collection UI: dark glass panels, purple/cyan accent, professional app icon style, subtle glow effects',
  'clean-vector':   'Clean vector logo, simple shapes, high contrast, scalable SVG, no photo texture, no background fill',
  'neon-cyber':     'Dark cyber style, cyan #19E6FF and orange #f59e0b neon accents, glowing strokes, high contrast, futuristic SVG',
  'metallic':       'Premium metallic emblem, beveled edges, strong silhouette, SVG-friendly gradient shapes, no photo texture',
  'glassmorphism':  'Dark glassmorphism badge, translucent panels, soft glow, cyan/orange accents, subtle blur effect represented in SVG',
  'flat-minimal':   'Minimal flat icon, solid fills, no outlines, geometric shapes, 2-3 colors max',
  'blueprint':      'Technical blueprint style, thin construction lines, grid overlay, engineering drawing, cyan on dark blue',
  'futuristic-hud': 'Futuristic HUD element, glowing reticle, scanlines, data readout style, cyan/green palette',
  'sticker':        'Bold sticker/mascot style, thick black outline, vivid fill, cartoon energy, emoji-like readability',
  'app-icon':       'App icon style, rounded square shape, gradient fill, centered symbol, iOS/Android friendly SVG composition',
  'custom':         '',
};

// ── AI Reference Layer Helpers ──
function extractDominantSvgColors(layer) {
  const colors = new Set();
  try {
    const src = serializeArtwork(layer.el);
    const matches = src.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsl\([^)]+\)/g) || [];
    matches.slice(0, 12).forEach(c => colors.add(c));
  } catch(e){}
  return [...colors].slice(0, 8);
}

function extractStrokeStyle(layer) {
  const hints = [];
  try {
    layer.el.querySelectorAll('[stroke]').forEach(el => {
      const sw = el.getAttribute('stroke-width');
      const s  = el.getAttribute('stroke');
      if (s && s !== 'none') hints.push(`${s} w${sw||1}`);
    });
  } catch(e){}
  return [...new Set(hints)].slice(0, 4).join(', ') || 'none';
}

function extractFillStyle(layer) {
  const hints = [];
  try {
    layer.el.querySelectorAll('[fill]').forEach(el => {
      const f = el.getAttribute('fill');
      if (f && f !== 'none' && !f.startsWith('url(')) hints.push(f);
    });
  } catch(e){}
  return [...new Set(hints)].slice(0, 4).join(', ') || 'none';
}

function extractSvgEffects(layer) {
  const fx = [];
  try {
    if (layer.el.querySelector('[filter]'))           fx.push('filter/glow');
    if (layer.el.querySelector('feGaussianBlur'))     fx.push('blur');
    if (layer.el.querySelector('linearGradient'))     fx.push('linear-gradient');
    if (layer.el.querySelector('radialGradient'))     fx.push('radial-gradient');
    if (layer.el.querySelector('animate'))            fx.push('SMIL-animate');
    if (layer.el.querySelector('animateTransform'))   fx.push('SMIL-transform');
    if (layer.el.querySelector('clipPath'))           fx.push('clip-path');
    if (layer.el.querySelector('mask'))               fx.push('mask');
  } catch(e){}
  return fx.join(', ') || 'none';
}

function extractShapeHints(layer) {
  const tags = new Set();
  try {
    ['rect','circle','ellipse','path','polygon','polyline','line','text']
      .forEach(t => { if (layer.el.querySelector(t)) tags.add(t); });
  } catch(e){}
  return [...tags].join(', ') || 'unknown';
}

function extractAnimationHints(layer) {
  let count = 0; let maxDur = 0;
  try {
    layer.el.querySelectorAll('animate,animateTransform,animateMotion').forEach(a => {
      count++;
      const d = a.getAttribute('dur') || '0s';
      const s = d.endsWith('ms') ? parseFloat(d)/1000 : parseFloat(d);
      if (s > maxDur) maxDur = s;
    });
  } catch(e){}
  return count > 0 ? `${count} animations, max dur ${maxDur.toFixed(1)}s` : 'static';
}

function getCompactSvgSample(layer, maxLen) {
  try {
    let s = serializeArtwork(layer.el);
    if (s.length > maxLen) s = s.slice(0, maxLen) + '<!-- truncated -->';
    return s;
  } catch(e) { return ''; }
}

function extractLayerStyleReference(layer) {
  return {
    id:             layer.id,
    name:           layer.name,
    role:           layer.role,
    type:           layer.type,
    colors:         extractDominantSvgColors(layer),
    strokeStyle:    extractStrokeStyle(layer),
    fillStyle:      extractFillStyle(layer),
    effects:        extractSvgEffects(layer),
    shapeHints:     extractShapeHints(layer),
    animationHints: extractAnimationHints(layer),
    rawSvgSample:   getCompactSvgSample(layer, 4000),
  };
}

function setAIReferenceLayer(layer) {
  setAIReferenceLayerModule(layer);
  aiReference = extractLayerStyleReferenceModule(layer);
  // Update badge in tree
  renderLayerTree();
  // Update AI panel display
  updateAIReferenceDisplay();
}

function buildAIReferencePromptBlock() {
  if (!aiReference) return '';
  const strength = aiStyleStrength;
  let intensity = '';
  if (strength >= 70)
    intensity = 'Strongly match the reference layer palette, stroke weight, glow/effects, and visual language.';
  else if (strength >= 30)
    intensity = 'Use the reference as a style guide but keep the new asset distinct.';
  else
    intensity = 'Only lightly borrow palette or mood from the reference.';

  return `\n\nStyle Reference (from layer "${aiReference.name}", role: ${aiReference.role}):
- Colors: ${aiReference.colors.join(', ')}
- Fill: ${aiReference.fillStyle}
- Stroke: ${aiReference.strokeStyle}
- Effects: ${aiReference.effects}
- Shapes: ${aiReference.shapeHints}
- Animation: ${aiReference.animationHints}
${intensity}
Do not copy this layer exactly; generate a new asset that belongs to the same visual collection.`;
}

function buildLogoPromptRules(layer) {
  const logoOpts = window._aiLogoOpts || {};
  return `\nLogo requirements:
- Centered composition
- Strong silhouette readable at 64px
- ${logoOpts.noText ? 'No text elements' : 'Text only if explicitly described'}
- ${logoOpts.transparent !== false ? 'Transparent background (no background rect)' : 'Include background'}
- Simple SVG-friendly geometry
- Avoid tiny unreadable details
- ${logoOpts.faviconSafe ? 'Favicon-safe: works at 16×16 and 32×32' : 'Scalable vector output'}
- Keep aspect ratio 1:1
- ${logoOpts.strokeOnly ? 'Stroke-only variant (no fills)' : logoOpts.filledOnly ? 'Filled variant (no visible strokes)' : 'Balanced fill and stroke'}
- ${logoOpts.animated ? 'Include subtle SMIL animations (pulsing glow, rotation, etc.)' : 'Static SVG preferred unless animation requested'}`;
}

function clearAIReferenceLayerLocal() {
  aiReference = null;
  clearAIReferenceLayerModule();
  updateAIReferenceDisplay();
  renderLayerTree();
}

function updateAIReferenceDisplay() {
  const dispEl = document.getElementById('ai-ref-display');
  if (!dispEl) return;
  if (aiReference) {
    dispEl.style.display = '';
    dispEl.innerHTML = `<span style="color:#f59e0b;font-size:8px;letter-spacing:1px">⭐ REF: ${aiReference.name.slice(0,18)}</span>
      <button onclick="SmilStudio.clearAIReferenceLayer()" style="background:none;border:none;color:#f87171;cursor:pointer;font-size:9px;margin-left:4px">✕</button>`;
  } else {
    dispEl.style.display = 'none';
    dispEl.innerHTML = '';
  }
}

// ── Diagnostics for mode result ──
function checkModeResult(layer) {
  if (!layer) return;
  const box = getLayerBox(layer);
  const key = getSemanticFormatKey(svgWidth, svgHeight);
  const hasSavedLayout = !!(layer.formatLayouts?.[key]);
  const info = {
    name: layer.name,
    role: layer.role,
    type: layer.type,
    mode: layer.responsiveMode,
    autoPosition: layer.settings?.autoPosition !== false,
    aspectLocked: getLayerAspectLocked(layer),
    isLogo: isLogoLike(layer),
    isText: isTextLike(layer),
    isBg: isBackgroundLike(layer),
    x: Math.round(layer.data.x), y: Math.round(layer.data.y),
    scaleX: (layer.data.scaleX||1).toFixed(3), scaleY: (layer.data.scaleY||1).toFixed(3),
    boxW: Math.round(box.w), boxH: Math.round(box.h),
    format: key,
    hasSavedLayout,
  };
  console.table([info]);
  showToast(`🔍 ${layer.name} | ${layer.responsiveMode} | autoPos:${info.autoPosition} | ${Math.round(box.w)}×${Math.round(box.h)} @ ${Math.round(layer.data.x)},${Math.round(layer.data.y)}`, 5000);
}
window.checkModeResult = checkModeResult;

// ══════════════════════════════════════════════════════════
// PROJECT DESIGNER — Plan + Generate
// ══════════════════════════════════════════════════════════

window.runAIProjectPlan = async function() {
  const prompt = document.getElementById('ai-project-prompt').value.trim();
  if (!prompt) { showToast('Describe the project first'); return; }
  const style = document.getElementById('ai-proj-style').value;
  const dur   = parseFloat(document.getElementById('ai-proj-dur').value) || 6;

  const planBtn = document.getElementById('ai-plan-btn');
  const genBtn  = document.getElementById('ai-generate-btn');
  const statusEl = document.getElementById('ai-project-status');
  const planDiv  = document.getElementById('ai-project-plan');
  const planList = document.getElementById('ai-plan-list');

  planBtn.disabled = true; planBtn.textContent = '… Planning';
  statusEl.textContent = 'Designing project structure…';
  genBtn.style.display = 'none';
  planDiv.style.display = 'none';

  const systemMsg = `You are an expert SVG banner designer. The user wants a layered animated banner.
Canvas: ${svgWidth}×${svgHeight}. Duration: ${dur}s. Style: ${style}.
Palette hints for "${style}": ${stylePalette(style)}.
${buildAIResponsiveLayoutBlock(svgWidth, svgHeight)}
${buildAIVisualPromptBlock()}

Your task: design the LAYER STRUCTURE only. Do NOT generate any SVG yet.

Output a JSON array of layers, each with:
{
  "name": string,
  "role": one of [Background, Decorative Background, Effect, Logo, Main Title, Subtitle, Icon, Badge, Button, Footer, Watermark, Overlay, Custom],
  "description": string (what this layer looks like and animates),
  "startTime": number (seconds),
  "endTime": number (seconds, max ${dur}),
  "loop": boolean,
  "responsiveMode": one of [fill, fit, stretch, horizontal-stretch, vertical-stretch, cover, uniform-scale, anchor-tl, anchor-tc, anchor-c, anchor-br, fixed, screen-space],
  "aiPrompt": string (exact generation prompt for this layer),
  "transitions": {"in":{"type":"fade","duration":0.3},"out":{"type":"fade","duration":0.3}},
  "texts": array of caption cues {"id":string,"text":string,"startTime":number,"endTime":number,"transitions":object} (times local to layer)
}

Respond with ONLY the JSON array, no other text. Design 4-8 layers. Be creative but stay within the canvas.`;

  try {
    const completion = await callSmartAIChat({
      messages: [
        { role: 'system', content: systemMsg },
        { role: 'user', content: aiVisualReference ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: getAIVisualVisionUrl() } },
        ] : prompt }
      ],
      json: true
    });

    let raw = smartAIContent(completion).trim();
    raw = raw.replace(/^```[a-z]*\n?/,'').replace(/```\s*$/,'');
    aiProjectPlan = JSON.parse(raw);
    if (!Array.isArray(aiProjectPlan) || !aiProjectPlan.length) throw new Error('Invalid plan');

    // Check library for reuse
    aiProjectPlan.forEach(lp => {
      const match = libraryAssets.find(a =>
        a.category === libCatFromRole(lp.role) &&
        a.name.toLowerCase().includes((lp.name||'').toLowerCase().slice(0,6))
      );
      if (match) lp._libraryMatch = { id: match.id, name: match.name };
    });

    // Render plan
    planList.innerHTML = '';
    aiProjectPlan.forEach((lp, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:2px 0;border-bottom:1px solid #19E6FF08';
      const badge = { Background:'🌌',Effect:'✦',Logo:'◎','Main Title':'𝐓',Subtitle:'𝐬',Overlay:'⬡',Custom:'▣','Decorative Background':'❋',Icon:'⬡',Watermark:'⚑',Footer:'—' };
      row.innerHTML = `
        <span style="opacity:0.4;width:14px;font-size:10px">${badge[lp.role]||'▣'}</span>
        <span style="flex:1;color:#ffffff;font-size:9px">${lp.name}</span>
        <span style="color:#f59e0b;opacity:0.6;font-size:7px;letter-spacing:1px">${lp.role}</span>

        ${lp._libraryMatch ? `<span style="color:#9CFF2E;font-size:6px;letter-spacing:1px">♻ LIB</span>` : ''}`;
      const descEl = document.createElement('div');
      descEl.style.cssText = 'font-size:7px;color:#19E6FF;opacity:0.35;padding:1px 0 3px 20px;letter-spacing:0.5px;line-height:1.4';
      descEl.textContent = lp.description ? lp.description.slice(0,80) : '';

      const wrap = document.createElement('div');
      wrap.appendChild(row);
      wrap.appendChild(descEl);

      // Remove button
      const rmBtn = document.createElement('button');
      rmBtn.textContent = '✕';
      rmBtn.style.cssText = 'background:none;border:none;color:rgba(248,113,113,0.6);font-size:9px;cursor:pointer;padding:0 2px;flex-shrink:0';
      rmBtn.title = 'Remove this layer from plan';
      rmBtn.onclick = () => {
        aiProjectPlan.splice(i, 1);
        row.parentElement?.parentElement?.remove();
      };
      row.appendChild(rmBtn);

      planList.appendChild(wrap);
    });

    planDiv.style.display = 'block';
    genBtn.style.display  = '';
    statusEl.textContent = `✓ Plan ready — ${aiProjectPlan.length} layers`;

  } catch(e) {
    console.error(e);
    statusEl.textContent = '⚠ Plan failed: ' + e.message.slice(0,40);
  } finally {
    planBtn.disabled = false; planBtn.textContent = '✦ Plan Project';
  }
};

function stylePalette(style) {
  const p = {
    'dark-tech':   '#08111C bg, #19E6FF cyan, #35B8FF blue, #9CFF2E green accent',
    'neon-cyber':  '#0D0020 bg, #FF00FF magenta, #00FFFF cyan, #FF6600 orange',
    'minimal':     '#111 bg, #FFFFFF text, #888 accent, simple clean lines',
    'gaming':      '#0A0A1A bg, #FF4400 red, #FFD700 gold, #00FF88 green',
    'corporate':   '#F5F5F5 bg, #1A2B5A navy, #FFFFFF white, #E8A020 gold accent',
  };
  return p[style] || p['dark-tech'];
}

window.runAIProjectGenerate = async function() {
  if (!aiProjectPlan.length || aiGenerating) return;
  aiGenerating = true;

  const dur    = parseFloat(document.getElementById('ai-proj-dur').value) || 6;
  const style  = document.getElementById('ai-proj-style').value;
  const planBtn = document.getElementById('ai-plan-btn');
  const genBtn  = document.getElementById('ai-generate-btn');
  const statusEl = document.getElementById('ai-project-status');
  const progressDiv = document.getElementById('ai-project-progress');
  const progressLbl = document.getElementById('ai-progress-layer');
  const progressBar = document.getElementById('ai-progress-bar');

  planBtn.disabled = true; genBtn.disabled = true;
  progressDiv.style.display = 'block';
  statusEl.textContent = '';

  // Reinit canvas for a fresh project
  initCanvas();
  PROJECT_DURATION = dur;
  document.getElementById('project-dur').value = dur;
  updateCanvasSize();

  for (let i = 0; i < aiProjectPlan.length; i++) {
    const lp = aiProjectPlan[i];
    progressLbl.textContent = `[${i+1}/${aiProjectPlan.length}] ${lp.name}`;
    progressBar.style.width = Math.round(((i) / aiProjectPlan.length) * 100) + '%';

    // Check library reuse first
    if (lp._libraryMatch) {
      const asset = libraryAssets.find(a => a.id === lp._libraryMatch.id);
      if (asset && asset.svgContent) {
        const layer = importSvgAsLayer(asset.svgContent, lp.name, 'preserve');
        if (layer) {
          layer.role = lp.role;
          layer.responsiveMode = lp.responsiveMode || defaultResponsiveMode(lp.role);
          const originalSourceStart=layer.timing.sourceStart;
          applyAITimingPlan(layer,lp,dur);
          layer.timing.sourceStart=originalSourceStart;
          layer.libraryAssetId   = asset.id;
          layer._aiPrompt        = lp.aiPrompt;
          applyLayerTiming(layer);
          Timeline.syncNewLayer();
          renderLayerTree();
          showToast(`♻ Reused "${asset.name}" from Library`);
          await new Promise(r => setTimeout(r, 200));
          continue;
        }
      }
    }

    // Generate this layer
    try {
      const sysMsg = `You are an SVG SMIL expert generating ONE layer for a ${svgWidth}×${svgHeight} animated banner.
Style: ${style}. Palette: ${stylePalette(style)}.
Canvas: ${svgWidth}×${svgHeight}, center: ${svgWidth/2},${svgHeight/2}.
Project duration: ${dur}s.
Layer role: ${lp.role}. Layer timing: ${lp.startTime||0}s – ${lp.endTime||dur}s. Loop: ${lp.loop?'yes':'no'}.
${buildAIResponsiveLayoutBlock(svgWidth, svgHeight)}
${buildAIVisualPromptBlock()}

Rules:
- SMIL only, no JS, no external references
- repeatCount="${lp.loop?'indefinite':'1'}"
- All animations must fit within the layer's timing
- Do NOT include <svg> wrapper or XML declaration
- Output ONLY the inner content of a <g> element
- You may include <defs> for gradients/filters inline
- Ensure the layer visually fits within the canvas
- Make it look great and professional

Caption and transition plan: ${JSON.stringify({transitions:lp.transitions,texts:lp.texts})}. Generate the matching text IDs and local text range metadata.
Layer description: ${lp.description || lp.aiPrompt}`;

      const completion = await callSmartAIChat({
        messages: [
          { role: 'system', content: sysMsg },
          { role: 'user', content: aiVisualReference ? [
            { type: 'text', text: lp.aiPrompt || lp.description || lp.name },
            { type: 'image_url', image_url: { url: getAIVisualVisionUrl() } },
          ] : (lp.aiPrompt || lp.description || lp.name) }
        ]
      });

      let raw = smartAIContent(completion).trim();
      raw = raw.replace(/^```[a-z]*\n?/,'').replace(/```\s*$/,'');
      raw = raw.replace(/^<g[^>]*>/i,'').replace(/<\/g>\s*$/i,'');

      const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
      const g = document.createElementNS('http://www.w3.org/2000/svg','g');
      const newId = 'ai-' + lp.role.toLowerCase().replace(/\s+/g,'-') + '-' + Date.now().toString(36);
      g.id = newId;
      g.innerHTML = raw;
      rootWrapper.appendChild(g);

      const newLayer = {
        id: newId,
        name: lp.name,
        type: 'svg',
        visible: true,
        locked: false,
        el: g,
        data: makeLayerData(),
        timing: {
          startTime: lp.startTime || 0,
          endTime:   lp.endTime   || dur,
          loop:      !!lp.loop,
          delay:     0
        },
        animMode:      'preserve',
        svgDuration:   detectSvgDuration(g),
        role:          lp.role,
        anchor:        guessLayerAnchor(lp.role),
        responsiveMode: lp.responsiveMode || defaultResponsiveMode(lp.role),
        marginXPct:    0.05,
        marginYPct:    0.04,
        responsive:    true,
        _aiPrompt:     lp.aiPrompt,
      };
      applyAITimingPlan(newLayer,lp,dur);
      layers.push(newLayer);
      applyLayerTiming(newLayer);
      renderLayerTree();
      Timeline.syncNewLayer();

    } catch(e) {
      console.warn('Layer generation failed for', lp.name, e);
      showToast(`⚠ Skipped "${lp.name}": ${e.message.slice(0,30)}`);
    }

    // Small pause between layers
    await new Promise(r => setTimeout(r, 300));
  }

  progressBar.style.width = '100%';
  progressLbl.textContent = `✓ All ${aiProjectPlan.length} layers generated`;
  statusEl.textContent = `✓ Project ready — ${layers.length} layers`;

  setTimeout(() => {
    progressDiv.style.display = 'none';
    progressBar.style.width   = '0%';
  }, 3000);

  planBtn.disabled = false; genBtn.disabled = false;
  aiGenerating = false;
  Timeline.play(); setPlayActive();
  setProjectName(document.getElementById('ai-project-prompt').value.slice(0,30));
  showToast(`✓ AI Project generated: ${layers.length} layers`);
};

// ── AI Context State ──
let aiCurrentAction = null; // 'create'|'modify'|'improve'|'animate'|'optimize'|'explain'

function setAIStyleStrength(value) {
  aiStyleStrength = parseInt(value) || 0;
  localStorage.setItem('mf-smil-studio-ai-style-strength', aiStyleStrength);
  const valueEl = document.getElementById('ai-style-strength-val');
  if (valueEl) valueEl.textContent = aiStyleStrength + '%';
}
window.setAIStyleStrength = setAIStyleStrength;

window.updateLogoOpts = function() {
  window._aiLogoOpts = {
    transparent: document.getElementById('ai-logo-transparent')?.checked !== false,
    noText:      !!document.getElementById('ai-logo-no-text')?.checked,
    faviconSafe: !!document.getElementById('ai-logo-favicon')?.checked,
    animated:    !!document.getElementById('ai-logo-animated')?.checked,
    strokeOnly:  false,
    filledOnly:  false,
  };
};

window.setAIAction = function(action) {
  aiCurrentAction = action;
  // Reflect active state on buttons
  document.querySelectorAll('#ai-panel .btn').forEach(b => b.classList.remove('active'));
  const map = { create: 0, modify: 1, improve: 2, animate: 3, optimize: 4, explain: 5 };
  const idx = map[action];
  const btns = document.querySelectorAll('#ai-panel .btn');
  if (btns[idx]) btns[idx].classList.add('active');
  // Pre-fill placeholder hint
  const hints = {
    create:   'Describe a new layer to create…',
    modify:   'How should this layer be changed?',
    improve:  'What aspect should be improved?',
    animate:  'Describe the animation (e.g. "pulse softly")',
    optimize: 'Any specific optimisation goal?',
    explain:  'What would you like explained about this layer?'
  };
  document.getElementById('ai-prompt').placeholder = hints[action] || 'Describe what you want…';
};

// Helper: get inspector timing data for a layer
function getInspData(id) {
  const layer = layers.find(l => l.id === id);
  if (!layer) return { start: 0, end: PROJECT_DURATION, repeat: 'indefinite' };
  return {
    start: (layer.timing?.startTime ?? 0).toFixed(2),
    end:   (layer.timing?.endTime   ?? PROJECT_DURATION).toFixed(2),
    repeat: document.getElementById('repeat-select')?.value ?? 'indefinite'
  };
}

// setAIMode already defined in inline script; no need to redefine.

// ── Show logo options panel based on selection ──
function updateAILogoOptsVisibility() {
  const loOpts = document.getElementById('ai-logo-opts');
  if (!loOpts) return;
  const layer = layers.find(l => l.id === selectedLayerId);
  const show = layer && (isLogoLike(layer) || ['logo','icon','badge'].some(k => (layer.role||'').toLowerCase().includes(k)));
  loOpts.style.display = show ? 'flex' : 'none';
}

// ── AI Strength slider init ──
(function() {
  const slEl = document.getElementById('ai-style-strength');
  const valEl = document.getElementById('ai-style-strength-val');
  if (slEl) { slEl.value = aiStyleStrength; }
  if (valEl) { valEl.textContent = aiStyleStrength + '%'; }
})();

// Keep selection display in sync whenever a layer is selected
function updateAISelectionDisplay() {
  const selEl    = document.getElementById('ai-sel-layer');
  const durEl    = document.getElementById('ai-sel-duration');
  if (!selEl) return;
  const layer = layers.find(l => l.id === selectedLayerId);
  if (layer) {
    const idata = getInspData(layer.id);
    const refBadge = (aiReference && aiReference.id === layer.id) ? ' ⭐' : '';
    selEl.textContent  = `▣  ${layer.name}${refBadge}`;
    durEl.textContent  = `Duration: ${idata.start}s – ${idata.end}s`;
    updateAILogoOptsVisibility();
    updateAIReferenceDisplay();
  } else if (libContextId) {
    const asset = libraryAssets.find(a => a.id === libContextId);
    selEl.textContent = asset ? `📦 Library: ${asset.name}` : '📦 Library asset';
    durEl.textContent  = asset ? `Category: ${asset.category}` : '';
  } else {
    selEl.textContent  = '—  none';
    durEl.textContent  = 'Duration: —';
  }
}

// ── Helper: extract animation summary from a layer element ──
function getAnimSummary(layer) {
  if (!layer || !layer.el) return 'No animations detected.';
  const anims = [];
  layer.el.querySelectorAll('animate, animateTransform, animateMotion, animateColor').forEach(a => {
    const tag = a.tagName;
    const attr = a.getAttribute('attributeName') || '';
    const dur = a.getAttribute('dur') || '?';
    const rep = a.getAttribute('repeatCount') || '1';
    const vals = (a.getAttribute('values') || '').slice(0, 60);
    anims.push(`${tag}(${attr || (tag==='animateMotion'?'motion':'')}) dur=${dur} repeat=${rep} values=[${vals}]`);
  });
  if (!anims.length) return 'No SMIL animations found.';
  return anims.slice(0, 12).join('\n');
}

/**
 * Apply an AI result to a native editable text layer without allowing the
 * model to replace the user's copy. The model is asked for SVG, but it can
 * occasionally return the prompt as plain text or put prompt-like text
 * inside a generated <text> element. In both cases, keep the existing layer
 * content and only accept valid SVG/SMIL output.
 */
function applyAITextLayerResult(layer, raw, options = {}) {
  return mergeAITextArtwork(layer, raw, options);
}

// ── Context-aware AI SMIL Generator ──
window.runAIPrompt = async function() {
  const prompt = document.getElementById('ai-prompt').value.trim();
  if (!prompt) return;
  const btn = document.getElementById('ai-gen-btn');
  const statusEl = document.getElementById('ai-status');
  btn.disabled = true;
  btn.textContent = '… thinking';
  statusEl.textContent = 'Generating…';

  const W = svgWidth, H = svgHeight;
  const selectedLayer = layers.find(l => l.id === selectedLayerId);
  const selectedTextElement = selectedLayer?.el?.querySelector?.('text');
  const protectTextContent = !!selectedTextElement;
  const libAsset = libContextId ? libraryAssets.find(a => a.id === libContextId) : null;
  const isLibCtx = libAsset && !selectedLayer;
  const action = aiCurrentAction || (isLibCtx ? 'create' : selectedLayer ? 'modify' : 'create');

  // Style preset instruction
  const presetKey = document.getElementById('ai-style-preset')?.value || 'media-forge';
  const presetInstr = AI_STYLE_PRESETS[presetKey] || '';

  // Reference block
  const refBlock = buildAIReferencePromptBlock();
  const visualBlock = buildAIVisualPromptBlock();

  // Logo role detection
  const targetLayer = selectedLayer;
  const isLogoTarget = targetLayer && isLogoLike(targetLayer);
  const logoRules = (isLogoTarget || aiCurrentAction === 'create') && (prompt.toLowerCase().includes('logo') || prompt.toLowerCase().includes('icon') || prompt.toLowerCase().includes('badge'))
    ? buildLogoPromptRules(targetLayer)
    : '';

  let layerContext = '';
  if (selectedLayer) {
    try { layerContext = serializeArtwork(selectedLayer.el); } catch(e){}
    if (layerContext.length > 4000) layerContext = layerContext.slice(0, 4000) + '…[truncated]';
  }

  const idata = selectedLayer ? getInspData(selectedLayer.id) : null;
  const durInfo = idata ? ` Layer time range: ${idata.start}s – ${idata.end}s, repeat: ${idata.repeat}.` : '';
  const animSummary = selectedLayer ? getAnimSummary(selectedLayer) : '';

  const textContent = selectedLayer?.textProps?.content ?? selectedTextElement?.textContent;
  const textCtx = protectTextContent
    ? `This layer contains editable text. Its exact current text content is ${JSON.stringify(textContent || '')}. Preserve those characters exactly; never replace them with the user's request, a layer name, an explanation, or placeholder copy. For animation, add SMIL animation children to the existing <text> element and do not rewrite its text content.${selectedLayer?.textProps ? ` fontSize: ${selectedLayer.textProps.fontSize}, color: ${selectedLayer.textProps.color}.` : ''}`
    : '';

  const libCtxNote = isLibCtx
    ? `Library asset context: "${libAsset.name}" (category: ${libAsset.category}). Create a NEW reusable asset.\n`
    : '';

  let systemMsg = `You are an SVG SMIL expert working on a ${W}x${H} animated banner.\n` +
    `Canvas: ${W}×${H}, center: ${W/2},${H/2}.\n` +
    buildAIResponsiveLayoutBlock(W, H) + '\n' +
    (presetInstr ? `Style: ${presetInstr}\n` : `Palette: #08111C #0F1F34 #19E6FF #35B8FF #9CFF2E.\n`) +
    `Rules: SMIL only, repeatCount="indefinite" unless told otherwise, no JS, no external refs.\n` +
    `For gradients: define <linearGradient> in <defs>.\n` +
    `IMPORTANT: Only modify the selected layer. Never overwrite unrelated layers.\n` +
    (libCtxNote) +
    (logoRules ? logoRules + '\n' : '') +
    (selectedLayer ? `Selected layer: "${selectedLayer.name}" (type: ${selectedLayer.type}). Anim duration: ${selectedLayer.svgDuration||0}s.\n` : '') +
    (animSummary ? `Current animations:\n${animSummary}\n` : '') +
    (textCtx ? textCtx + '\n' : '') +
    (refBlock) +
    visualBlock;

  if (action === 'create' || !selectedLayer) {
    systemMsg += `Task: CREATE a brand-new SVG layer.\n` +
      `Output ONLY the inner content of a <g> element (no wrapping <g> tag, no <svg>, no XML header).\n` +
      `Make it fit within the canvas and look great with the existing dark-tech aesthetic.\n` +
      `You may include gradient definitions inline using <defs> inside the content.\n`;
  } else if (action === 'explain') {
    systemMsg += `Task: EXPLAIN this layer to the designer. Include:\n` +
      `1. What the layer visually shows\n` +
      `2. A plain-English breakdown of each animation (what moves/fades, timing, repeats)\n` +
      `3. The overall effect/purpose\n` +
      `Be concise but thorough. Use bullet points.\n` +
      `Layer name: "${selectedLayer.name}".${durInfo}\nLayer SVG:\n${layerContext}`;
  } else {
    const taskMap = {
      modify:   'MODIFY the layer as described. Return the complete updated inner content of the <g>.',
      improve:  'IMPROVE the layer (better visuals, smoother animation, cleaner code). Return the complete updated inner content.',
      animate:  'ADD or ENHANCE SMIL animations on the layer. You can add gradient-shift animations using animateTransform on linearGradient gradientTransform. Return the complete updated inner content.',
      optimize: 'OPTIMISE the layer (remove redundancy, simplify paths, keep the visual identical). Return the complete updated inner content.',
    };
    systemMsg += `Task: ${taskMap[action] || taskMap.modify}\n` +
      `You are editing layer "${selectedLayer.name}".${durInfo}\n` +
      `IMPORTANT: Only modify this layer. Do not reference or overwrite any other layer.\n` +
      `Current layer SVG:\n${layerContext}\n\n` +
      `Output ONLY the new inner content of the <g> element (no wrapping <g>, no <svg>, no XML declaration).\n` +
      `You may include <defs> blocks for gradients inside the output.`;
  }

  try {
    const completion = await callSmartAIChat({
      messages: [
        { role: 'system', content: systemMsg },
        { role: 'user',   content: aiVisualReference ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: getAIVisualVisionUrl() } },
        ] : prompt }
      ]
    });
    let raw = smartAIContent(completion).trim();
    // Strip fences / outer tags
    raw = raw.replace(/^```[a-z]*\n?/,'').replace(/```\s*$/,'');
    raw = raw.replace(/^<g[^>]*>/i,'').replace(/<\/g>\s*$/i,'');

    if (action === 'explain') {
      // Show explanation in a toast + status
      statusEl.textContent = '';
      showConfirm(raw.slice(0, 600), null);
      return;
    }

    if (!svgDoc) { statusEl.textContent = 'No SVG loaded.'; return; }

    if ((action === 'create' || !selectedLayer)) {
      if (isLibCtx) {
        // CREATE library asset
        const ns = 'http://www.w3.org/2000/svg';
        const wrapper = document.createElementNS(ns,'svg');
        wrapper.setAttribute('xmlns', ns);
        wrapper.setAttribute('viewBox', `0 0 ${W} ${H}`);
        wrapper.setAttribute('width', W); wrapper.setAttribute('height', H);
        wrapper.innerHTML = raw;
        const assetId = 'lib-ai-' + Date.now().toString(36);
        const det = detectSvgDuration(wrapper);
        const newAsset = {
          id: assetId, name: '✨ ' + prompt.slice(0,22),
          category: libAsset.category || 'Effects',
          tags: 'ai generated', animType: det > 0 ? 'SMIL' : 'static',
          duration: det, author: 'AI',
          svgContent: serializeArtwork(wrapper),
          thumb: '', favorite: false,
        };
        const saved = await libCreate(newAsset);
        if (!saved?.success) { statusEl.textContent = '✕ Library asset was not saved'; return; }
        libSelectedId = assetId; libContextId = assetId;
        libRender();
        statusEl.textContent = '✓ Library asset created';
      } else {
        // CREATE: new layer on canvas
        const rootWrapper = svgDoc.getElementById('root-wrapper') || svgDoc;
        const g = document.createElementNS('http://www.w3.org/2000/svg','g');
        const id = 'ai-layer-' + Date.now().toString(36);
        g.id = id;
        g.innerHTML = raw;
        rootWrapper.appendChild(g);
        const newLayer = { id, name: '✨ ' + prompt.slice(0,22), type:'svg', visible: true, locked: false, el: g, data: makeLayerData(), timing:detectLayerTiming(g,PROJECT_DURATION), animMode:'preserve',svgDuration:detectSvgDuration(g) };
        layers.push(newLayer);
        applyLayerTiming(newLayer);
        Timeline.syncNewLayer();
        ptSelect(id, null);
        renderLayerTree();
        statusEl.textContent = '✓ New layer created';
      }
    } else {
      // EDIT: replace selected layer inner content
      const applied = protectTextContent
        ? applyAITextLayerResult(selectedLayer, raw, { requireAnimation: action === 'animate' })
        : (selectedLayer.el.innerHTML = raw, true);
      if (!applied) {
        statusEl.textContent = protectTextContent
          ? '⚠ AI returned no valid SVG animation; text kept'
          : '⚠ AI returned no valid SVG';
        return;
      }
      // Generated SMIL is on the project clock; do not re-add an earlier manual placement offset.
      if(!protectTextContent){selectedLayer.timing.sourceStart=selectedLayer.timing.startTime;selectedLayer.timing.sourceDuration=detectSvgDuration(selectedLayer.el)||null;}
      selectedLayer.el.querySelectorAll('animate,animateTransform,animateMotion,set').forEach(a=>{if(!a.hasAttribute('data-mf-transition')&&!a.hasAttribute('data-mf-text-timing')&&!a.hasAttribute('data-mf-paint-effect'))rememberAnimationTiming(a);});
      renderLayerTree();
      renderInspector(selectedLayer.id);
      statusEl.textContent = `✓ "${selectedLayer.name}" updated`;
    }

    if (selectedLayer) applyLayerTiming(selectedLayer);
    Timeline.syncNewLayer();
    document.getElementById('ai-prompt').value = '';
    setTimeout(() => { statusEl.textContent = ''; }, 4000);
  } catch(err) {
    console.error(err);
    statusEl.textContent = '⚠ ' + err.message.slice(0, 50);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ Ask WebSim';
  }
};

// ══════════════════════════════════════════════════════════
// MENU BAR
// ══════════════════════════════════════════════════════════
let _openMenu = null;
window.toggleMenu = function(id) {
  const item = document.getElementById(id);
  const dd = item?.querySelector('.menu-dropdown');
  const btn = item?.querySelector('.menu-btn');
  if (!dd) return;
  if (dd.classList.contains('open')) {
    dd.classList.remove('open');
    if (btn) btn.classList.remove('open');
    ['position', 'top', 'left', 'max-height', 'overflow-y'].forEach(prop => dd.style.removeProperty(prop));
    _openMenu = null;
  } else {
    closeMenus();
    dd.classList.add('open');
    if (btn) btn.classList.add('open');
    if (window.matchMedia('(max-width: 760px)').matches) {
      const rect = btn.getBoundingClientRect();
      const left = Math.max(6, Math.min(rect.left, window.innerWidth - dd.offsetWidth - 6));
      const top = Math.min(rect.bottom, window.innerHeight - 80);
      dd.style.position = 'fixed';
      dd.style.left = left + 'px';
      dd.style.top = top + 'px';
      dd.style.maxHeight = Math.max(120, window.innerHeight - top - 8) + 'px';
      dd.style.overflowY = 'auto';
    }
    _openMenu = id;
  }
};
window.closeMenus = function() {
  document.querySelectorAll('.menu-dropdown.open').forEach(d => {
    d.classList.remove('open');
    ['position', 'top', 'left', 'max-height', 'overflow-y'].forEach(prop => d.style.removeProperty(prop));
  });
  document.querySelectorAll('.menu-btn.open').forEach(b => b.classList.remove('open'));
  _openMenu = null;
};
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('.menu-item')) closeMenus();
});

// ══════════════════════════════════════════════════════════
// NEW PROJECT DIALOG
// ══════════════════════════════════════════════════════════
const NP_TEMPLATES = {
  templates: [
    { id: 'blank',      icon: '⬜', label: 'Blank',         sub: '1024×1024',  w: 1024, h: 1024  },
    { id: 'ai-project', icon: '✦',  label: 'Generate with AI', sub: 'Layer-first AI', w: 1024, h: 1024, aiGen: true },
    { id: 'image-ai',   icon: '◉',  label: 'Create from Image', sub: 'Vision + source layer', w: 1024, h: 1024, aiGen: true, imageSource: true },
    { id: 'coming-soon',icon: '⏳', label: 'Coming Soon',   sub: '1024×1024',  w: 1024, h: 1024, template: true },
    { id: 'promotion',  icon: '🎯', label: 'Promotion',      sub: '1200×628',   w: 1200, h: 628 },
    { id: 'youtube',    icon: '▶',  label: 'YouTube',        sub: '2560×1440',  w: 2560, h: 1440 },
    { id: 'social',     icon: '◎',  label: 'Social Media',   sub: '1080×1080',  w: 1080, h: 1080 },
    { id: 'story',      icon: '📱', label: 'Story / Reel',   sub: '1080×1920',  w: 1080, h: 1920 },
    { id: 'twitter-banner', icon: '🐦', label: 'Twitter Banner', sub: '1500×500', w: 1500, h: 500 },
    { id: 'custom',     icon: '⊞',  label: 'Custom',         sub: 'any size',   w: null, h: null },
  ],
  import: [
    { id: 'smart-import', icon: '⚡', label: 'Smart Import',   sub: 'Auto-detect layers' },
    { id: 'import-svg',   icon: '▣',  label: 'Import SVG',     sub: 'Any SVG file' },
    { id: 'open-project', icon: '📂', label: 'Open Project',   sub: '.json file' },
  ],
};

let _npSelected = null;
let _npImageFile = null;

window.showNewProjectDialog = function(preselect) {
  const overlay = document.getElementById('np-overlay');
  overlay.classList.remove('hidden');
  _npImageFile = null;
  npTab('templates', document.querySelector('.np-sidebar-item'));
  if (preselect) {
    const requestedId = preselect === 'ai' ? 'ai-project' : preselect;
    setTimeout(() => {
      const card = document.querySelector(`.np-card[data-id="${requestedId}"]`);
      if (card) { card.click(); }
    }, 50);
  }
};

window.npTab = function(tab, btn) {
  document.querySelectorAll('.np-sidebar-item').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const content = document.getElementById('np-content');
  const createBtn = document.getElementById('np-create-btn');
  _npSelected = null;
  if (tab !== 'templates') _npImageFile = null;
  if (tab === 'templates') {
    createBtn.style.display = '';
    content.innerHTML = `<div style="font-size:7px;letter-spacing:3px;color:#19E6FF;opacity:0.35;margin-bottom:10px;text-transform:uppercase">Select a template</div><div class="np-grid" id="np-grid"></div>`;
    const grid = document.getElementById('np-grid');
    NP_TEMPLATES.templates.forEach(t => {
      const card = document.createElement('div');
      card.className = 'np-card'; card.dataset.id = t.id;
      card.innerHTML = `<div class="np-card-icon">${t.icon}</div><div class="np-card-label">${t.label}</div><div class="np-card-sub">${t.sub}</div>`;
      card.onclick = () => {
        document.querySelectorAll('.np-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        _npSelected = t;
        if (t.imageSource) {
          renderNewProjectImageChooser();
        } else {
          document.getElementById('np-image-chooser')?.remove();
        }
      };
      grid.appendChild(card);
    });
  } else if (tab === 'import') {
    createBtn.style.display = 'none';
    content.innerHTML = `<div style="font-size:7px;letter-spacing:3px;color:#19E6FF;opacity:0.35;margin-bottom:10px;text-transform:uppercase">Import Options</div><div class="np-grid" id="np-grid"></div>`;
    const grid = document.getElementById('np-grid');
    NP_TEMPLATES.import.forEach(t => {
      const card = document.createElement('div');
      card.className = 'np-card'; card.dataset.id = t.id;
      card.innerHTML = `<div class="np-card-icon">${t.icon}</div><div class="np-card-label">${t.label}</div><div class="np-card-sub">${t.sub}</div>`;
      card.onclick = () => {
        document.getElementById('np-overlay').classList.add('hidden');
        if (t.id === 'smart-import') triggerSmartImport();
        else if (t.id === 'import-svg') triggerImportLayer();
        else if (t.id === 'open-project') triggerLoadProject();
      };
      grid.appendChild(card);
    });
  } else if (tab === 'recent') {
    createBtn.style.display = 'none';
    content.innerHTML = `<div style="font-size:9px;color:#19E6FF;opacity:0.3;text-align:center;padding:40px 0;letter-spacing:2px">No recent projects</div>`;
  }
};

function renderNewProjectImageChooser() {
  const content = document.getElementById('np-content');
  if (!content || document.getElementById('np-image-chooser')) return;
  const chooser = document.createElement('div');
  chooser.id = 'np-image-chooser';
  chooser.className = 'np-image-chooser';
  chooser.innerHTML = `
    <div class="np-image-chooser-title">VISUAL CONCEPTION SOURCE</div>
    <div class="np-image-chooser-row">
      <div id="np-image-preview" class="np-image-preview"><span>＋</span></div>
      <div class="np-image-chooser-copy">
        <div id="np-image-file-name">Choose a static image to guide the AI</div>
        <div>PNG · JPG · WEBP · GIF · AVIF · SVG</div>
        <button class="np-btn" type="button" onclick="SmilStudio.pickNPImage()">Choose image…</button>
      </div>
    </div>
    <div class="np-image-chooser-note">The image becomes an editable source layer and a visual reference for planning, logos, animation, and every generated layer.</div>`;
  content.appendChild(chooser);
}

window.pickNPImage = function() {
  document.getElementById('np-image-file-input')?.click();
};

window.npImageFileSelected = function(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !isVisionFile(file)) {
    showToast('⚠ Choose a supported image file');
    return;
  }
  _npImageFile = file;
  const nameEl = document.getElementById('np-image-file-name');
  if (nameEl) nameEl.textContent = `✓ ${file.name}`;
  const preview = document.getElementById('np-image-preview');
  if (preview) {
    preview.innerHTML = '';
    const image = document.createElement('img');
    image.src = URL.createObjectURL(file);
    image.alt = '';
    preview.appendChild(image);
  }
};

window.npCreate = function() {
  if (!_npSelected) { showToast('Select a template first'); return; }
  const t = _npSelected;
  if (t.imageSource && !_npImageFile) {
    showToast('Choose an image to create from');
    renderNewProjectImageChooser();
    return;
  }
  document.getElementById('np-overlay').classList.add('hidden');
  if (t.id === 'blank') { Timeline.pause(); layers.forEach(layer => layer.onRemove?.()); siClearQueue(); }
  if (t.id === 'ai-project') {
    // Switch to AI Project Designer mode
    svgWidth = t.w || 1024; svgHeight = t.h || 1024;
    initCanvas(); updateCanvasSize();
    setAIMode('project');
    // Scroll right panel to AI section
    const aiPanel = document.getElementById('ai-panel');
    if (aiPanel) aiPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Open AI panel if collapsed
    const aiBody = document.getElementById('ai-panel-body');
    if (aiBody && aiBody.style.display === 'none') { toggleAIPanel(); }
    showToast('✦ AI Project Designer ready — describe your banner');
    return;
  }
  if (t.id === 'image-ai') {
    svgWidth = t.w || 1024; svgHeight = t.h || 1024;
    initCanvas(); updateCanvasSize();
    setAIMode('project');
    const aiPanel = document.getElementById('ai-panel');
    if (aiPanel) aiPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const aiBody = document.getElementById('ai-panel-body');
    if (aiBody && aiBody.style.display === 'none') toggleAIPanel();
    const file = _npImageFile;
    _npImageFile = null;
    awaitAIVisualReference(file, { addLayer: true });
    const projectPrompt = document.getElementById('ai-project-prompt');
    if (projectPrompt && !projectPrompt.value.trim()) {
      projectPrompt.value = 'Create a polished animated project from this visual conception source. Preserve its core identity, composition, and visual language while translating it into editable layers.';
    }
    showToast('◉ Visual source loaded — AI vision is ready');
    return;
  }
  if (t.id === 'custom') {
    showConfirm('Custom format: set width and height in the toolbar below.', null);
    return;
  }
  if (t.w && t.h) {
    // Apply size
    svgWidth = t.w; svgHeight = t.h;
    initCanvas();
    updateCanvasSize();
    // Update format tabs
    document.querySelectorAll('.fmt-tab').forEach(b => b.classList.remove('active'));
    const matching = document.querySelector(`.fmt-tab[data-fmt]`);
    // Load template if applicable
    if (t.template && t.id === 'coming-soon') {
      loadComingSoonTemplate();
    } else if (t.id === 'blank') {
      renderLayerTree(); renderInspector(null); resetHistory();
    } else {
      // Create a text layer with the template name as placeholder
      const layer = createTextLayer({ content: t.label.toUpperCase(), fontSize: Math.min(t.w, t.h) * 0.06 });
      layer.name = 'Title';
      layer.role = 'Main Title'; layer.anchor = 'center';
      selectLayer(layer.id); renderLayerTree();
    }
    Timeline.play(); setPlayActive();
    setProjectName(t.label);
    showToast(`✓ New project: ${t.label} (${t.w}×${t.h})`);
    // update custom inputs
    document.getElementById('custom-w').value = t.w;
    document.getElementById('custom-h').value = t.h;
  }
};

function getProjectName() {
  const el = document.getElementById('project-name-display');
  const value = el && 'value' in el ? el.value : el?.textContent;
  return String(value || '').trim() || 'Untitled Project';
}

function setProjectName(name) {
  const value = String(name || '').trim() || 'Untitled Project';
  const el = document.getElementById('project-name-display');
  if (!el) return value;
  if ('value' in el) el.value = value;
  else el.textContent = value;
  el.title = `Project name: ${value}`;
  document.querySelectorAll('.export-control').forEach(row => row.syncName?.());
  return value;
}
window.setProjectName = setProjectName;

window.saveProjectAs = function() {
  const name = prompt ? 'Project' : 'Project'; // use custom later
  showConfirm('Save Project As — enter a name in the file download dialog.', () => saveProject());
};

// ══════════════════════════════════════════════════════════
// SMART IMPORT
// ══════════════════════════════════════════════════════════
let _siParsedLayers = []; // pending layers from smart import
let siAssets = [];
let siSelectedId = null;
let siBusy = false;
let siEpoch = 0;
const siSelectedIds = new Set();

function siLayersForAsset(asset) {
  if (!asset) return [];
  const mode = document.getElementById('si-import-mode')?.value || 'auto';
  const deeper = !!document.getElementById('si-deeper')?.checked;
  const cacheKey = mode + ':' + deeper;
  if (!asset.edited && asset.parsedMode === cacheKey && asset.parsedLayers?.length) return asset.parsedLayers;
  const {svg, repairedIds} = parseSmartSvg(asset.svg);
  namespaceImportedIds(svg,asset.importPrefix ||= 'si-'+crypto.randomUUID());
  const plan = planSmartImport(svg,{mode,deeper});
  const entries = plan.entries;
  asset.preparedSvg = serializeSmartSvg(svg);
  asset.parsedMode = cacheKey;
  asset.fallbackReason = plan.reason;
  asset.diagnostic = {
    file:asset.name, canvas:asset.width+'×'+asset.height, viewBox:svg.getAttribute('viewBox'),
    nativeLayers:plan.native && mode !== 'original', projectDuration:asset.duration > 0 ? asset.duration : PROJECT_DURATION,
    groups:svg.querySelectorAll('g').length, extracted:entries.length,
    smil:svg.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set').length,
    cssKeyframes:([...svg.querySelectorAll('style')].map(s=>s.textContent).join('\n').match(/@(?:-webkit-)?keyframes\b/g)||[]).length,
    shared:svg.querySelectorAll('defs > *').length, repairedIds:asset.repairedIds || repairedIds,
    ...analyzeSvgTiming(svg), embedded:entries.filter(e=>e.embedded).length,
    warnings:[...svg.querySelectorAll('[data-mf-css-warning],[data-mf-import-warning]'),svg].flatMap(node=>['data-mf-css-warning','data-mf-import-warning'].map(key=>node.getAttribute(key)).filter(Boolean)),
  };
  if (plan.reason) {
    document.getElementById('si-log-wrap').style.display = '';
    siLog('↳ '+mode.toUpperCase()+': '+plan.reason+' · kept as one source layer','si-warn');
  }
  const defsContent = entries[0].wholeDocument ? '' : smartResourceMarkup(svg, entries);
  asset.parsedLayers = entries.map((entry, i) => {
    const name = entry.wholeDocument ? asset.name.replace(/\.svg$/i,'') : smartLayerLabel(entry.source, i);
    let dur=0, role='Custom';
    try { dur=smartSvgDuration(entry.el);role=guessLayerRole({name,type:'svg'}); }
    catch (error) { siLog('⚠ '+name+': timing analysis unavailable: '+error.message,'si-warn'); }
    if(entry.sourceTimed || entry.wholeDocument)isolateOriginalSvgHost(entry.el);
    if(entry.embedded)entry.el.setAttribute('data-mf-import-embedded','true');
    const savedTiming=entry.source.getAttribute('data-mf-layer-timing');
    if(savedTiming)entry.el.setAttribute('data-mf-layer-timing',savedTiming);
    return {el:entry.el,name,role,dur,animMode:entry.source.getAttribute('data-mf-animation-mode'),embedded:entry.embedded,sourceTimed:entry.sourceTimed,wholeDocument:entry.wholeDocument,docW:asset.width,docH:asset.height,defsContent:i===0?defsContent:''};
  });
  return asset.parsedLayers;
}

function siRetryMode() {
  const asset = siAssets.find(a=>a.id===siSelectedId);
  if (!asset) return;
  try {
    _siParsedLayers = siLayersForAsset(asset);
    delete asset.error; siRenderAssets();
  } catch (error) {
    _siParsedLayers = [];
    asset.error = error.message; siRenderAssets();
    siLog('✕ '+error.message,'si-warn'); showToast('✕ Smart Import: '+error.message);
  }
}

function siClearQueue() {
  siEpoch++;
  siAssets = []; siSelectedId = null; siSelectedIds.clear(); _siParsedLayers = []; siBusy = false;
  document.getElementById('si-log').replaceChildren();
  document.getElementById('si-log-wrap').style.display = 'none';
  siRenderAssets();
}
function siSetPreview(id) {
  siSelectedId = id;
  const asset = siAssets.find(a => a.id === id);
  try { _siParsedLayers = siLayersForAsset(asset); if (asset) delete asset.error; }
  catch (error) { _siParsedLayers = []; if (asset) asset.error = error.message; siLog('⚠ ' + error.message, 'si-warn'); }
  siRenderAssets();
}

function siRenderAssets() {
  const list = document.getElementById('si-assets');
  list.replaceChildren();
  renderSmartImportList(list, {
    assets: siAssets, selected: siSelectedIds, focused: siSelectedId, busy: siBusy,
    toggle: (id, checked) => { if (checked) siSelectedIds.add(id); else siSelectedIds.delete(id); siSetPreview(id); },
    preview: siSetPreview,
    remove: id => {
      siAssets = siAssets.filter(a => a.id !== id); siSelectedIds.delete(id);
      if (siSelectedId === id) siSelectedId = siAssets[0]?.id || null;
      siSetPreview(siSelectedId);
    },
    add: id => window.siApply(false, [id]),
  });
  const count = siAssets.filter(a => siSelectedIds.has(a.id) && !a.error).length;
  document.getElementById('si-selection-count').textContent = count + ' selected';
  for (const id of ['si-apply-btn', 'si-library-btn']) {
    const button = document.getElementById(id); button.style.display = ''; button.disabled = siBusy || !count;
  }
  document.getElementById('si-dropzone').style.display = '';
  document.getElementById('si-zip-btn').disabled = siBusy || !siAssets.length;
  const current = siAssets.find(a=>a.id===siSelectedId), diagnostic = current?.diagnostic;
  const summary = document.getElementById('si-summary');
  if (summary) summary.textContent = diagnostic ?
    `${diagnostic.file} · ${diagnostic.canvas} · viewBox ${diagnostic.viewBox}\n` +
    `${diagnostic.groups} groups → ${diagnostic.extracted} layers · ${diagnostic.embedded} embedded · ${diagnostic.smil} SMIL · ${diagnostic.cssAnimationCount} CSS animations (${diagnostic.cssKeyframes} keyframes)\n` +
    `${diagnostic.shared} shared resources · ${diagnostic.repairedIds} repaired IDs · Project ${diagnostic.projectDuration}s\n` +
    `Source ${diagnostic.sourceDuration ? diagnostic.sourceDuration+'s' : diagnostic.hasInfinite ? 'indefinite' : 'undetermined/static'}` +
    (diagnostic.finiteSequenceDuration ? ` · finite sequence ${Number(diagnostic.finiteSequenceDuration.toFixed(6))}s` : '') +
    (diagnostic.periods.length ? ` · periods ${diagnostic.periods.map(n=>Number(n.toFixed(6))).join(', ')}s` : '') + '\n' +
    (diagnostic.nativeLayers ? 'Saved MF layer metadata takes priority in this mode.\n' : '') +
    (diagnostic.hasUnresolved ? '⚠ Some source clocks require runtime evaluation. ' : '') +
    (current.fallbackReason ? '↳ '+current.fallbackReason : '') +
    (diagnostic.warnings.length ? '\n⚠ '+[...new Set(diagnostic.warnings)].join('\n⚠ ') : '') : '';
  const preview = document.getElementById('si-preview');
  if (preview) {
    preview.replaceChildren();
    if (current) preview.append(buildSharedThumbElement({svgContent:current.preparedSvg || current.svg,size:100,playOnHover:true}));
  }
}

async function siProcessFiles(files, kind = 'format') {
  if (siBusy) return;
  const valid = [...files].filter(f => /\.svg$/i.test(f.name) || f.type === 'image/svg+xml');
  if (!valid.length) { showToast('⚠ SVG files only'); return; }
  const epoch = siEpoch;
  siBusy = true;
  document.getElementById('si-apply-btn').disabled = true;
  siRenderAssets();
  try {
    for (const file of valid) {
      if (epoch !== siEpoch) break;
      try {
        const asset = await siProcessFile(file, epoch);
        if (!asset || epoch !== siEpoch) continue;
        asset.kind = kind;
        asset.id = 'si-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
        siAssets.push(asset); siSelectedIds.add(asset.id);
        siSelectedId = asset.id;
      } catch (error) { siLog('⚠ ' + file.name + ': ' + error.message, 'si-warn'); }
    }
  } finally {
    if (epoch === siEpoch) { siBusy = false; siSetPreview(siSelectedId); }
  }
}

window.siAssetSelected = function(e, kind) {
  siProcessFiles(e.target.files, kind); e.target.value = '';
};

window.siSaveZIP = async function() {
  if (siBusy || !siAssets.length) return;
  const button = document.getElementById('si-zip-btn'); button.disabled = true;
  try {
    const JSZip = await getJSZip(), zip = new JSZip();
    const used = new Set();
    siAssets.forEach(asset => {
      const stem = asset.kind === 'format' ? 'banner-' + asset.width + 'x' + asset.height : asset.kind;
      let name = stem + '.svg', n = 2;
      while (used.has(name)) name = stem + '-' + n++ + '.svg';
      used.add(name); zip.file(name, asset.svg);
    });
    const blob = await zip.generateAsync({type:'blob', compression:'DEFLATE'});
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = getExportBaseName() + '.zip'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    showToast('✓ Saved ' + siAssets.length + ' SVGs with SMIL animations');
  } catch (error) { showToast('⚠ ZIP export failed: ' + error.message); }
  finally { siRenderAssets(); }
};

window.triggerSmartImport = function() {
  document.getElementById('si-overlay').classList.remove('hidden');
  document.getElementById('si-log').innerHTML = '';
  document.getElementById('si-log-wrap').style.display = 'none';
  document.getElementById('si-dropzone').style.display = '';
  siRenderAssets();
  siSetPreview(siSelectedId);
};

window.siHandleDrop = function(e) {
  e.preventDefault();
  const files = e.dataTransfer.files;
  const dz = document.getElementById('si-dropzone');
  dz.style.borderColor = '#19E6FF33'; dz.style.opacity = '0.5';
  siProcessFiles(files);
};

window.siFileSelected = function(e) {
  siProcessFiles(e.target.files);
  e.target.value = '';
};

function siLog(msg, cls) {
  const log = document.getElementById('si-log');
  const line = document.createElement('div');
  line.textContent = msg;
  if (cls) line.className = cls;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

async function siProcessFile(file, epoch = siEpoch) {
  document.getElementById('si-log-wrap').style.display = '';
  document.getElementById('si-dropzone').style.display = '';
  siLog('⚡ Smart Import: ' + file.name, 'si-info');
  const text = await file.text();
  if (epoch !== siEpoch) return null;
  const {svg, width, height, repairedIds} = parseSmartSvg(text);
  siLog('  Original source preserved · no automatic CSS conversion','si-info');
  const savedProjectDuration=Number(svg.getAttribute('data-mf-project-duration'));
  let savedLayerEnd=0;
  for(const node of [svg,...svg.querySelectorAll('[data-mf-layer-timing]')])try{const timing=JSON.parse(node.getAttribute('data-mf-layer-timing'));if(Number.isFinite(timing?.endTime))savedLayerEnd=Math.max(savedLayerEnd,timing.endTime);}catch{}
  const asset = { name:file.name, width, height, repairedIds, originalSvg:text, duration:savedProjectDuration>0?savedProjectDuration:savedLayerEnd||smartSvgDuration(svg), svg:serializeSmartSvg(svg) };
  const entries=siLayersForAsset(asset);
  if(!entries.length) throw new Error('SVG contains no displayable content');
  _siParsedLayers=entries;
  asset.parsedLayers=entries;
  siLog('  Canvas: ' + width + '×' + height + ' · original paint order preserved', 'si-info');
  if(repairedIds)siLog('  ✓ Repaired ' + repairedIds + ' duplicate resource IDs', 'si-ok');
  if(svg.querySelector('style'))siLog('  Native CSS retained; no equivalence or conversion assumed','si-info');
  if(asset.diagnostic?.nativeLayers)siLog('  Saved MF layer metadata takes priority in this mode','si-info');
  entries.forEach((item,i)=>siLog('  ['+(i+1)+'] '+item.name+(item.embedded?' · embedded':'')+(item.dur?' · '+item.dur.toFixed(1)+'s':''),'si-ok'));
  siLog('✓ ' + entries.length + ' layers ready · gradients, symbols, filters and source styling retained', 'si-ok');
  return asset;
}

window.siApply = async function(toLibrary = false, onlyIds = null) {
  if (siBusy || !svgDoc) return;
  const ids = new Set(onlyIds || siSelectedIds);
  const queued = siAssets.filter(asset => ids.has(asset.id));
  if (!queued.length) return;
  siBusy = true; siRenderAssets();
  const added = [], errors = [], oldTime = Timeline.currentTime, wasPlaying = Timeline.playing;
  if (!toLibrary) Timeline.pause();
  try {
    for (const asset of queued) {
      try {
        const entries = siLayersForAsset(asset);
        // Prepare all of this SVG's entries before changing the current tree.
        const documents = entries.map(entry => ({ entry, svg: smartAdditionDocument(asset, entry, entries) }));
        for (const { entry, svg } of documents) {
          if (toLibrary) {
            const result = await libCreate({
              name: entry.name, svgContent: svg, thumbSvg: libGenerateThumb(svg, 120, 120),
              category: asset.kind === 'logo' ? 'Logos' : asset.kind === 'favicon' ? 'Icons' : libCatFromRole(entry.role),
              tags: ['svg', asset.kind, 'user'].join(', '), duration: entry.dur || 0,
              animType: /<animate|<set\b|@keyframes/.test(svg) ? 'SMIL' : 'static', author: 'You',
              sourceProject: getProjectName(), version: 1, favorite: false,
              dateModified: new Date().toISOString(),
            });
            if (!result?.success) throw new Error(result?.error || 'Library save failed');
            added.push(entry.name);
          } else {
            const layer = importSvgAsLayer(svg, entry.name, entry.animMode || 'preserve');
            if (!layer) throw new Error('Could not add ' + entry.name);
            added.push(layer);
          }
        }
      } catch (error) { errors.push(asset.name + ': ' + error.message); siLog('⚠ ' + errors.at(-1), 'si-warn'); }
    }
    if (!toLibrary && added.length) {
      disableAutoSortForManualOrder();
      selectedLayerIds.clear(); added.forEach(layer => selectedLayerIds.add(layer.id));
      selectedLayerId = added.at(-1).id; selectionAnchorId = selectedLayerId;
      Timeline.syncNewLayer(); Timeline.seek(oldTime);
      renderLayerTree(); renderInspector(selectedLayerId); updateTransformOverlay(); recordHistoryState();
      window.dispatchEvent(new Event('project:changed'));
    }
    showToast((errors.length ? '⚠ ' : '✓ ') + added.length + ' layer(s) added to ' + (toLibrary ? 'Library' : 'current project') + (errors.length ? ' · ' + errors.join(' · ') : ''));
  } finally {
    if (!toLibrary) { Timeline.seek(oldTime); if (wasPlaying) Timeline.play(); else Timeline.pause(); setPlayActive(); }
    siBusy = false; siRenderAssets();
  }
};

// Load the coming-soon template (extracted from init for reuse)
async function loadComingSoonTemplate() {
  try {
    const res = await fetch('coming-soon-template.svg');
    const templateText = await res.text();
    const parser = new DOMParser();
    const parsed = parser.parseFromString(templateText, 'image/svg+xml');
    const parsedSvg = parsed.querySelector('svg');
    if (parsedSvg) {
      const mainDefs = svgDoc.querySelector('defs');
      parsedSvg.querySelectorAll('defs > *').forEach(def => mainDefs.appendChild(document.importNode(def, true)));
      const rw = parsed.getElementById('root-wrapper') || parsedSvg;
      const rootWrapper = svgDoc.getElementById('root-wrapper');
      Array.from(rw.children).forEach(ch => {
        if (ch.tagName === 'animate') return;
        const imported = document.importNode(ch, true);
        if (!imported.id) imported.id = 'layer-' + Math.random().toString(36).slice(2,6);
        rootWrapper.appendChild(imported);
        const detected = detectSvgDuration(imported);
        const r = guessLayerRole({ name: imported.id, type: 'svg' });
        const layer = {
          id: imported.id, name: imported.id, type: 'svg',
          visible: true, locked: false, el: imported,
          data: makeLayerData(), timing: detectLayerTiming(imported, PROJECT_DURATION),
          animMode: 'preserve', svgDuration: detected,
          role: r, anchor: guessLayerAnchor(r),

          responsiveMode: defaultResponsiveMode(r),
          marginXPct: 0.05, marginYPct: 0.04, responsive: true
        };
        layers.push(layer);
      });
    }
    // Load default logo
    try {
      const lres = await fetch('media-forge-logo-animated.svg');
      const logoText = await lres.text();
      const logoLayer = layers.find(l => l.id === 'logo-embed');
      if (logoLayer) {
        const lparser = new DOMParser();
        const lparsed = lparser.parseFromString(logoText, 'image/svg+xml');
        const lparsedSvg = lparsed.querySelector('svg');
        if (lparsedSvg) {
          const vb2 = lparsedSvg.getAttribute('viewBox') || '0 0 1024 1024';
          const mainDefs2 = svgDoc.querySelector('defs');
          lparsedSvg.querySelectorAll('defs > *').forEach(def => mainDefs2.appendChild(document.importNode(def, true)));
          Array.from(logoLayer.el.children).filter(node => !['animate','animateTransform','animateMotion','set'].includes(node.localName)).forEach(node => node.remove());
          const innerSvg = document.createElementNS('http://www.w3.org/2000/svg','svg');
          innerSvg.setAttribute('x', Math.round(svgWidth/2 - 110)); innerSvg.setAttribute('y', '60');
          innerSvg.setAttribute('width', '220'); innerSvg.setAttribute('height', '220');
          innerSvg.setAttribute('viewBox', vb2);
          innerSvg.setAttribute('preserveAspectRatio','xMidYMid meet');
          Array.from(lparsedSvg.children).forEach(ch => { if(ch.tagName!=='defs') innerSvg.appendChild(document.importNode(ch,true)); });
          logoLayer.el.appendChild(innerSvg);
          logoLayer.name = 'Logo';
          logoLayer.svgDuration = detectSvgDuration(logoLayer.el);
          logoLayer.timing = detectLayerTiming(logoLayer.el, PROJECT_DURATION);
        }
      }
    } catch(e) { console.warn('Logo load failed', e); }
    renderLayerTree(); updateCanvasSize();
  } catch(e) { console.warn('Template load failed', e); }
}

// ══════════════════════════════════════════════════════════
// ASSET LIBRARY  — persistent, UUID-based, animated previews
// ══════════════════════════════════════════════════════════

// Simplified default library tabs
const LIB_CATEGORIES_DEFAULT = [
  'All','Backgrounds','Logos','Text','Icons','Effects','Templates','Favorites'
];

// Map old verbose categories → simplified tabs (for display filtering)
const CATEGORY_MAP = {
  'Titles':           'Text',
  'Subtitles':        'Text',
  'Frames':           'Effects',
  'Decorations':      'Effects',
  'Animated Objects': 'Effects',
  'Groups':           'Templates',
  'Projects':         'Templates',
};

// Normalize a stored category to its display tab
function normalizeCat(cat) {
  return CATEGORY_MAP[cat] || cat;
}

// All categories (for backward compat storage)
const LIB_CATEGORIES = LIB_CATEGORIES_DEFAULT;

// ══════════════════════════════════════════════════════════
// LIBRARY STORE ADAPTER
// Works with WebSim room.collection OR localStorage
// ══════════════════════════════════════════════════════════
const LS_KEY = 'mf-smil-studio-library-v1';

const LibraryStore = {
  mode: 'local',
  _useWebSim: false,
  local: createLibraryStore(),
  _remote: [],

  async init() {
    this.local.subscribe(assets => { libraryAssets = assets; if (_libReady) libRender(); libUpdateStoreModeLabel(); });
    const result = await this.loadLocal();
    _libReady = true;
    if (!result.success) libPersistenceNotice(result);
    document.getElementById('lib-storage-choice').value = this.mode;
    libRender();
    try {
      if (typeof room !== 'undefined' && room && typeof room.initialize === 'function') {
        await room.initialize();
        this._useWebSim = true;
        room.collection('library_asset_v2').subscribe(records => {
          this._remote = [...records];
          // Merge inside the local mutation queue to avoid races with edits.
          this.local.mergeRemote(records).then(saved => {
            if (!saved.success) libPersistenceNotice(saved);
          }).catch(error => showToast('✕ Cloud merge failed: ' + error.message));
        });
      }
    } catch (error) {
      this._useWebSim = false;
      console.warn('WebSim Library unavailable; local assets retained.', error);
    }
    libUpdateStoreModeLabel();
    return result;
  },

  async list() { return libraryAssets; },

  async create(assetData) {
    const result = await this.local.create({ ...assetData, storageChoice:assetData.storageChoice || this.mode });
    return result.success ? this.saveCloud(result) : result;
  },

  async update(id, changes) {
    const result = await this.local.update(id, changes);
    return result.success ? this.saveCloud(result) : result;
  },

  async delete(id) {
    const asset = libraryAssets.find(a => a.id === id);
    if (!asset) return {success:false,error:'Library asset no longer exists.'};
    if (asset.storageChoice !== 'local' && !this._useWebSim) return {success:false,error:'WebSim is unavailable. Cloud asset retained; switch it to Local only to remove just the local copy.'};
    if (asset?.storageChoice !== 'local' && this._useWebSim) {
      try {
        const response = await room.collection('library_asset_v2').delete(asset?._cloudId || id);
        if (response?.error || response?.success === false) throw new Error(String(response.error || 'Cloud delete rejected'));
      }
      catch (error) { return { success:false, error:'Cloud delete failed; asset retained. ' + error.message }; }
    }
    return this.local.remove(id);
  },

  async saveCloud(result) {
    const asset = libraryAssets.find(a => a.id === result.assetId);
    if (!asset || asset.storageChoice === 'local') return result;
    try {
      if (!this._useWebSim) throw new Error('WebSim is unavailable or offline.');
      validateLibraryAsset(asset);
      const payload = { ...asset, assetId:asset.id };
      for (const key of ['id','_cloudId','_dirty','created_at','username','user_id','type']) delete payload[key];
      const collection = room.collection('library_asset_v2');
      const response = asset._cloudId ? await collection.update(asset._cloudId, payload) : await collection.upsert({ ...payload, id:asset.id });
      if (response?.error || response?.success === false) throw new Error(String(response.error || 'Cloud save rejected'));
      return { ...result, storage:asset.storageChoice === 'both' ? 'local+websim' : 'websim' };
    } catch (error) {
      return { ...result, cloudUnavailable:true, cloudError:error.message };
    }
  },

  saveLocal() { return this.local.saveLocal(); },
  async loadLocal() {
    const result = await this.local.loadLocal();
    try {
      const snapshot = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (snapshot?.tabs && !userLibTabs.length) { userLibTabs = snapshot.tabs; saveUserLibTabs(); }
      const choice = localStorage.getItem('mf-library-storage-choice');
      this.mode = ['local','websim','both'].includes(choice) ? choice : 'local';
    } catch (error) {
      console.warn('Library preferences could not be restored', error);
    }
    return result;
  }
};

// ── Global SmΔrt Library state ──
let libraryAssets = [];
let _libReady = false;

// Public API (used throughout the app)
async function libCreate(assetData) {
  try { return libPersistenceNotice(await LibraryStore.create(assetData)); }
  catch (error) { return libPersistenceNotice({ success:false, error:error.message }); }
}

async function libUpdate(id, changes) {
  try { return libPersistenceNotice(await LibraryStore.update(id, changes)); }
  catch (error) { return libPersistenceNotice({ success:false, error:error.message }); }
}

async function libDelete(id) {
  try {
    const result = await LibraryStore.delete(id);
    if (!result.success) libPersistenceNotice(result);
    else showToast('✓ Removed from Library');
    return result;
  } catch (error) { return libPersistenceNotice({ success:false, error:error.message }); }
}

function libPersistenceNotice(result) {
  showToast(!result?.success ? '✕ Save failed — ⚠ Unsaved changes. ' + (result?.error || 'Unknown storage error. Export a backup.')
    : result.cloudUnavailable ? '⚠ Cloud unavailable — saved locally. ' + result.cloudError
    : result.storage?.includes('websim') ? '✓ Saved to WebSim' + (result.storage === 'local+websim' ? ' + locally' : '')
    : '✓ Saved locally');
  libUpdateStoreModeLabel();
  return result;
}
async function libSave() {
  const result = await LibraryStore.saveLocal();
  libPersistenceNotice(result);
  if (result.success && libLinkedFolder) try {
    const text = verifiedLibraryBackup(libraryAssets, { tabs:userLibTabs });
    const handle = await libLinkedFolder.getFileHandle('library.json', { create:true });
    const writable = await handle.createWritable(); await writable.write(text); await writable.close();
    if (await (await handle.getFile()).text() !== text) throw new Error('Folder backup read-back differs.');
    showToast('✓ Local backup verified — linked folder');
  } catch (error) { showToast('⚠ Saved locally; linked-folder backup failed: ' + error.message); }
  return result;
}
async function libLoad() { const result = await LibraryStore.loadLocal(); libRender(); return result; }

// ── Init room (delegate to LibraryStore) ──
async function libInitRoom() {
  await LibraryStore.init();
}

// ════════════════════════════════════════════════════════════
// LIBRARY JSON SAVE/LOAD
// ════════════════════════════════════════════════════════════
async function libExportJSON(assetsToExport) {
  let assets = assetsToExport || libraryAssets;
  let text;
  try {
    assets = await LibraryStore.local.exportRecords(assets);
    text = verifiedLibraryBackup(assets, { tabs:userLibTabs });
  }
  catch (error) { showToast('✕ Backup not verified: ' + error.message + ' Use Check & Repair.'); return { success:false, error:error.message }; }
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'library.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  showToast(`✓ Local backup verified — JSON download requested (${assets.length} assets)`);
  return { success:true, storage:'backup', bytes:blob.size };
}

async function libImportJSON(file) {
  if (!file) return {success:false,error:'No backup selected.'};
    try {
      const json = JSON.parse(await file.text());
      const records = libraryRecords(json);
      records.forEach(validateLibraryAsset);
      let added = 0, skipped = 0, updated = 0;
      for (const a of records) {
        const exists = libraryAssets.find(x => x.id === a.id);
        if (exists) {
          if (Number(a.version || 1) > Number(exists.version || 1) && Date.parse(a.dateModified || 0) >= Date.parse(exists.dateModified || 0)) {
            const result = await LibraryStore.update(a.id, { ...a, storageChoice:'local' });
            if (!result.success) throw new Error(result.error);
            updated++; continue;
          }
          skipped++; continue;
        }
        const result = await LibraryStore.create({ ...a, storageChoice:'local' });
        if (!result.success) throw new Error(result.error);
        added++;
      }
      if (json.tabs) {
        json.tabs.forEach(t => {
          if (!userLibTabs.find(u => u.id === t.id)) userLibTabs.push(t);
        });
        saveUserLibTabs();
      }
      libRenderCatBar();
      libRender();
      showToast(`✓ Saved locally: ${added} added, ${updated} updated, ${skipped} skipped`);
      return {success:true,storage:'indexeddb',added,updated,skipped};
    } catch(e) {
      showToast('✕ JSON restore failed: ' + e.message + ' Previously saved assets remain available.');
      return {success:false,error:e.message};
    }
}

// ── JSZip loader with CDN fallback ──
async function getJSZip() {
  if (window.JSZip) return window.JSZip;
  try {
    await import('../vendor/jszip.min.js');
    if (window.JSZip) return window.JSZip;
  } catch (error) { console.warn('Local JSZip unavailable; trying existing CDN fallbacks.',error); }
  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');
    const JSZip = mod.default || mod;
    window.JSZip = JSZip;
    return JSZip;
  } catch(cdnErr) {
    console.warn('[Library ZIP] CDN import failed', cdnErr);
  }
  try {
    const mod = await import('https://esm.sh/jszip@3.10.1');
    const JSZip = mod.default || mod;
    window.JSZip = JSZip;
    return JSZip;
  } catch(esmErr) {
    console.warn('[Library ZIP] esm.sh import failed', esmErr);
  }
  throw new Error('JSZip unavailable — add a local vendor/jszip module or connect to internet.');
}

// ════════════════════════════════════════════════════════════
// LIBRARY ZIP SAVE/LOAD
// ════════════════════════════════════════════════════════════
async function libExportZIP(assetsToExport) {
  try {
  let assets = assetListForExport(assetsToExport);
  if (!assets.length) { showToast('⚠ No assets to export'); return; }
  try { assets = await LibraryStore.local.exportRecords(assets); verifiedLibraryBackup(assets); }
  catch (error) { showToast('✕ Backup not verified: ' + error.message + ' Use Check & Repair.'); return; }
  let JSZip;
  try { JSZip = await getJSZip(); } catch(e) {
    showToast('⚠ ZIP unavailable — JSZip could not load. Try Save library.json.'); return;
  }

  const zip = new JSZip();
  const manifest = {
    schema: 'smdeltart.mf-smil-studio.library',
    version: 2,
    createdAt: new Date().toISOString(),
    tabs: userLibTabs,
    assets: []
  };

  for (const a of assets) {
    const folder = zip.folder(`assets/${a.id}`);
    // SVG content
    if (a.svgContent) folder.file('asset.svg', a.svgContent);
    // Thumb SVG
    if (a.thumbSvg)   folder.file('thumb.svg', a.thumbSvg);
    // Metadata (no svgContent/thumbSvg — files are separate)
    const {svgContent:originalSvg, thumbSvg:previewSvg, ...meta} = a;
    folder.file('metadata.json', JSON.stringify(meta, null, 2));
    manifest.assets.push(meta);
  }

  zip.file('library.json', JSON.stringify(manifest, null, 2));

  // Timestamp for filename
  const now = new Date();
  const ts = now.getFullYear().toString() +
    String(now.getMonth()+1).padStart(2,'0') +
    String(now.getDate()).padStart(2,'0') + '-' +
    String(now.getHours()).padStart(2,'0') +
    String(now.getMinutes()).padStart(2,'0');



  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const verified = await JSZip.loadAsync(blob);
  for (const asset of assets) {
    const restored = await verified.file(`assets/${asset.id}/asset.svg`)?.async('string');
    validateLibrarySvg(restored);
    if (restored !== asset.svgContent) throw new Error('ZIP verification failed for ' + asset.name);
  }
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url; el.download = `library-${ts}.zip`; el.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  showToast(`✓ Local backup verified — ZIP download requested (${assets.length} assets)`);
  return {success:true,storage:'backup',bytes:blob.size};
  } catch (error) {
    showToast('✕ ZIP backup failed: ' + error.message + ' Try Library JSON.');
    return {success:false,error:error.message};
  }
}

/** Determine which assets to export — selected > filtered > all */
function assetListForExport(assetsToExport) {
  if (assetsToExport) return assetsToExport;
  if (libSelectedIds.size > 0) return libraryAssets.filter(a => libSelectedIds.has(a.id));
  const filtered = libFilteredAssets();
  return filtered.length > 0 ? filtered : libraryAssets;
}

async function libImportZIP(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.zip')) {
    showToast('⚠ Please select a .zip file'); return;
  }
  let JSZip;
  try { JSZip = await getJSZip(); } catch(e) {
    showToast('⚠ ZIP unavailable — JSZip could not load. Try Load library.json.'); return;
  }

  try {
    const zip = await JSZip.loadAsync(file);
    const libJsonFile = zip.file('library.json');
    if (!libJsonFile) { showToast('⚠ No library.json found in ZIP'); return; }
    const manifest = JSON.parse(await libJsonFile.async('string'));

    let added = 0, skipped = 0, updated = 0;
    const records = [];
    for (const meta of libraryRecords(manifest)) {
      const svgFile   = zip.file(`assets/${meta.id}/asset.svg`);
      const thumbFile = zip.file(`assets/${meta.id}/thumb.svg`);
      const svgContent = svgFile   ? await svgFile.async('string')  : '';
      const thumbSvg   = thumbFile ? await thumbFile.async('string') : '';
      records.push(validateLibraryAsset({ ...meta, svgContent, thumbSvg, storageChoice:'local' }));
    }
    for (const record of records) {
      const {svgContent, thumbSvg, ...meta} = record;

      const existing = libraryAssets.find(x => x.id === meta.id);
      if (existing) {
        // If content differs, update
        if (existing.svgContent !== svgContent && Number(meta.version || 1) > Number(existing.version || 1) && Date.parse(meta.dateModified || 0) >= Date.parse(existing.dateModified || 0)) {
          const result = await LibraryStore.update(meta.id, { ...meta, svgContent, thumbSvg });
          if (!result.success) throw new Error(result.error);
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      const result = await LibraryStore.create({ ...meta, svgContent, thumbSvg });
      if (!result.success) throw new Error(result.error);
      added++;
    }

    if (manifest.tabs) {
      manifest.tabs.forEach(t => {
        if (!userLibTabs.find(u => u.id === t.id)) userLibTabs.push(t);
      });
      saveUserLibTabs();
    }

    libRenderCatBar();
    libRender();
    showToast(`✓ ZIP imported: ${added} added, ${skipped} skipped, ${updated} updated`);
    return {success:true,storage:'indexeddb',added,updated,skipped};
  } catch(e) {
    showToast('✕ ZIP restore failed: ' + e.message + ' Previously saved assets remain available.');
    console.error(e);
    return {success:false,error:e.message};
  }
}

// ── Clear local library ──
window.libClearLocal = function() {
  showConfirm('Clear ALL locally stored Library assets? Existing backups and legacy migration data will be kept.', async () => {
    const result = await LibraryStore.local.saveLocal([]);
    libPersistenceNotice(result);
  });
};

// ── Link Local Folder (File System Access API) ──
window.libLinkFolder = async function() {
  if (!window.showDirectoryPicker) {
    showConfirm('Folder link requires File System Access API (Chrome 86+). Use Load library.json or Load library.zip instead.', null);
    return;
  }
  try {
    const dirHandle = await window.showDirectoryPicker();
    libLinkedFolder = dirHandle;
    showToast('✓ Folder linked: ' + dirHandle.name + '. Save locally also writes and verifies library.json in this folder.');
  } catch(e) {
    if (e.name !== 'AbortError') showToast('⚠ Folder access denied');
  }
};
let libLinkedFolder = null;

let libSelectedId = null;
let libCurrentCat = 'All';
let libSearchQuery = '';
let libContextId  = null;

// ── Compatibility wrapper — builds a static data-URI SVG paused at pauseTime ──
function buildThumbDataURI(svgEl, W, H, pauseTime) {
  return _buildFrozenThumbDataURI(svgEl, W, H, pauseTime ?? (PROJECT_DURATION / 2));
}

// ── Generate SVG thumbnail string (for lib asset storage) — uses frozen helper ──
function libGenerateThumb(svgContent, w=80, h=80) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgContent, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return '';
    // Freeze at mid-duration
    const frozen = serializeSvgPausedAtTime(svgEl, PROJECT_DURATION / 2);
    // Wrap in a sized SVG
    const vb = svgEl.getAttribute('viewBox') || `0 0 ${w} ${h}`;
    const ns = 'http://www.w3.org/2000/svg';
    const mini = document.createElementNS(ns, 'svg');
    mini.setAttribute('xmlns', ns);
    mini.setAttribute('width', w); mini.setAttribute('height', h);
    mini.setAttribute('viewBox', vb);
    mini.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    // Re-parse frozen and copy children
    const frozenDoc = new DOMParser().parseFromString(frozen, 'image/svg+xml');
    const frozenSvg = frozenDoc.querySelector('svg');
    if (frozenSvg) {
      Array.from(frozenSvg.childNodes).forEach(ch => mini.appendChild(document.importNode(ch, true)));
    }
    return serializeArtwork(mini);
  } catch (error) { console.warn('Library thumbnail unavailable; original SVG retained.', error); return ''; }
}

// ── Category emoji map ──
function libCategoryEmoji(cat) {
  const map = {
    'Backgrounds':'🌌','Logos':'◎','Titles':'𝐓','Subtitles':'𝐬',
    'Icons':'⬡','Effects':'✦','Frames':'⊡','Decorations':'❋',
    'Animated Objects':'⟳','Groups':'⊞','Templates':'⬜',
    'Projects':'📁','Favorites':'★'
  };
  return map[cat] || '▣';
}

// ── Guess library category from layer role (simplified) ──
function libCatFromRole(role) {
  const map = {
    'Background':            'Backgrounds',
    'Decorative Background': 'Effects',
    'Effect':                'Effects',
    'Logo':                  'Logos',
    'Main Title':            'Text',
    'Subtitle':              'Text',
    'Icon':                  'Icons',
    'Badge':                 'Icons',
    'Button':                'Effects',
    'Footer':                'Text',
    'Watermark':             'Effects',
    'Overlay':               'Effects',
    'Custom':                'Templates',
  };
  return map[role] || 'Templates';
}

// ── User custom tabs ──
const USER_TABS_KEY = 'mf-smil-studio-library-tabs-v1';
let userLibTabs = [];

function loadUserLibTabs() {
  try {
    const saved = localStorage.getItem(USER_TABS_KEY);
    if (saved) userLibTabs = JSON.parse(saved);
  } catch(e) { userLibTabs = []; }
}

function saveUserLibTabs() {
  try { localStorage.setItem(USER_TABS_KEY, JSON.stringify(userLibTabs)); }
  catch (error) { console.warn('Library tab preferences could not be saved.',error); }
}

function allLibTabs() {
  return [...LIB_CATEGORIES_DEFAULT, ...userLibTabs.map(t => t.name)];
}

function addUserTab(name) {
  const tab = { id: 'utab-' + Date.now().toString(36), name: name || 'New Tab', userCreated: true };
  userLibTabs.push(tab);
  saveUserLibTabs();
  return tab;
}

// Multi-select state
let libSelectedIds = new Set();

// ── Update store-mode label ──
function libUpdateStoreModeLabel() {
  const el = document.getElementById('lib-store-mode');
  if (el) el.textContent = (LibraryStore.local.dirty ? '⚠ Unsaved changes · ' : 'IndexedDB · ') +
    (LibraryStore._useWebSim ? 'WebSim available' : 'Cloud unavailable');
}

function libStorageChoice(value) {
  LibraryStore.mode = ['local','websim','both'].includes(value) ? value : 'local';
  try { localStorage.setItem('mf-library-storage-choice', LibraryStore.mode); }
  catch (error) { showToast('⚠ Storage preference could not be saved: ' + error.message); }
}
async function libSaveChosen() {
  const chosen = libraryAssets.filter(a => libSelectedIds.size ? libSelectedIds.has(a.id) : a.id === libSelectedId);
  if (!chosen.length) return showToast('Select or add a Library asset first.');
  for (const asset of chosen) {
    const result = await libUpdate(asset.id, { storageChoice:LibraryStore.mode });
    if (!result?.success) break;
  }
}
async function libReloadLibrary() {
  const result = await libLoad();
  if (!result.success) libPersistenceNotice(result);
  else showToast(LibraryStore.local.dirty ? '⚠ Library reloaded; unsaved edits retained. Save locally to retry.' : '✓ Local Library restored');
}
function libCheckRepair() {
  openLibraryRepair({
    assets:() => libraryAssets, history:id => LibraryStore.local.history(id),
    update:libUpdate, thumbnail:svg => libGenerateThumb(svg,120,120), notify:showToast,
    usage:() => LibraryStore.local.usage(),
    source:asset => {
      if (asset.sourceProject && asset.sourceProject !== getProjectName()) throw new Error('Open the matching source project first: ' + asset.sourceProject);
      const layer = layers.find(l => l.id === asset.sourceLayerId);
      if (!layer) return null;
      return { ...asset, svgContent:serializeArtwork(snapshotLayerSvg(svgDoc,layer,{width:svgWidth,height:svgHeight})) };
    },
    cloud:(asset,file) => file ? getJSZip().then(JSZip => JSZip.loadAsync(file)) :
      LibraryStore._remote.find(a => (a.assetId || a.id) === asset.id),
  });
}

// ── Init ──
function libInit() {
  loadUserLibTabs();
  libInitRoom()
    .catch(e => console.warn('Library init failed', e))
    .finally(() => libUpdateStoreModeLabel());
  libRenderCatBar();
  libRender();
  initLibThumbSlider();
}

function initLibCatScrollArrows() {
  const bar = document.getElementById('lib-cat-bar');
  const left = document.getElementById('libCatScrollLeft');
  const right = document.getElementById('libCatScrollRight');
  if (!bar || !left || !right) return;
  if (bar.dataset.scrollBound) { bar.dispatchEvent(new Event('scroll')); return; }
  bar.dataset.scrollBound = '1';

  function update() {
    const atStart = bar.scrollLeft <= 2;
    const atEnd = bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 2;
    left.disabled = atStart;
    left.style.opacity = atStart ? '0.3' : '1';
    right.disabled = atEnd;
    right.style.opacity = atEnd ? '0.3' : '1';
  }

  let _repeatTimer = null;
  function scrollByAmount(amount) {
    bar.scrollBy({ left: amount, behavior: 'smooth' });
    setTimeout(update, 160);
  }

  function startRepeat(amount) {
    scrollByAmount(amount);
    _repeatTimer = setInterval(() => scrollByAmount(amount), 80);
  }
  function stopRepeat() { clearInterval(_repeatTimer); _repeatTimer = null; }

  left.addEventListener('pointerdown', e => { e.preventDefault(); startRepeat(-120); });
  right.addEventListener('pointerdown', e => { e.preventDefault(); startRepeat(120); });
  document.addEventListener('pointerup', stopRepeat);

  bar.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      bar.scrollLeft += e.deltaY;
      update();
    }
  }, { passive: false });
  bar.addEventListener('scroll', update);
  requestAnimationFrame(update);
}

function libRenderCatBar() {
  const catBar = document.getElementById('lib-cat-bar');
  catBar.innerHTML = '';
  allLibTabs().forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'lib-cat-btn' + (cat === libCurrentCat ? ' active' : '');
    btn.textContent = cat;
    btn.onclick = () => { libCurrentCat = cat; libRender(); libRenderCatBar(); };

    // Rename on double-click (user tabs only)
    const ut = userLibTabs.find(t => t.name === cat);
    if (ut) {
      btn.dataset.userTab = ut.id;
      btn.title = 'Double-click to rename';
      btn.ondblclick = e => {
        e.stopPropagation();
        startLibTabRename(btn, ut);
      };
      // Delete button on user tabs
      const del = document.createElement('span');
      del.textContent = '×';
      del.style.cssText = 'margin-left:4px;opacity:0.5;font-size:9px;cursor:pointer';
      del.title = 'Remove tab';
      del.onclick = e => {
        e.stopPropagation();
        userLibTabs = userLibTabs.filter(t => t.id !== ut.id);
        saveUserLibTabs();
        if (libCurrentCat === cat) libCurrentCat = 'All';
        libRenderCatBar(); libRender();
      };
      btn.appendChild(del);
    }

    catBar.appendChild(btn);
  });

  // + add tab button
  const addBtn = document.createElement('button');
  addBtn.className = 'lib-cat-btn';
  addBtn.textContent = '+';
  addBtn.title = 'Add custom tab';
  addBtn.style.cssText = 'color:#f59e0b;border-color:rgba(245,158,11,0.4);flex-shrink:0;font-weight:bold;padding:2px 8px';
  addBtn.onclick = () => {
    const tab = addUserTab('New Tab');
    libCurrentCat = tab.name;
    libRenderCatBar();
    // Auto-start rename
    const newBtn = document.querySelector(`.lib-cat-btn[data-user-tab="${tab.id}"]`);
    if (newBtn) startLibTabRename(newBtn, tab);
    libRender();
  };
  catBar.appendChild(addBtn);
  initLibCatScrollArrows();
}

function startLibTabRename(btn, tab) {
  const orig = tab.name;
  let cancelled = false;
  const inp = document.createElement('input');
  inp.value = orig;
  inp.style.cssText = 'background:#0A1824;border:1px solid #f59e0b;color:#f59e0b;font-family:\'Courier New\',monospace;font-size:8px;letter-spacing:1px;padding:1px 5px;width:70px;outline:none';
  btn.innerHTML = '';
  btn.appendChild(inp);
  inp.focus(); inp.select();
  const commit = () => {
    if (cancelled) { libRenderCatBar(); return; }
    const newName = inp.value.trim() || orig;
    const oldName = tab.name;
    tab.name = newName;
    if (libCurrentCat === oldName) libCurrentCat = newName;
    saveUserLibTabs();
    libRenderCatBar(); libRender();
  };
  inp.onblur = commit;
  inp.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
    if (e.key === 'Escape') { cancelled = true; tab.name = orig; inp.blur(); }
    e.stopPropagation();
  };
}

function libUpdateCatBar() { libRenderCatBar(); }

function libFilteredAssets() {
  return libraryAssets.filter(a => {
    if (libCurrentCat === 'Favorites') return !!a.favorite;
    if (libCurrentCat !== 'All') {
      // Check if it's a user tab
      const ut = userLibTabs.find(t => t.name === libCurrentCat);
      if (ut) {
        // user tabs: match by userTab field
        if (a.userTab !== libCurrentCat) return false;
      } else {
        // default tab: use normalizeCat for old stored categories
        if (normalizeCat(a.category) !== libCurrentCat) return false;
      }
    }
    if (libSearchQuery) {
      const q = libSearchQuery.toLowerCase();
      if (!String(a.name||'').toLowerCase().includes(q) &&
          !String(a.tags||'').toLowerCase().includes(q) &&
          !String(a.category||'').toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

// ── Render library grid ──
function libRender() {
  const grid = document.getElementById('library-grid');
  if (!grid) return;
  grid.innerHTML = '';
  const assets = libFilteredAssets();

  // Multi-select badge
  const selBadge = document.getElementById('lib-sel-badge');
  if (selBadge) {
    const activeCount = [...libSelectedIds].filter(id => assets.find(a => a.id === id)).length;
    selBadge.textContent = activeCount > 0 ? activeCount + ' sel' : '';
    selBadge.style.display = activeCount > 0 ? '' : 'none';
  }

  if (!assets.length) {
    const empty = document.createElement('div');
    empty.className = 'lib-empty';
    empty.innerHTML = libCurrentCat === 'All'
      ? 'No assets.<br>Use ⊕ or drag a layer here.'
      : `No ${libCurrentCat} assets yet.`;
    grid.appendChild(empty);
  } else {
    assets.forEach(a => {
      const isLibSel = libSelectedIds.has(a.id);
      const card = document.createElement('div');
      card.className = 'lib-asset-card' + (libSelectedId === a.id ? ' selected' : '') + (isLibSel ? ' lib-multi-sel' : '');
      card.dataset.id = a.id;
      card.draggable = true;
      card.title = [a.name, normalizeCat(a.category), a.animType, Number(a.duration)>0 ? Number(a.duration).toFixed(1)+'s' : '', a.tags].filter(Boolean).join(' · ');

      // Checkbox for multi-select
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = isLibSel;
      chk.className = 'lib-card-chk';
      chk.style.cssText = 'position:absolute;top:3px;left:3px;accent-color:#f59e0b;width:12px;height:12px;cursor:pointer;z-index:2';
      chk.onclick = e => {
        e.stopPropagation();
        if (chk.checked) libSelectedIds.add(a.id);
        else libSelectedIds.delete(a.id);
        libRender();
      };

      const thumb = document.createElement('div');
      thumb.className = 'lib-asset-thumb';
      thumb.style.cssText = 'cursor:pointer;position:relative';
      if (a.svgContent || a.thumbSvg) {
        const sharedLib = buildSharedThumbElement({
          svgContent: a.svgContent || '',
          thumbSvg: a.thumbSvg || '',
          time: a.thumbSnapshotTime || (a.duration || 0) / 2,
          size: 120,
          playOnHover: true
        });
        thumb.appendChild(sharedLib);
      } else {
        thumb.textContent = libCategoryEmoji(a.category);
        thumb.style.color = '#f59e0b';
        thumb.style.display = 'flex';
        thumb.style.alignItems = 'center';
        thumb.style.justifyContent = 'center';
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'lib-asset-name';
      nameEl.textContent = a.name || 'Untitled';

      const tagEl = document.createElement('div');
      tagEl.className = 'lib-asset-tag';
      const durStr = Number(a.duration) > 0 ? ` ${Number(a.duration).toFixed(1)}s` : '';
      tagEl.textContent = !a.svgContent ? (a.thumbSvg || a.thumbSnapshot ? 'Preview only — original SVG unavailable' : 'Original SVG unavailable') :
        (a._dirty ? '⚠ Unsaved · ' : '') + (a.animType === 'SMIL' ? '⟳' : '▣') + ' ' + normalizeCat(a.category||'') + durStr;

      // Action buttons
      const acts = document.createElement('div');
      acts.className = 'lib-asset-actions';

      const favBtn = document.createElement('button');
      favBtn.className = 'lib-act-btn';
      favBtn.textContent = a.favorite ? '★' : '☆';
      favBtn.style.color = a.favorite ? '#f59e0b' : '';
      favBtn.title = a.favorite ? 'Remove from Favorites' : 'Add to Favorites';
      favBtn.onclick = e => {
        e.stopPropagation();
        libUpdate(a.id, { favorite: !a.favorite });
      };

      const addBtn2 = document.createElement('button');
      addBtn2.className = 'lib-act-btn';
      addBtn2.textContent = '⊕';
      addBtn2.title = 'Add to canvas';
      addBtn2.onclick = e => { e.stopPropagation(); libDropToTree(a.id); };

      const delBtn2 = document.createElement('button');
      delBtn2.className = 'lib-act-btn';
      delBtn2.textContent = '✕';
      delBtn2.title = 'Remove';
      delBtn2.onclick = e => { e.stopPropagation(); libRemoveAsset(a.id); };

      acts.append(favBtn, addBtn2, delBtn2);
      card.style.position = 'relative';
      card.append(chk, thumb, nameEl, tagEl, acts);

      card.onclick = e => {
        if (e.target === chk) return;
        libSelectedId = a.id;
        libContextId  = a.id;
        libSelectedIds.clear();
        libRender();
        updateAISelectionDisplay();
      };

      card.ondblclick = () => { libDropToTree(a.id); };

      card.addEventListener('dragstart', ev => {
        ev.dataTransfer.setData('lib-asset-id', a.id);
        ev.dataTransfer.effectAllowed = 'copy';
      });

      grid.appendChild(card);
    });
  }

  // Multi-select action bar
  let actionBar = document.getElementById('lib-multi-action-bar');
  if (libSelectedIds.size > 0 && assets.some(a => libSelectedIds.has(a.id))) {
    if (!actionBar) {
      actionBar = document.createElement('div');
      actionBar.id = 'lib-multi-action-bar';
      actionBar.style.cssText = 'display:flex;gap:4px;padding:4px 6px;background:rgba(10,18,30,0.98);border-top:1px solid rgba(245,158,11,0.2);flex-shrink:0;align-items:center';
      actionBar.innerHTML = `<span id="lib-multi-count" style="font-size:7px;letter-spacing:2px;color:#f59e0b;flex:1"></span>`;
      const addAllBtn = document.createElement('button');
      addAllBtn.className = 'tree-hbtn';
      addAllBtn.textContent = '⊕ Add All';
      addAllBtn.onclick = () => { [...libSelectedIds].forEach(id => libDropToTree(id)); libSelectedIds.clear(); libRender(); };
      const delAllBtn = document.createElement('button');
      delAllBtn.className = 'tree-hbtn';
      delAllBtn.style.cssText = 'color:#f87171;border-color:rgba(248,113,113,0.4)';
      delAllBtn.textContent = '✕ Del All';
      delAllBtn.onclick = () => { [...libSelectedIds].forEach(id => libRemoveAsset(id)); libSelectedIds.clear(); libRender(); };
      const clrBtn = document.createElement('button');
      clrBtn.className = 'tree-hbtn';
      clrBtn.textContent = '× Clear';
      clrBtn.onclick = () => { libSelectedIds.clear(); libRender(); };
      actionBar.append(addAllBtn, delAllBtn, clrBtn);
      grid.parentNode.appendChild(actionBar);
    }
    document.getElementById('lib-multi-count').textContent = libSelectedIds.size + ' selected';
  } else if (actionBar) {
    actionBar.remove();
  }

  // Drop zone for layers dragged from tree
  grid.ondragover = ev => {
    if (ev.dataTransfer.types.includes('lib-asset-id') || ev.dataTransfer.types.includes('layer-id')) {
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy';
    }
  };
  grid.ondrop = ev => {
    ev.preventDefault();
    const layerId = ev.dataTransfer.getData('layer-id');
    if (layerId) libAddFromLayerId(layerId);
  };
}

window.libSearch = function(q) { libSearchQuery = q; libSelectedIds.clear(); libRender(); };

window.libAddFromSelected = function() {
  if (getSelectedTreeGroup()) libAddFromLayerId(getSelectedTreeGroup().id);
  else if (selectedLayerId) libAddFromLayerId(selectedLayerId);
  else showToast('Select a layer first');
};

async function libAddFromLayerId(id) {
  const group = layerGroups.find(g => g.id === id);
  if (group) return saveGroupToLibrary(group);
  const layer = layers.find(l => l.id === id);
  if (!layer) {
    showToast('✕ Layer no longer exists. Select a current project layer and retry.');
    return {success:false,error:'Source layer not found.'};
  }

  let svgContent = '';
  try {
    // Store a complete SVG document for new assets. Older library records
    // contain only the layer's <g> fragment; importSvgAsLayer still accepts
    // those, but a complete document keeps thumbnails and exported assets
    // portable as well.
    const assetSvg = snapshotLayerSvg(svgDoc, layer, { width: svgWidth, height: svgHeight });
    svgContent = serializeArtwork(assetSvg);
    validateLibrarySvg(svgContent);
  } catch (error) {
    showToast('✕ Layer transfer failed: ' + error.message);
    console.error('Layer → Library failed', error);
    return { success:false, error:error.message };
  }
  // Keep SVG valid and complete: cutting markup discards transitions and paints.
  // The library save path reports storage errors rather than storing broken SVG.

  const detected = layer.svgDuration || 0;
  const hasSmil  = svgContent.includes('<animate') || svgContent.includes('animateTransform');
  const cat      = libCatFromRole(layer.role);
  const thumbSvg = libGenerateThumb(svgContent, 120, 120);
  const projectName = getProjectName();

  // Check if already in library by sourceLayerId — offer update dialog
  const existing = libraryAssets.find(a => a.sourceLayerId === id);
  if (existing) {
    showConfirm(
      `"${layer.name}" already exists in the Library (v${existing.version||1}). What would you like to do?`,
      null,
      [
        { label: '↑ Update Asset', action: async () => {
          const newVersion = (existing.version || 1) + 1;
          await libUpdate(existing.id, {
            name: layer.name, svgContent, thumbSvg, animType: hasSmil?'SMIL':'static',
            duration: detected, dateModified: new Date().toISOString(), version: newVersion,
            sourceProject: projectName,
            thumbSnapshot:layer.thumbSnapshot || null, thumbSnapshotTime:getLayerSnapshotTime(layer),
            formatLayouts:layer.formatLayouts || {}, animationMetadata:{timing:layer.timing,animMode:layer.animMode,visible:layer.visible},
            ratioPresets:layer.ratioPresets || existing.ratioPresets || {},
          });
        }},
        { label: '＋ Save as New Version', action: async () => {
          const newAsset = {
            ...existing, id:undefined, assetId:undefined, _cloudId:undefined, _dirty:undefined,
            _cloudConflict:undefined, versionHistory:undefined, created_at:undefined,
            dateAdded:new Date().toISOString(),
            sourceLayerId: id,
            name: layer.name + ' v' + ((existing.version||1)+1),
            category: cat, tags: [layer.type, layer.role, 'user'].filter(Boolean).join(', '),
            animType: hasSmil?'SMIL':'static', duration: detected,
            author: 'You', sourceProject: projectName,
            dateModified: new Date().toISOString(), version: (existing.version||1)+1,
            svgContent, thumbSvg, favorite: false,
            parentAssetId:existing.id, thumbSnapshot:layer.thumbSnapshot || null,
            thumbSnapshotTime:getLayerSnapshotTime(layer), formatLayouts:layer.formatLayouts || {},
            animationMetadata:{timing:layer.timing,animMode:layer.animMode,visible:layer.visible},
          };
          await libCreate(newAsset);
          libCurrentCat = 'All'; libUpdateCatBar();
        }},
      ]
    );
    return {success:false,pending:true,assetId:existing.id};
  }

  const assetData = {
    sourceLayerId:    id,
    name:             layer.name,
    category:         cat,
    tags:             [layer.type, layer.role, 'user'].filter(Boolean).join(', '),
    animType:         hasSmil ? 'SMIL' : 'static',
    duration:         detected,
    author:           'You',
    sourceProject:    projectName,
    dateModified:     new Date().toISOString(),
    version:          1,
    svgContent,

    thumbSvg,
    favorite:         false,
    thumbSnapshot:    layer.thumbSnapshot || null,
    thumbSnapshotTime: getLayerSnapshotTime(layer),
    formatLayouts:    layer.formatLayouts || {},
    animationMetadata:{timing:layer.timing,animMode:layer.animMode,visible:layer.visible},
    ratioPresets:layer.ratioPresets || {},
  };

  const result = await libCreate(assetData);
  libCurrentCat = 'All';
  libUpdateCatBar();
  return result;
}

function libRemoveAsset(id) {
  if (libSelectedId === id) { libSelectedId = null; libContextId = null; }
  libDelete(id); // will trigger subscribe → libRender
}

function libDropToTree(assetId) {
  const asset = libraryAssets.find(a => a.id === assetId);
  if (!asset || !svgDoc) return;
  if (asset.groupMembers?.length > 1) { restoreLibraryGroup(asset); return; }
  const source = asset.svgContent;
  try { validateLibrarySvg(source); }
  catch (error) { showToast(`✕ "${asset.name || 'Library asset'}": ${error.message} Use Check & Repair.`); return; }

  const layer = importSvgAsLayer(source, asset.name, 'preserve');
  if (layer) {
    // Map library category → layer role
    const reverseMap = {
      'Backgrounds':'Background','Logos':'Logo','Titles':'Main Title',
      'Subtitles':'Subtitle','Icons':'Icon','Effects':'Effect',
      'Frames':'Overlay','Decorations':'Decorative Background',
      'Animated Objects':'Effect','Groups':'Custom',
      'Templates':'Custom','Projects':'Custom'
    };
    layer.role   = reverseMap[asset.category] || 'Custom';
    layer.anchor = guessLayerAnchor(layer.role);
    layer.responsiveMode = defaultResponsiveMode(layer.role);
    layer.libraryAssetId = assetId; // track source
    layer.formatLayouts = asset.formatLayouts || {};
    layer.ratioPresets = asset.ratioPresets || {};
    layer.thumbSnapshot = asset.thumbSnapshot || null;
    layer.thumbSnapshotTime = asset.thumbSnapshotTime;
    if (asset.animationMetadata) {
      layer.visible = asset.animationMetadata.visible !== false;
      layer.animMode = asset.animationMetadata.animMode || layer.animMode;
    }
    Timeline.syncNewLayer();
    selectLayer(layer.id);
    renderLayerTree();
    showToast(`✓ "${asset.name}" from Library → Canvas`);
  } else {
    showToast(`⚠ Could not add "${asset.name || 'Library asset'}" to the canvas`);
  }
}

function setupLibDropTarget() {
  const list = document.getElementById('layer-list');
  list.addEventListener('dragover', ev => {
    if (ev.dataTransfer.types.includes('lib-asset-id')) {
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy';
    }
  });
  list.addEventListener('drop', ev => {
    const id = ev.dataTransfer.getData('lib-asset-id');
    if (id) { ev.preventDefault(); libDropToTree(id); }
  });
}

function addLayerDragSupport() {
  document.addEventListener('dragstart', ev => {
    const wrap = ev.target.closest('.pt-item-wrap');
    if (wrap) {
      ev.dataTransfer.setData('layer-id', wrap.dataset.id);
      ev.dataTransfer.effectAllowed = 'copy';
    }
  });
}

// ══════════════════════════════════════════════════════════
// DIAGNOSTICS
// ══════════════════════════════════════════════════════════
window.runSmilStudioDiagnostics = function() {
  const { w: cw, h: ch, key: currentKey } = getCurrentCanvasSize();
  const storeLayouts = document.getElementById('bridgeStoreGeneratedLayouts')?.checked || false;
  const report = layers.map(l => {
    const b = getLayerBox(l);
    const vis = isLayerVisible(l, cw, ch);
    if (!vis && l.visible) console.warn('[Diag] Layer invisible after format:', l.name, b);
    return {
      name: l.name,
      family: getLayerFamily(l),
      format: currentKey,
      visible: vis,
      scaleX: (l.data.scaleX||1).toFixed(3),
      scaleY: (l.data.scaleY||1).toFixed(3),
      centerX: Math.round(b.x + b.w / 2),
      centerY: Math.round(b.y + b.h / 2),
      mode: l.responsiveMode || '—',
    };
  });
  console.table(report);
  const bridgeOK = !!(window.buildMediaFactoryBridgePayload);
  const productionFormats = Object.entries(FORMATS)
    .map(([key, [w, h]]) => `${key}=${w}×${h}`)
    .join(' | ');
  const diagLines = [
    `Canvas: ${cw}×${ch} | Format: ${currentKey}`,
    `Canvas center: ${cw / 2}, ${ch / 2}`,
    `Layer boxes visible: ${layerBoxesVisible ? 'yes' : 'no'}`,
    `Production formats: ${productionFormats}`,
    `Saved format layouts ignored: ${useSavedFormatLayouts ? 'no' : 'yes'}`,
    `Snap: ${getSnapEnabled()}`,
    `screen-space: preserves size (no stretch) ✓`,
    `Layers: ${layers.length} | Lib: ${libraryAssets.length}`,
    `Bridge: ${bridgeOK ? '✓' : '—'} | Store layouts: ${storeLayouts ? 'yes' : 'no'}`,
  ];
  console.log('[Diagnostics]\n' + diagLines.join('\n'));
  showToast(`${currentKey} ${cw}×${ch} | ${layers.length} layers`, 4000);
  showConfirm(diagLines.join('\n') + '\n\nSee console.table() for per-layer details.', null);
};

// ══════════════════════════════════════════════════════════
// MEDIA FACTORY BRIDGE
// ══════════════════════════════════════════════════════════

const BRIDGE_FORMATS = [
  { key: '1:1',  w: 1080, h: 1080 },
  { key: '9:16', w: 1080, h: 1920 },
  { key: '16:9', w: 1920, h: 1080 },
];

window.buildMediaFactoryBridgePayload = async function() {
  const projectName = getProjectName();
  const storeLayouts = document.getElementById('bridgeStoreGeneratedLayouts')?.checked || false;

  // 1. Deep-clone all layout state before any format switching
  const origW = svgWidth, origH = svgHeight;
  const origKey = getSemanticFormatKey(origW, origH);
  saveCurrentFormatLayouts(origKey);
  const origLayerData = layers.map(l => ({
    id: l.id,
    data: { ...l.data },
    formatLayouts: JSON.parse(JSON.stringify(l.formatLayouts || {}))
  }));

  const files = [];
  for (const fmt of BRIDGE_FORMATS) {
    // Apply format
    applyFormatDirect(fmt.key, fmt.w, fmt.h);
    await new Promise(r => requestAnimationFrame(r));
    // Serialize
    const clone = prepareSvgExport(deriveSvgExportTiming(svgDoc,svgDoc.cloneNode(true)),{width:fmt.w,height:fmt.h,kind:'canvas'});
    const serial = `<?xml version="1.0" encoding="UTF-8"?>\n` + serializeArtwork(clone);
    const slug = fmt.key.replace(':', 'x');
    files.push({
      path: `source/svg/project-${slug}.svg`,
      filename: `project-${slug}.svg`,
      formatKey: fmt.key,
      width: fmt.w,
      height: fmt.h,
      mime: 'image/svg+xml',
      text: serial
    });
  }

  // 2. Always restore original size and layer.data
  applyFormatDirect(origKey, origW, origH);
  origLayerData.forEach(od => {
    const l = layers.find(x => x.id === od.id);
    if (!l) return;
    Object.assign(l.data, od.data);
    // Restore formatLayouts only if checkbox is unchecked
    if (!storeLayouts) l.formatLayouts = od.formatLayouts;
    commitLayerData(l);
  });
  updateCanvasSize();

  return {
    type: 'media-forge:media-factory-import',
    source: 'mf-smil-studio',
    schema: 'smdeltart.media-factory.blob-bridge',
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    project: { name: projectName, sourceApp: 'mf-smil-studio' },
    formats: BRIDGE_FORMATS.map(f => f.key),
    files
  };
};

window.sendToMediaFactoryBridge = async function() {
  showToast('⏳ Building bridge payload…');
  try {
    const payload = await buildMediaFactoryBridgePayload();
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, location.origin);
      showToast('✓ Bridge sent to parent window');
    } else {
      await downloadMediaFactoryBridgeZip(payload);
    }
  } catch(e) {
    showToast('⚠ Bridge failed: ' + e.message.slice(0, 50));
    console.error(e);
  }
};

async function downloadMediaFactoryBridgeZip(payload) {
  let JSZip;
  try { JSZip = await getJSZip(); } catch(e) {
    showToast('⚠ JSZip unavailable — try Save Library ZIP first'); return;
  }
  const zip = new JSZip();
  zip.file('bridge/media-factory-bridge.json', JSON.stringify(payload, null, 2));
  payload.files.forEach(f => zip.file(f.path, f.text));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'media-factory-bridge.zip'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  showToast(`✓ media-factory-bridge.zip downloaded (${payload.files.length} SVG files)`);
}

/*
 * Media Forge parent receiver template:
 * window.addEventListener("message", ev => {
 *   const msg = ev.data;
 *   if (!msg || msg.type !== "media-forge:media-factory-import") return;
 *   // add files to Media Factory / output manager
 * });
 */

// ── Video exports retain timeline timing and source-layer audio. ──
const getVideoExportOptions = () => ({
  getSvgDoc: () => svgDoc,
  getLayers: () => layers,
  videoOverlays,
  getDuration: () => PROJECT_DURATION,
  getSize: () => ({ width: svgWidth, height: svgHeight }),
  getName: getExportBaseName,
  timeline: Timeline,
  setPlayActive,
  getJSZip,
  createProjectFile: format => format === 'project' ? window.saveProjectZIP(true) : window.saveProjectJSON(true)
});
function saveInFormat(format, layerId = null, settings = {}) {
  const group = layerGroups.find(g => g.id === layerId);
  if (group) return exportTransparent({ ...getVideoExportOptions(), groupMembers: getTreeGroupLayers(group), groupName: group.name, groupSnapshot: options => groupArtwork(svgDoc, getTreeGroupLayers(group), group.name, options), exportSettings: {name:group.name, ...settings} }, format, layerId);
  return exportTransparent({ ...getVideoExportOptions(), exportSettings: settings }, format, layerId);
}
window.exportPNG = () => saveInFormat('png');
window.exportWebM = () => saveInFormat('webm');
window.exportMP4 = () => saveInFormat('mp4');
window.exportGIF = () => saveInFormat('gif');
window.exportWebP = () => saveInFormat('webp');
window.saveFramesPackage = () => exportFramePackage({
  getSvgDoc: () => svgDoc,
  getLayers: () => layers,
  videoOverlays,
  getDuration: () => PROJECT_DURATION,
  getSize: () => ({ width: svgWidth, height: svgHeight }),
  getName: getExportBaseName,
  timeline: Timeline,
  setPlayActive,
  getJSZip
});

// ── Fullscreen toggle ──
window.toggleFullscreen = function() {
  const col = document.getElementById('center-col');
  const btn = document.getElementById('fs-btn');
  if (col.classList.contains('fullscreen')) {
    col.classList.remove('fullscreen');
    btn.textContent = '⛶';
    btn.title = 'Fullscreen';
  } else {
    col.classList.add('fullscreen');
    btn.textContent = '✕';
    btn.title = 'Exit fullscreen';
  }
  setTimeout(updateCanvasSize, 50);
};

// ESC exits fullscreen
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const col = document.getElementById('center-col');
    if (col.classList.contains('fullscreen')) window.toggleFullscreen();
  }
});

// ══════════════════════════════════════════════════════════
// SMART UI — DRAGGABLE SPLITTERS + RESPONSIVE LAYOUT
// ══════════════════════════════════════════════════════════
(function() {
  const main      = document.getElementById('main');
  const leftPanel = document.getElementById('left-col');
  const centerCol = document.getElementById('center-col');
  const rightPanel= document.getElementById('ctrl-panel');
  const splitterLC= document.getElementById('splitter-lc');
  const splitterCR= document.getElementById('splitter-cr');
  const splitterLCH= document.getElementById('splitter-lc-h');
  const splitterCRH= document.getElementById('splitter-cr-h');

  const layoutStorage = createLayoutStorage({ main, leftPanel, centerCol, rightPanel });

  const MIN_SIDE = 160;
  const MIN_CENTER = 200;
  const MAX_SIDE_RATIO = 0.38;

  let dragging = null; // { splitter, startX, startY, startA, startB }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // ── Desktop vertical drag ──
  function onPointerDownV(e, sp, panelA, panelB) {
    e.preventDefault();
    sp.classList.add('dragging');
    const maxSide = main.clientWidth * MAX_SIDE_RATIO;
    dragging = {
      sp, panelA, panelB,
      startX: e.clientX,
      startAW: panelA.offsetWidth,
      startBW: panelB.offsetWidth,
      maxSide,
      mode: 'v'
    };
    document.addEventListener('pointermove', onPointerMoveV);
    document.addEventListener('pointerup', onPointerUp);
    sp.setPointerCapture(e.pointerId);
  }

  function onPointerMoveV(e) {
    if (!dragging || dragging.mode !== 'v') return;
    const { panelA, panelB, startX, startAW, startBW, maxSide } = dragging;
    const dx = e.clientX - startX;
    let newA = clamp(startAW + dx, MIN_SIDE, maxSide);
    panelA.style.width = newA + 'px';
    // center fills remaining flex; right panel unchanged
    layoutStorage.save();
    updateCanvasSize();
  }

  // ── Mobile horizontal drag ──
  function onPointerDownH(e, sp, panelA, panelB, propA, propB) {
    e.preventDefault();
    sp.classList.add('dragging');
    dragging = {
      sp, panelA, panelB, propA, propB,
      startY: e.clientY,
      startAH: panelA.offsetHeight,
      startBH: panelB.offsetHeight,
      mode: 'h'
    };
    document.addEventListener('pointermove', onPointerMoveH);
    document.addEventListener('pointerup', onPointerUp);
    sp.setPointerCapture(e.pointerId);
  }

  function onPointerMoveH(e) {
    if (!dragging || dragging.mode !== 'h') return;
    const { panelA, propA, startY, startAH } = dragging;
    const dy = e.clientY - startY;
    const totalH = main.clientHeight;
    const minA = 100, minB = 100;
    let newA = clamp(startAH + dy, minA, totalH - minB * 2);
    panelA.style.height = newA + 'px';
    document.body.style.setProperty('--' + propA, newA + 'px');
    layoutStorage.save();
    updateCanvasSize();
    updateTransformOverlay();
  }

  function onPointerUp(e) {
    if (!dragging) return;
    layoutStorage.save();
    dragging.sp.classList.remove('dragging');
    document.removeEventListener('pointermove', onPointerMoveV);
    document.removeEventListener('pointermove', onPointerMoveH);
    document.removeEventListener('pointerup', onPointerUp);
    dragging = null;
  }

  // Attach desktop splitters
  // Library internal splitter (tree ↔ library)
  (function() {
    const sp = document.getElementById('splitter-lib');
    const treePanel = document.getElementById('layer-panel');
    const libPanel  = document.getElementById('library-panel');
    if (!sp || !treePanel || !libPanel) return;
    sp.addEventListener('pointerdown', e => {
      e.preventDefault();
      sp.classList.add('dragging');
      const startY = e.clientY;
      const startTree = treePanel.getBoundingClientRect().height;
      sp.setPointerCapture(e.pointerId);
      function onMove(ev) {
        const dy = ev.clientY - startY;
        const leftH = document.getElementById('left-col').clientHeight;
        const newTree = Math.max(80, Math.min(leftH - 80, startTree + dy));
        treePanel.style.flex = 'none';
        treePanel.style.height = newTree + 'px';
        libPanel.style.height = (leftH - newTree - 5) + 'px';
        layoutStorage.save();
      }
      function onUp() {
        sp.classList.remove('dragging');
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      }
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  })();

  splitterLC.addEventListener('pointerdown', e => onPointerDownV(e, splitterLC, leftPanel, centerCol));
  // Note: right splitter drags rightPanel from the right side
  splitterCR.addEventListener('pointerdown', e => {
    e.stopImmediatePropagation();
    e.preventDefault();
    splitterCR.classList.add('dragging');
    const maxSide = main.clientWidth * MAX_SIDE_RATIO;
    const dragState = {
      startX: e.clientX,
      startW: rightPanel.offsetWidth,
      maxSide
    };
    function moveRight(ev) {
      const dx = dragState.startX - ev.clientX; // drag left = wider
      let newW = clamp(dragState.startW + dx, MIN_SIDE, maxSide);
      rightPanel.style.width = newW + 'px';
      layoutStorage.save();
      updateCanvasSize();
    }
    function upRight() {
      splitterCR.classList.remove('dragging');
      document.removeEventListener('pointermove', moveRight);
      document.removeEventListener('pointerup', upRight);
    }
    document.addEventListener('pointermove', moveRight);
    document.addEventListener('pointerup', upRight);
    splitterCR.setPointerCapture(e.pointerId);
  });

  // Attach mobile splitters
  splitterLCH.addEventListener('pointerdown', e => onPointerDownH(e, splitterLCH, leftPanel, centerCol, 'panel-left-h', 'panel-center-h'));
  splitterCRH.addEventListener('pointerdown', e => onPointerDownH(e, splitterCRH, centerCol, rightPanel, 'panel-center-h', 'panel-right-h'));

  // ── Responsive: switch layout at ≈50vw ──
  let previousLayoutMode = null;
  const ro = new ResizeObserver(entries => {
    if (!entries || !entries.length) return;
    const w = entries[0].contentRect.width;
    if (w < 580) {
      document.body.classList.add('mobile-layout');
      // Init heights if not set
      if (!leftPanel.style.height) leftPanel.style.height = '180px';
      if (!centerCol.style.height) centerCol.style.height = '';
      if (!rightPanel.style.height) rightPanel.style.height = '220px';
    } else {
      document.body.classList.remove('mobile-layout');
      leftPanel.style.height = '';
      centerCol.style.height = '';
      rightPanel.style.height = '';
    }
    const layoutMode = w < 580 ? 'rows' : 'columns';
    if (previousLayoutMode !== layoutMode) {
      layoutStorage.restore();
      previousLayoutMode = layoutMode;
    }
    updateCanvasSize();
  });
  ro.observe(document.body);
})();

const legacyApiNames = ["undo","redo","toggleMenu","closeMenus","showNewProjectDialog","triggerSmartImport","triggerImportLayer","triggerAIVisualImport","triggerLoadProject","saveProject","saveProjectJSON","saveProjectZIP","saveProjectAs","saveAllSVG","exportWebM","exportMP4","exportGIF","exportWebP","saveFramesPackage","dupSelected","delSelected","centerSelected","frameAll","toggleFullscreen","toggleSafeAreaVis","toggleOverlayLines","playSVG","pauseSVG","restartSVG","addBlankSvgLayer","addTextLayer","toggleAutoSort","libSearch","libAddFromSelected","libExportJSON","filter","has","getElementById","click","libExportZIP","saveLocal","showToast","libLinkFolder","libClearLocal","libImportJSON","libImportZIP","setFormat","applyCustomSize","setProjectDuration","bringBackToView","setRepeatMode","frameSel","resetAllLayers","runSmilStudioDiagnostics","sendToMediaFactoryBridge","toggleSnapEnabled","toggleLayerBoxes","clearFormatLayouts","toggleAIPanel","setAIMode","runAIProjectPlan","runAIProjectGenerate","setAIAction","updateLogoOpts","parseInt","setItem","runAIPrompt","loadLogoFile","importGFile","importLayerFile","add","npTab","npCreate","pickNPImage","npImageFileSelected","aiVisualFileSelected","addAIVisualLayer","clearAIVisualReference","toggleAIVisualSource","setProjectName","preventDefault","siHandleDrop","siApply","siFileSelected","closeModal","setVideoVolume","saveExportSettings","updateAIReferenceDisplay","renderLayerTree","toggleAIPanel","setAIMode","setAIStyleStrength","clearAIReferenceLayer","exportSelectedLibraryJSON","exportSelectedLibraryZIP","saveLibraryLocal","loadLibraryJSON","loadLibraryZIP"];
const SmilStudio = {};
legacyApiNames.forEach(name => {
  if (typeof window[name] === 'function') SmilStudio[name] = (...args) => window[name](...args);
});
Object.assign(SmilStudio, {
  exportPNG: window.exportPNG,
  siAddToLibrary: () => window.siApply(true),
  siAssetSelected: window.siAssetSelected,
  siSaveZIP: window.siSaveZIP,
  toggleSnapEnabled,
  toggleHandleMode,
  toggleLayerBoxes: window.toggleLayerBoxes,
  clearFormatLayouts: window.clearFormatLayouts,
  setFormat: window.setFormat,
  saveLayer: (...args) => window.exportLayerSVG?.(...args),
  bridgeToMediaFactory: (...args) => window.sendToMediaFactoryBridge?.(...args),
  runDiagnostics: (...args) => window.runSmilStudioDiagnostics?.(...args),
  clearAIReferenceLayer: clearAIReferenceLayerLocal,
  exportSelectedLibraryJSON: () => libExportJSON(libSelectedIds.size > 0 ? libraryAssets.filter(a => libSelectedIds.has(a.id)) : null),
  exportSelectedLibraryZIP: () => libExportZIP(libSelectedIds.size > 0 ? libraryAssets.filter(a => libSelectedIds.has(a.id)) : null),
  saveLibraryLocal: libSave,
  libCheckRepair,
  libStorageChoice,
  libSaveChosen,
  libReloadLibrary,
  siRetryMode,
  loadLibraryJSON: () => document.getElementById('lib-json-input')?.click(),
  loadLibraryZIP: () => document.getElementById('lib-zip-input')?.click(),
});
window.SmilStudio = SmilStudio;
const captionTools=createCaptionTools({
  svg:()=>svgDoc,layers:()=>layers,selected:()=>layers.find(l=>l.id===selectedLayerId),
  duration:()=>PROJECT_DURATION,size:()=>({width:svgWidth,height:svgHeight}),time:()=>Timeline.currentTime,pause:()=>{Timeline.pause();setPlayActive();},
  notify:showToast,chat:callSmartAIChat,preset:key=>AI_STYLE_PRESETS[key]||'',colors:extractDominantSvgColors,
  extend:duration=>{
    if(duration<=PROJECT_DURATION)return;
    PROJECT_DURATION=Math.ceil(duration*100)/100;
    const input=document.getElementById('project-dur');if(input)input.value=PROJECT_DURATION;
    const scrubber=document.getElementById('tl-scrubber');if(scrubber)scrubber.max=PROJECT_DURATION;
    // Extending for subtitles never retimes the existing avatar, media or artwork.
  },
  create:(name,source)=>{
    const id='captions-'+crypto.randomUUID(),g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id=id;
    g.setAttribute('data-mf-caption-track','true');if(source)g.setAttribute('data-mf-caption-source',source.id);
    (svgDoc.getElementById('root-wrapper')||svgDoc).append(g);
    const layer={id,name:nextLayerName(name,layers),type:'svg',el:g,visible:true,locked:false,data:makeLayerData(),timing:makeLayerTiming(),animMode:'preserve',svgDuration:0,role:'Subtitle',anchor:'bottom-center',responsiveMode:'uniform-scale',responsive:true,settings:{aspectLocked:true}};
    layers.push(layer);return layer;
  },
  changed:(layer,select)=>{
    applyLayerTiming(layer);commitLayerData(layer);Timeline.syncNewLayer();cleanGeneratedPaint(svgDoc);
    expandedTextSections.add(layer.id);inspectorOpenSections.add('textprops');
    if(select)selectLayer(layer.id);renderLayerTree();renderInspector(selectedLayerId);updateTransformOverlay();recordHistoryState();
  }
});
captionTools.attach();
attachPlaybackToolbar(Timeline, () => svgDoc, () => recordHistoryState());
document.getElementById('global-export-control').appendChild(createExportControl({ id: 'global-export-format', getName: getProjectName, onSave: (format, settings) => saveInFormat(format, null, settings) }));
queueMicrotask(() => attachEssentialsExport({
  getSelection: () => getSelectedTreeGroup() ? [groupExportTarget(getSelectedTreeGroup())] : layers.filter(layer => selectedLayerIds.has(layer.id)),
  getSvg: () => svgDoc, getSize: () => ({ width: svgWidth, height: svgHeight }),
  getDuration: () => PROJECT_DURATION, getName: getProjectName
}));

resolutionControl = attachResolutionControl({
  toolbar: document.getElementById('topbar'), select: document.getElementById('resolution-size'),
  getSize: () => ({width:svgWidth,height:svgHeight}),
  getAspect: () => {
    const stored=svgDoc?.getAttribute('data-mf-resolution-aspect')?.split(' ').map(Number);
    return stored?.length===2&&stored.every(value=>value>0)?{width:stored[0],height:stored[1]}:{width:svgWidth,height:svgHeight};
  },
  onResize: applyResolutionSize
});
// Template loading and local project restoration must finish before a new
// import/edit can be overwritten by a late startup response.
const studioRoot = document.getElementById('smil-studio-root');
studioRoot.inert = true;
SmilStudio.ready = init().catch(error => {
  console.error('Studio initialization failed', error);
  showToast('✕ Studio could not finish restoring: ' + error.message + '. Reload or open a project backup.');
  return { success:false, error:error.message };
}).finally(() => { studioRoot.inert = false; });

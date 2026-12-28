import { renderSvgFrame } from './svg-frame-render.js';
import {prepareSvgExport} from './svg-export-cleanup.js';
import {deriveSvgExportTiming} from './svg-export-timing.js';
import { groupBounds } from './group-artwork.js';
import { layerExportBounds, safeExportName } from './layer-export-bounds.js';
import { snapshotLayerSvg } from './layer-save-snapshot.js';
import { prepareSvgFrameResources } from './svg-resolved-frame.js';
import { timingStart } from './timing-model.js';
import { serializeArtwork } from './media-stacking.js';
import { exportCapturedFormats, exportFormats } from './captured-formats.js';
import { beginExport, checkExport } from './export-activity.js';
import { projectFPS, studioConfig } from './state.js';
import { seekVideo } from './frame-package.js';
import { drawChromaKeyedFrame } from './chroma-key.js';
let busy = false;
export async function exportTransparent(options, format, layerId = null) {
  if (busy) return;
  const batch = Array.isArray(format);
  const formats = [...new Set(batch ? format : [format])].filter(f => exportFormats.includes(f));
  if (!formats.length) return;
  const { getSvgDoc, getLayers, videoOverlays, getDuration, getSize, getName, timeline, setPlayActive } = options;
  const svg = getSvgDoc();
  if (!svg) return;
  const layers = getLayers();
  const selected = options.groupMembers || (layerId ? layers.filter(l => l.id === layerId) : layers.filter(l => l.visible));
  if (!selected.length) return;
  const settings = options.exportSettings || {};
  const bounds = options.groupMembers ? groupBounds(selected, svg) : layerId ? layerExportBounds(selected[0], svg) : null;
  const size = bounds ? {width:Math.round(Number(settings.width)||Math.ceil(bounds.width)),height:Math.round(Number(settings.height)||Math.ceil(bounds.height))}:getSize();
  const duration = getDuration();
  const name = safeExportName(settings.name || getName());
  const status = document.getElementById('webm-status');
  const progress = document.getElementById('webm-progress-wrap');
  const bar = document.getElementById('webm-progress-bar');
  const update = (message, percent) => { status.textContent = message; bar.style.width = percent + '%'; };
  if(![size.width,size.height].every(n=>Number.isFinite(n)&&n>=1&&n<=studioConfig.maxExportDimension)){update('⚠ Requested resolution is outside supported canvas limits; no resolution was reduced.',0);return;}
  const oldTime = timeline.currentTime;
  const playing = timeline.playing;
  const videos = Object.values(videoOverlays).map(o => ({ el: o.el, time: o.el.currentTime, playing: !o.el.paused, rate: o.el.playbackRate, pitch: o.el.preservesPitch, loop: o.el.loop }));
  const finishExport = beginExport();
  if (!finishExport) return;
  let canvas = null, ctx = null, resources = null;
  const mediaCanvases=new Map();

  busy = true;

  progress.style.display = 'block';
  try {
    // Freeze at the saved playhead before fonts, dialogs or ZIP snapshots can wait.
    // Capture never normalizes/bakes the layer speed back to 1×.
    timeline.pause();
    videos.forEach(v => v.el.pause());
    canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;ctx=canvas.getContext('2d',{alpha:true});
    if(!ctx)throw new Error('Not enough canvas memory for the requested resolution; no quality settings were changed');
    let directory = null;
    if (formats.length === 1 && formats[0] === 'frames' && window.showDirectoryPicker) {
      try { const parent = await window.showDirectoryPicker({ mode: 'readwrite' }); directory = await parent.getDirectoryHandle(name, { create: true }); }
      catch (error) { if (error.name === 'AbortError') throw error; if (!confirm('Folder export unavailable. Create an in-memory frame ZIP instead?')) throw new DOMException('Export cancelled', 'AbortError'); }
    }
    await document.fonts.ready; checkExport();
    timeline.syncNewLayer?.();
    const rasterRequested=formats.some(f=>['png','jpg','mp4','webm','gif','webp','frames'].includes(f));
    if(rasterRequested){
      resources=await prepareSvgFrameResources(svg);checkExport();
      if(resources.warnings.length&&!confirm('Export appearance warnings:\n\n'+resources.warnings.join('\n')+'\n\nContinue anyway?'))throw new DOMException('Export cancelled','AbortError');
    }
    // Snapshot editable documents before seeking the shared capture timeline.
    const documents = [];
    if(resources?.warnings.length)documents.push(['export-warnings.txt',new Blob([resources.warnings.join('\n')],{type:'text/plain'})]);
    for (const kind of formats.filter(f => f === 'project' || f === 'json')) {
      const blob = await options.createProjectFile(kind);
      if (!blob) throw new Error('Could not create ' + kind + ' file');
      documents.push([(batch && kind === 'project' ? 'project/' : '') + name + (kind === 'project' ? '.zip' : '.json'), blob]);
    }
    const clone = options.groupSnapshot ? options.groupSnapshot({bounds, presentation:true}) : layerId ? snapshotLayerSvg(svg, selected[0], { bounds, ...size, presentation:true }) : prepareSvgExport(deriveSvgExportTiming(svg,svg.cloneNode(true)),{...size,kind:'canvas'});
    clone.setAttribute('width', size.width); clone.setAttribute('height', size.height);
    if(formats.includes('svg')&&clone.hasAttribute('data-mf-export-warning')&&!confirm(clone.getAttribute('data-mf-export-warning')+' Continue SVG export?'))throw new DOMException('Export cancelled','AbortError');
    const svgBlob = new Blob([serializeArtwork(clone)], { type: 'image/svg+xml' });
    timeline.pause();
    videos.forEach(v => v.el.pause());
    async function draw(time) {
      checkExport();timeline.seek(time);
      const mediaFrames=new Map();
      for(const layer of selected.filter(layer=>layer.type==='video')) {
        const overlay=videoOverlays[layer.id];if(!overlay)throw new Error('Missing source media: '+layer.name);
        if(time<timingStart(layer.timing)||time>Number(layer.timing?.endTime??duration))continue;
        await seekVideo(overlay.el,time,layer);checkExport();
        const frame=layer.mediaFrame||{x:0,y:0,...getSize()};
        let temporary=mediaCanvases.get(layer.id);
        if(!temporary){temporary=document.createElement('canvas');mediaCanvases.set(layer.id,temporary);}
        // Use the same keying function and sampling dimensions as the preview.
        // The SVG image inherits crop, transforms, opacity, filters and masks.
        const width=Math.max(1,Math.round(frame.width)),height=Math.max(1,Math.round(frame.height));
        temporary.width=width;temporary.height=height;
        const keyed=layer.chromaKey&&drawChromaKeyedFrame(overlay.el,temporary,layer.chromaKey,width,height,layer.chromaTolerance??50);
        if(layer.chromaKey&&!keyed)throw new Error('Chroma-key frame processing failed for '+layer.name+'; export stopped instead of omitting the key.');
        if(!keyed){const context=temporary.getContext('2d',{alpha:true});context.drawImage(overlay.el,0,0,width,height);}
        mediaFrames.set(layer.el,{frame,crop:layer.data?.crop ? {...layer.data.crop} : null,url:temporary.toDataURL('image/png')});
      }
      const image=await renderSvgFrame(svg,time,size.width,size.height,{layers,include:selected,forceVisible:!!layerId,viewBox:bounds,mediaFrames,resources});
      if(!image)throw new Error('SVG frame rasterization failed; external resources, fonts or unsupported effects may be unavailable. No frame was skipped.');
      try{checkExport();ctx.clearRect(0,0,size.width,size.height);ctx.drawImage(image,0,0);}finally{image.src='';}
    }
    await exportCapturedFormats({ formats, batch, canvas, draw, duration, playing, oldTime, name, selected, videoOverlays, svgBlob, documents, getJSZip: options.getJSZip, update, fps: projectFPS(svg), directory, fallback: () => exportTransparent(options, 'frames', layerId) });
  } catch (error) {
    console.error('Export failed:', error);
    update('⚠ ' + error.message, 0);
  } finally {
    try {
    if(canvas)canvas.width = canvas.height = 0;
    for(const temporary of mediaCanvases.values())temporary.width=temporary.height=0;
    mediaCanvases.clear();resources=null;
    timeline.seek(oldTime);
    videos.forEach(v => { try { v.el.currentTime = v.time; if (v.playing) v.el.play().catch(() => {}); } catch {} });
    if (playing) timeline.play();
    videos.forEach(v=>{v.el.playbackRate=v.rate;v.el.loop=v.loop;if(typeof v.pitch==='boolean')v.el.preservesPitch=v.pitch;});
    setPlayActive();
    } finally {
      progress.style.display = 'none';
      busy = false;
      finishExport();
    }
  }
}

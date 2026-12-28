import {resolveMediaDuration} from './media-duration.js';
import {sourceDurationFor} from './animation-speed.js';
function safe(name) { return String(name || 'media').replace(/[^a-z0-9_.-]+/gi,'-').slice(0,96); }
function rewriteSource(source, map) {
  let value = source;
  for (const [from,to] of map) {
    value = value.split(from).join(to);
    value = value.split(from.replaceAll('&','&amp;')).join(to);
  }
  return value;
}
export async function packageProjectMedia(zip, project, layers, overlays) {
  const sources = new Map();
  const register = (url,file,name) => { if (url && !url.startsWith('#') && !sources.has(url)) sources.set(url,{file,name}); };
  for (const layer of layers) {
    const overlay = overlays[layer.id];
    if (overlay) register(overlay.url,overlay.file,overlay.file?.name || layer.name+'.mp4');
    else if (layer.mediaUrl) register(layer.mediaUrl,layer.mediaFile,layer.mediaFile?.name || layer.name);
    layer.el.querySelectorAll('image').forEach(image=>{
      const href=image.getAttribute('href') || image.getAttributeNS('http://www.w3.org/1999/xlink','href');
      register(href,null,href?.split('/').pop()?.split('?')[0]);
    });
  }
  // Include images referenced by non-active imported SVG formats and defs too.
  function scan(value) {
    if (typeof value === 'string' && value.includes('<') && value.includes('image')) {
      const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">'+value+'</svg>', 'image/svg+xml');
      doc.querySelectorAll('image').forEach(image => {
        const href=image.getAttribute('href') || image.getAttributeNS('http://www.w3.org/1999/xlink','href');
        register(href,null,href?.split('/').pop()?.split('?')[0]);
      });
    } else if (Array.isArray(value)) value.forEach(scan);
    else if (value && typeof value === 'object') Object.values(value).forEach(scan);
  }
  scan(project.svgContext);
  scan(project.smartSvgPackage);
  const paths = new Map(), entries=[];
  for (const [url,item] of sources) {
    const blob = item.file || await fetch(url).then(response=>{if (!response.ok) throw new Error('Cannot package media: '+item.name); return response.blob();});
    const ext = ({'video/mp4':'.mp4','video/webm':'.webm','image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp','image/svg+xml':'.svg','image/gif':'.gif'})[blob.type] || '.bin';
    let name=safe(item.file?.name || (url.startsWith('data:') ? 'embedded-image' : item.name));
    if (!/\.[a-z0-9]{2,5}$/i.test(name)) name+=ext;
    const path='media/'+String(entries.length+1).padStart(3,'0')+'-'+name;
    zip.file(path,await blob.arrayBuffer(),{compression:'STORE'});
    paths.set(url,path); entries.push({path,name:item.file?.name || name,type:blob.type});
  }
  const data=JSON.parse(rewriteSource(JSON.stringify(project),paths));
  data.mediaFiles=entries;
  data.layers.forEach(saved=>{
    const layer=layers.find(l=>l.id===saved.id), overlay=overlays[saved.id];
    saved.mediaFrame=layer.mediaFrame; saved.mediaSize=layer.mediaSize;
    saved.chromaKey=layer.chromaKey; saved.chromaTolerance=layer.chromaTolerance;
    const url=overlay?.url || layer.mediaUrl;
    if (url) saved.media={path:paths.get(url),volume:overlay?.el.volume,muted:overlay?.el.muted};
  });
  return {data,files:entries.map(e=>e.path),rewrite:(source,folder='')=>rewriteSource(source,new Map([...paths].map(([from,to])=>[from,folder+to])))};
}
export async function unpackProjectMedia(zip,data) {
  const files=new Map(), paths=new Map();
  for (const item of data.mediaFiles || []) {
    const entry=zip.file(item.path);
    if (!entry) throw new Error('Missing media file in ZIP: '+item.path);
    const file=new File([await entry.async('arraybuffer')],item.name,{type:item.type});
    const url=URL.createObjectURL(file); paths.set(item.path,url); files.set(url,file);
  }
  // Rewrite only string values, not manifest property names.
  function walk(value) {
    if (typeof value==='string') return rewriteSource(value,paths);
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,walk(v)]));
    return value;
  }
  const hydrated=walk(data); hydrated._mediaFiles=files; return hydrated;
}
export function restoreImportedMedia(layer,saved,files, {overlays,createCanvas,applyVideo,startKey,release,showVolume,stopKey,onReady,onWarning}) {
  layer.mediaFrame=saved.mediaFrame; layer.mediaSize=saved.mediaSize;
  layer.chromaKey=saved.chromaKey; layer.chromaTolerance=saved.chromaTolerance ?? 50;
  const url=saved.media?.path;
  if (layer.type==='image') {
    layer.mediaElement=layer.el.querySelector('image');
    layer.mediaUrl=url || layer.mediaElement?.getAttribute('href');
    layer.mediaFile=files?.get(layer.mediaUrl);
    if (layer.mediaUrl) {
      const image=new Image(); image.onload=()=>{layer.mediaImage=image;}; image.src=layer.mediaUrl;
      layer.onRemove=()=>release(layer.mediaUrl,layer.id);
    }
  }
  if (layer.type!=='video' || !url) return;
  const video=document.createElement('video'); video.src=url; video.playsInline=true; video.preload='auto';
  video.volume=Number(saved.media.volume ?? 1); video.muted=!!saved.media.muted;
  video.addEventListener('loadedmetadata',async()=>{
    try{
      let duration=sourceDurationFor(layer,video);
      if(!duration){const result=await resolveMediaDuration(url,video.duration);duration=result.duration;layer.mediaSize={...layer.mediaSize,durationMethod:result.method};}
      layer.timing.sourceDuration=duration;
      layer.mediaSize={width:video.videoWidth,height:video.videoHeight,...layer.mediaSize,duration};
      onReady?.(layer);
    }catch(error){onWarning?.(error.message);}
  },{once:true});
  const canvas=createCanvas(); layer.mediaElement=layer.el.querySelector('rect'); layer.mediaUrl=url;
  const overlay={el:video,canvas,url,file:files?.get(url),chromaRaf:0}; overlays[layer.id]=overlay;
  layer.onVisibilityChange=visible=>{video.style.display=visible?'':'none';canvas.style.display=visible && layer.chromaKey?'block':'none';};
  layer.onRemove=()=>{stopKey(overlay);video.pause();video.remove();canvas.remove();release(url,layer.id);delete overlays[layer.id];};
  video.style.visibility=layer.chromaKey?'hidden':'visible';
  applyVideo(video,layer.data,layer.mediaFrame,canvas);
  if (layer.chromaKey) startKey(layer);
  showVolume(layer.id,video,overlay.file?.name || layer.name);
}

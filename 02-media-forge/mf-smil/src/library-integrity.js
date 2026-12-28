import {serializeArtwork} from './media-stacking.js';
// Validation never changes timing, geometry, or substitutes a preview.
export function validateLibrarySvg(content) {
  if (typeof content !== 'string' || !content.trim()) throw new Error('Original SVG is empty. Restore it from the project layer or a backup.');
  const doc = new DOMParser().parseFromString(content, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('SVG contains invalid XML. Repair the original XML before saving.');
  if (doc.documentElement?.localName !== 'svg') throw new Error('A complete SVG root is required. Transfer the original project layer again.');
  return doc.documentElement;
}
export function validateLibraryAsset(asset) {
  validateLibrarySvg(asset?.svgContent);
  return asset;
}
// A live canvas can use object URLs for imported images. Persist the bytes,
// rather than a tab-scoped URL which disappears on browser reload.
export async function prepareLibraryAsset(asset) {
  const svg = validateLibrarySvg(asset?.svgContent), cache = new Map();
  let changed = false;
  async function embed(url) {
    if (!cache.has(url)) cache.set(url,(async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error('An imported image is no longer available. Reimport the original image, then transfer the layer again.');
      const blob = await response.blob(), bytes = new Uint8Array(await blob.arrayBuffer()), chunks=[];
      for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
      return 'data:'+(blob.type || 'application/octet-stream')+';base64,'+btoa(chunks.join(''));
    })());
    return cache.get(url);
  }
  async function urls(value) {
    let next=value;
    for(const match of value.matchAll(/url\(\s*['"]?(blob:[^)'"\s]+)['"]?\s*\)/g))next=next.replace(match[0],'url("'+await embed(match[1])+'")');
    return next;
  }
  for(const node of [svg,...svg.querySelectorAll('*')]) {
    for(const attr of [...node.attributes]) {
      const value=attr.localName==='href'&&attr.value.startsWith('blob:') ? await embed(attr.value) : await urls(attr.value);
      if(value!==attr.value){changed=true;if(attr.namespaceURI)node.setAttributeNS(attr.namespaceURI,attr.name,value);else node.setAttribute(attr.name,value);}
    }
    if(node.localName==='style') {const value=await urls(node.textContent);if(value!==node.textContent){node.textContent=value;changed=true;}}
  }
  return changed ? {...asset,svgContent:serializeArtwork(svg)} : asset;
}
export function libraryRecords(snapshot) {
  const assets = Array.isArray(snapshot) ? snapshot : snapshot?.assets;
  if (!Array.isArray(assets)) throw new Error('Expected a Library array or an object containing assets.');
  return assets;
}
export function verifiedLibraryBackup(assets, extra = {}) {
  assets.forEach(validateLibraryAsset);
  const text = JSON.stringify({ ...extra, schema:'smdeltart.mf-smil-studio.library', version:2, savedAt:new Date().toISOString(), assets });
  libraryRecords(JSON.parse(text)).forEach((asset, i) => {
    validateLibraryAsset(asset);
    if (asset.svgContent !== assets[i].svgContent) throw new Error('Backup verification failed: SVG changed.');
  });
  return text;
}
export function inspectLibraryAsset(asset) {
  const issues = [];
  let svg;
  try { svg = validateLibrarySvg(asset.svgContent); }
  catch (error) { issues.push(error.message); }
  if (!svg) {
    issues.push(asset.thumbSvg || asset.thumbSnapshot ? 'Preview only — original SVG unavailable' : 'Metadata only — original SVG unavailable');
    return issues;
  }
  if (!svg.hasAttribute('viewBox')) issues.push('Missing viewBox');
  const ids = new Set(), duplicates = new Set();
  for (const node of [svg, ...svg.querySelectorAll('[id]')]) if (node.id) {
    if (ids.has(node.id)) duplicates.add(node.id);
    ids.add(node.id);
  }
  if (duplicates.size) issues.push('Duplicate IDs: ' + [...duplicates].join(', '));
  const missing = new Set();
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    const values = [...node.attributes].map(a => a.value);
    if (node.localName === 'style') values.push(node.textContent);
    for (const value of values) for (const m of value.matchAll(/url\(\s*['"]?#([^)'"\s]+)/g)) if (!ids.has(m[1])) missing.add(m[1]);
    for (const attr of [...node.attributes]) if (attr.localName === 'href' && attr.value.startsWith('#') && !ids.has(attr.value.slice(1))) missing.add(attr.value.slice(1));
    for (const key of ['begin','end']) for (const part of (node.getAttribute(key) || '').split(';')) {
      const match = part.trim().match(/^(.+)\.(?:begin|end|repeat\(\d+\))(?=[+-]|$)/);
      if (match && !ids.has(match[1])) missing.add(match[1]);
    }
  }
  if (missing.size) issues.push('Missing resources or animation clocks: ' + [...missing].join(', '));
  for (const node of svg.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set')) {
    const duration = node.getAttribute('dur'), repeat = node.getAttribute('repeatCount');
    if (duration && duration !== 'indefinite' && !/^(\d*\.?\d+(ms|s|min|h)?|\d+:\d+(:\d+(\.\d+)?)?)$/.test(duration.trim())) issues.push('Invalid animation duration: ' + duration);
    if (repeat && repeat !== 'indefinite' && !(Number(repeat) >= 0)) issues.push('Invalid repeatCount: ' + repeat);
    if (node.hasAttribute('keyTimes')) {
      const times = node.getAttribute('keyTimes').split(';').map(Number);
      if (times.some((n,i)=>!Number.isFinite(n)||n<0||n>1||i>0&&n<times[i-1])) issues.push('Invalid animation keyTimes: ' + (node.id || node.localName));
    }
  }
  if (!asset.thumbSvg && !asset.thumbSnapshot) issues.push('Missing thumbnail');
  if (asset.svgContent === asset.thumbSvg && !svg.querySelector('animate,animateTransform,animateMotion,animateColor,set') && ![...svg.querySelectorAll('style')].some(n=>/@keyframes|animation\s*:/.test(n.textContent)) && asset.animType && asset.animType !== 'static') issues.push('Possible thumbnail-only legacy record — animation metadata has no original animation. Verify against a project or backup.');
  if (!Number.isInteger(Number(asset.version)) || Number(asset.version) < 1) issues.push('Inconsistent version');
  if (asset._dirty) issues.push('Unsaved changes');
  if ([...svg.querySelectorAll('*')].some(n=>[...n.attributes].some(a=>a.value.startsWith('blob:')||/url\([^)]*blob:/.test(a.value)))) issues.push('Temporary media URL — recover from the open source project before closing its tab');
  if (asset._cloudConflict) issues.push('Cloud conflict — local original retained. Review WebSim recovery before replacing it.');
  if (asset._localConflict) issues.push('A newer local revision conflicts with unsaved edits. Choose a recovery source before saving.');
  return [...new Set(issues)];
}
// Notifications are not full local snapshots; absence never implies deletion.
export function mergeLibraryRecords(local, remote) {
  const map = new Map(local.map(a => [a.id, a]));
  for (const incoming of remote) {
    const id = incoming.assetId || incoming.id;
    if (!id) continue;
    const current = map.get(id);
    if (current && (current.storageChoice === 'local' || current._dirty)) continue;
    if (current && (Number(incoming.version || 1) < Number(current.version || 1) || Date.parse(incoming.dateModified || incoming.created_at || 0) < Date.parse(current.dateModified || 0))) continue;
    if (current && Number(incoming.version || 1) === Number(current.version || 1) && incoming.svgContent !== current.svgContent && !(Date.parse(incoming.dateModified || incoming.created_at || 0) > Date.parse(current.dateModified || 0))) {
      map.set(id,{...current,_cloudConflict:true});continue;
    }
    try { validateLibraryAsset(incoming); }
    catch (error) { console.warn('Ignored invalid cloud Library revision', id, error.message); continue; }
    map.set(id, { ...current, ...incoming, id, _cloudConflict:false, _cloudId:incoming.id, storageChoice:current?.storageChoice || 'websim' });
  }
  return [...map.values()];
}

import { svgContextFromSource } from './project-svg-context.js';
import { unpackProjectMedia } from './project-media.js';

// Both project packages and legacy JSON saves use the same restore path.
export async function readProjectFile(file, getJSZip) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = /\.zip$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
  let source;
  let svgSource = null;
  let mediaZip = null;
  let packageSettings = null;
  if (isZip) {
    const JSZip = await getJSZip();
    const zip = await JSZip.loadAsync(bytes);
    const entry = zip.file('project.json') || Object.values(zip.files).find(item => !item.dir && /(^|\/)project\.json$/i.test(item.name));
    if (!entry) throw new Error('This ZIP does not contain project.json. Open a saved Project ZIP.');
    source = await entry.async('string');
    // Older packages omitted shared defs in JSON, but kept them in project.svg.
    const directory = entry.name.slice(0, entry.name.lastIndexOf('/') + 1);
    mediaZip = directory ? zip.folder(directory) : zip;
    const settings = zip.file(directory + 'settings.json');
    if (settings) packageSettings = JSON.parse(await settings.async('string'));
    const fullSvg = zip.file(directory + 'project.svg');
    if (fullSvg) svgSource = await fullSvg.async('string');
  } else {
    source = new TextDecoder().decode(bytes);
  }
  let data;
  try { data = JSON.parse(source.replace(/^\uFEFF/, '')); }
  catch { throw new Error('The project JSON is invalid.'); }
  if (!data || typeof data !== 'object' || !data.version || !Array.isArray(data.layers)) {
    throw new Error('Unrecognized project format. Choose a Project ZIP or legacy project JSON.');
  }
  if (!data.svgContext && svgSource) data.svgContext = svgContextFromSource(svgSource);
  if (packageSettings) data.packageSettings = packageSettings;
  return mediaZip ? unpackProjectMedia(mediaZip, data) : data;
}

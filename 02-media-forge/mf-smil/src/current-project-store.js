import { packageProjectMedia, unpackProjectMedia } from './project-media.js';
import { isExporting } from './export-activity.js';
const KEY = 'smil-studio-current-project';
const toDataURL = blob => new Promise((resolve, reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob);
});
export async function restoreCurrentProject(load, notify) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved.project?.version || !Array.isArray(saved.project.layers)) return;
    const zip = { file: path => saved.media?.[path] ? { async: async () => (await fetch(saved.media[path])).arrayBuffer() } : null };
    load(await unpackProjectMedia(zip, saved.project));
  } catch (error) { console.warn('Current project restore failed', error); notify('⚠ Could not restore current local project'); }
}
export function startCurrentProjectStore({ build, loadLayers, overlays, notify }) {
  let last = '', busy = false, warned = false, pending = false;
  async function save() {
    if (busy) { pending = true; return; }
    if (isExporting()) return;
    busy = true;
    try {
      const project = build();
      const signature = JSON.stringify({ ...project, meta: { ...project.meta, savedAt: undefined } });
      if (signature === last) return;
      const media = {}, jobs = [];
      const zip = { file(path, buffer) { jobs.push(toDataURL(new Blob([buffer])).then(url => { media[path] = url; })); } };
      const liveLayers = loadLayers();
      const packaged = await packageProjectMedia(zip, project, liveLayers, overlays);
      await Promise.all(jobs);
      const value = JSON.stringify({ project: packaged.data, media });
      localStorage.setItem(KEY, value);
      last = signature; warned = false;
    } catch (error) {
      console.warn('Current project local save failed', error);
      if (!warned) { notify('⚠ Current project could not autosave locally (storage full or media unavailable). Export a Project ZIP to keep it.'); warned = true; }
    } finally { busy = false; if (pending) { pending = false; schedule(); } }
  }
  let timer;
  function schedule() { clearTimeout(timer); timer = setTimeout(save, 700); }
  window.addEventListener('project:changed', schedule);
  document.addEventListener('input', schedule);
  document.addEventListener('change', schedule);
  document.addEventListener('pointerup', schedule);
  document.addEventListener('keyup', schedule);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  setInterval(save, 5000);
}

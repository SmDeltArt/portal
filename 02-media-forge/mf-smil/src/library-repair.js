import { inspectLibraryAsset, validateLibraryAsset, libraryRecords } from './library-integrity.js';

// Diagnostics read only. Every recovery is a separate, explicit button.
export function openLibraryRepair({ assets, history, source, cloud, update, thumbnail, notify, usage }) {
  document.getElementById('lib-repair-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'lib-repair-overlay'; overlay.className = 'modal-overlay';
  const modal = document.createElement('div'); modal.className = 'modal';
  modal.style.cssText = 'min-width:360px;max-width:700px;width:90vw;max-height:85vh;overflow:auto';
  const title = document.createElement('div'); title.className = 'modal-title'; title.textContent = 'Library · Check & Repair';
  const status = document.createElement('div'); status.style.cssText = 'font-size:10px;white-space:pre-wrap;margin:8px 0';
  const list = document.createElement('div');
  const button = (label, fn) => {
    const el = document.createElement('button'); el.className = 'modal-btn'; el.textContent = label;
    el.onclick = async () => {
      el.disabled = true;
      try { await fn(); }
      catch (error) { notify('✕ Recovery failed: ' + error.message); }
      finally { el.disabled = false; }
    };
    return el;
  };
  async function recover(id, candidate) {
    if (!candidate) throw new Error('No matching valid original is available. Try another recovery source.');
    validateLibraryAsset(candidate);
    const result = await update(id, { ...candidate, id, _cloudConflict:false, _localConflict:null, dateModified:new Date().toISOString() });
    if (result?.success) render();
  }
  function render() {
    list.replaceChildren();
    const records = assets(), seenIds = new Set(), seenContent = new Map();
    let damaged = 0;
    for (const asset of records) {
      const issues = inspectLibraryAsset(asset);
      if (seenIds.has(asset.id)) issues.push('Duplicate asset ID');
      seenIds.add(asset.id);
      if (asset.svgContent && seenContent.has(asset.svgContent)) issues.push('Duplicate content: ' + seenContent.get(asset.svgContent));
      else if (asset.svgContent) seenContent.set(asset.svgContent, asset.name || asset.id);
      if (!issues.length) continue;
      damaged++;
      const row = document.createElement('div'); row.style.cssText = 'padding:8px 0;border-bottom:1px solid #8884;font-size:10px';
      const text = document.createElement('div'); text.style.whiteSpace = 'pre-wrap';
      text.textContent = (asset.name || asset.id) + '\n' + issues.join('\n');
      row.append(text);
      if (asset._localConflict) row.append(button('Use newer local revision',()=>recover(asset.id,asset._localConflict)));
      row.append(button('Recover from project layer', async () => recover(asset.id, await source(asset))));
      row.append(button('Recover previous valid version', async () => {
        const revisions = await history(asset.id);
        const revision = revisions.find(r => { try { validateLibraryAsset(r.asset); return true; } catch { return false; } });
        return recover(asset.id, revision?.asset);
      }));
      row.append(button('Recover from WebSim…', async () => {
        const candidate = cloud(asset);
        if (!candidate) throw new Error('No matching cloud asset is available.');
        validateLibraryAsset(candidate);
        // The second control is explicit approval before replacing local data.
        const approve = button('Approve cloud recovery', () => recover(asset.id, { ...candidate, storageChoice:asset.storageChoice || 'local' }));
        row.append(approve);
      }));
      if (asset.svgContent) row.append(button('Regenerate thumbnail', async () => {
        validateLibraryAsset(asset);
        const result = await update(asset.id, { thumbSvg:thumbnail(asset.svgContent) });
        if (result?.success) render();
      }));
      list.append(row);
    }
    status.textContent = `${records.length} assets · ${damaged} require attention. No originals were changed by this check.`;
    usage().then(info => {
      status.textContent += `\nLibrary ${(info.bytes / 1048576).toFixed(2)} MB` +
        (info.quota ? ` · Origin ${(info.usage / 1048576).toFixed(1)} / ${(info.quota / 1048576).toFixed(1)} MB` : ' · Browser quota unavailable') +
        (info.dirty ? ' · ⚠ Unsaved changes' : '');
    }).catch(error => { status.textContent += '\nStorage estimate unavailable: ' + error.message; });
  }
  const restore = document.createElement('input'); restore.type = 'file'; restore.accept = '.json,.zip'; restore.hidden = true;
  restore.onchange = async () => {
    try {
      const file = restore.files[0]; if (!file) return;
      let records;
      if (/\.zip$/i.test(file.name)) {
        const zip = await cloud(null, file);
        records = libraryRecords(JSON.parse(await zip.file('library.json').async('string')));
        for (const asset of records) {
          asset.svgContent = await zip.file(`assets/${asset.id}/asset.svg`)?.async('string');
          asset.thumbSvg = await zip.file(`assets/${asset.id}/thumb.svg`)?.async('string') || asset.thumbSvg;
        }
      } else records = libraryRecords(JSON.parse(await file.text()));
      records.forEach(validateLibraryAsset);
      for (const asset of assets()) {
        const candidate = records.find(r => r.id === asset.id || (r.sourceLayerId && r.sourceLayerId === asset.sourceLayerId && r.sourceProject === asset.sourceProject));
        let invalid = false;
        try { validateLibraryAsset(asset); } catch { invalid = true; }
        if (candidate && invalid) await recover(asset.id, { ...candidate, storageChoice:'local' });
      }
      notify('✓ Local backup verified; matching damaged originals restored.');
      render();
    } catch (error) { notify('✕ Backup recovery failed: ' + error.message); }
  };
  modal.append(title, status, list, restore,
    button('Restore damaged originals from backup…', () => restore.click()),
    button('Close', () => overlay.remove()));
  overlay.append(modal); document.body.append(overlay); render();
}

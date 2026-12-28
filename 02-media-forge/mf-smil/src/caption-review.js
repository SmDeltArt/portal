import { motionTypes } from './srt-captions.js';
export function validateCaptionResponse(result, input, mode) {
  if (!result || !Array.isArray(result.cues) || result.cues.length !== input.length) throw new Error('AI must return exactly one result per cue');
  const ids = new Set(input.map(c=>c.id)), returned = new Map();
  for (const cue of result.cues) {
    if (!cue || !ids.has(cue.id) || returned.has(cue.id)) throw new Error('Unknown or duplicate cue ID; no changes applied');
    if (typeof cue.text !== 'string' || !cue.text.trim() || /\n\s*\n/.test(cue.text) || cue.text.includes('-->')) throw new Error('Invalid caption text');
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end <= cue.start) throw new Error('Invalid cue timing');
    const original = input.find(c=>c.id===cue.id);
    if (mode !== 'timing' && (cue.start !== original.start || cue.end !== original.end)) throw new Error('AI changed protected timing');
    if (!['readability','translation'].includes(mode) && cue.text !== original.text) throw new Error('AI changed protected text');
    if (!Array.isArray(cue.colors) || cue.colors.length !== 2 || !cue.colors.every(c=>typeof c==='string' && /^#[0-9a-f]{6}$/i.test(c)) || !motionTypes.includes(cue.in) || !motionTypes.includes(cue.out) || !['none','drift','rotate'].includes(cue.effect) || ![400,500,600,700,800,900].includes(cue.fontWeight)) throw new Error('Unsupported caption style');
    returned.set(cue.id, cue);
  }
  return input.map(c=>returned.get(c.id));
}
export function previewCaptionChanges(before, after, mode) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog'); dialog.style.cssText = 'max-width:680px;width:90vw;max-height:80vh;background:#101722;color:#eee;border:1px solid #19e6ff55;border-radius:8px;padding:16px';
    const title = document.createElement('h3'); title.textContent = 'Preview caption ' + mode; dialog.append(title);
    const list = document.createElement('div'); list.style.cssText='overflow:auto;max-height:55vh';
    before.forEach((cue,i)=>{const next=after[i], row=document.createElement('div'), old=document.createElement('div'), updated=document.createElement('div'); row.style.cssText='padding:8px 0;border-bottom:1px solid #ffffff22'; old.textContent=cue.start.toFixed(3)+'–'+cue.end.toFixed(3)+'s · '+cue.text; old.style.cssText='white-space:pre-wrap;opacity:.6'; updated.textContent=next.start.toFixed(3)+'–'+next.end.toFixed(3)+'s · '+next.text+' ['+next.in+' / '+next.out+' · '+next.effect+']'; updated.style.cssText='white-space:pre-wrap';updated.style.color=next.colors[0];row.append(old,updated);list.append(row);});
    dialog.append(list);
    const apply=document.createElement('button'),cancel=document.createElement('button');apply.className=cancel.className='btn';apply.textContent='Apply';cancel.textContent='Cancel';dialog.append(cancel,apply);
    const finish=value=>{dialog.close();dialog.remove();resolve(value);};apply.onclick=()=>finish(true);cancel.onclick=()=>finish(false);dialog.oncancel=e=>{e.preventDefault();finish(false);};document.body.append(dialog);dialog.showModal();
  });
}

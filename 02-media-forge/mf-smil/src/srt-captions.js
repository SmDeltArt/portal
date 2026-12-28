export function captionStamp(value) {
  const m = String(value).trim().match(/^(?:(\d{1,}):)?(\d{2}):(\d{2})[,.](\d{1,3})$/);
  return m && Number(m[2]) < 60 && Number(m[3]) < 60 ? Number(m[1] || 0)*3600 + Number(m[2])*60 + Number(m[3]) + Number(m[4].padEnd(3,'0'))/1000 : NaN;
}
export function parseCaptions(source, format) {
  const text = String(source).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const vtt = format === 'vtt' || /^WEBVTT(?:[ \t\n]|$)/.test(text);
  const blocks = text.replace(/\n+$/,'').split(/\n[ \t]*\n/), cues = [], errors = [], metadata = [];
  for (const [index, block] of blocks.entries()) {
    if (vtt && /^(WEBVTT|NOTE(?:[ \n]|$)|STYLE(?:\n|$)|REGION(?:\n|$))/.test(block)) { metadata.push(block); continue; }
    const lines = block.split('\n'), at = lines.findIndex(line => line.includes('-->'));
    if (at < 0) { if (block.trim()) errors.push(index + 1); continue; }
    const match = lines[at].match(/^\s*(\S+)\s+-->\s+(\S+)(.*)$/);
    const start = captionStamp(match?.[1]), end = captionStamp(match?.[2]), cueText = lines.slice(at+1).join('\n');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !cueText) { errors.push(index+1); continue; }
    cues.push({ id: 'cue-' + (cues.length+1), sourceId: lines.slice(0, at).join('\n'), start, end, text: cueText, settings: match[3].trim() });
  }
  return { cues, errors, format: vtt ? 'vtt' : 'srt', metadata };
}
export function parseSrt(source) { return parseCaptions(source, 'srt'); }
export function parseVtt(source) { return parseCaptions(source, 'vtt'); }
export function formatCaptionTime(time, format = 'srt') {
  const ms = Math.max(0, Math.round(time * 1000)), s = Math.floor(ms / 1000);
  return String(Math.floor(s/3600)).padStart(2,'0') + ':' + String(Math.floor(s/60)%60).padStart(2,'0') + ':' + String(s%60).padStart(2,'0') + (format === 'vtt' ? '.' : ',') + String(ms%1000).padStart(3,'0');
}
export function serializeCaptions(cues, format = 'srt', metadata = []) {
  const prefix = format === 'vtt' ? [metadata.find(x=>x.startsWith('WEBVTT')) || 'WEBVTT', ...metadata.filter(x=>!x.startsWith('WEBVTT'))].join('\n\n') + '\n\n' : '';
  return prefix + cues.map((cue, i) => (format === 'srt' ? (cue.sourceId && /^\d+$/.test(cue.sourceId) ? cue.sourceId : i+1) + '\n' : (cue.sourceId ? cue.sourceId+'\n' : '')) + formatCaptionTime(cue.start,format) + ' --> ' + formatCaptionTime(cue.end,format) + (cue.settings ? ' '+cue.settings : '') + '\n' + cue.text).join('\n\n') + '\n';
}
export const motionTypes=['none','fade','left','right','up','down','zoom'];
export function captionLook(preset,index=0) {
  const minimal=/minimal|clean|corporate/.test(preset),cyber=/cyber|hud|blueprint|dark/.test(preset);
  const palette=minimal?['#ffffff','#cbd5e1']:cyber?['#19E6FF','#a78bfa']:['#f59e0b','#19E6FF'];
  return {colors:palette,in:minimal?'fade':['up','zoom','left'][index%3],out:minimal?'fade':'fade',effect:minimal?'none':'drift',fontWeight:minimal?600:800};
}
export function validateCaptionStyle(style,fallback) {
  const validColor=c=>/^#[0-9a-f]{6}$/i.test(c);
  return {colors:Array.isArray(style?.colors)&&style.colors.length>=2&&style.colors.slice(0,2).every(validColor)?style.colors.slice(0,2):fallback.colors,
    in:motionTypes.includes(style?.in)?style.in:fallback.in,out:motionTypes.includes(style?.out)?style.out:fallback.out,
    effect:['none','drift','rotate','flash','swap'].includes(style?.effect)?style.effect:fallback.effect,
    fontWeight:[400,500,600,700,800,900].includes(Number(style?.fontWeight))?Number(style.fontWeight):fallback.fontWeight};
}

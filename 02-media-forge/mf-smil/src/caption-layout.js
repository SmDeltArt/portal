// Visual wrapping never alters the source cue text stored on the caption track.
export function measuredCaptionLines(text, width, fontSize, weight = 800, family = 'Arial, sans-serif') {
  const context = document.createElement('canvas').getContext('2d');
  context.font = weight + ' ' + fontSize + 'px ' + family;
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (line && context.measureText(line + ' ' + word).width > width) { lines.push(line); line = ''; }
      if (context.measureText(word).width > width) {
        for (const char of word) { if (line && context.measureText(line + char).width > width) { lines.push(line); line = ''; } line += char; }
      } else line += (line ? ' ' : '') + word;
    }
    lines.push(line);
  }
  return lines;
}
export function layoutCaption(text, size, options) {
  const margin = Math.max(0, Math.min(40, options.margin)) / 100, maxLines = Math.max(1, options.maxLines);
  const plain = text.replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,'');
  let font = Math.max(12, Math.round(Math.min(size.height*.047, size.width*.075))), lines;
  do { lines = measuredCaptionLines(plain, size.width*(1-2*margin), font); if (lines.length <= maxLines || font <= 8) break; font -= .5; } while (font > 0);
  if (lines.length > maxLines) throw new Error('Caption does not fit the maximum lines; increase the limit or edit the cue (source text is preserved)');
  const blockHeight = Math.max(0,lines.length-1)*font*1.2;
  return { text: lines.join('\n'), font, x: size.width/2, y: options.avoidFace === 'top' ? size.height*margin+font : size.height*(1-margin)-blockHeight-font*.25 };
}

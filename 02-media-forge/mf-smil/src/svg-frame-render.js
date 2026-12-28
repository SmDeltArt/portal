import { stripMediaPreviews } from './media-stacking.js';
import { applyCrop } from './crop-controls.js';
import { syncCssClock, freezeCssFrame, localSvgUrls, seekSvgClock } from './svg-css-clock.js';
import {freezeResolvedStyles,applyFrameResources} from './svg-resolved-frame.js';
import {svgAnimatedValue,inapplicableTransformWarning} from './svg-animated-value.js';
import { timingStart } from './timing-model.js';

export async function renderSvgFrame(svgDoc, time, width, height, options = {}) {
  // Freeze the shared project clock while the browser resolves animated values;
  // slow rasterization must not advance a captured frame beyond its sample time.
  seekSvgClock(svgDoc,time);
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  syncCssClock(svgDoc, time);
  const clone = svgDoc.cloneNode(true);
  freezeResolvedStyles(svgDoc,clone);
  freezeCssFrame(svgDoc, clone, time);
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);
  if (options.viewBox) {
    const b = options.viewBox;
    clone.setAttribute('viewBox', [b.x, b.y, b.width, b.height].join(' '));
    clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }
  const sourceElements = [svgDoc, ...svgDoc.querySelectorAll('*')];
  const cloneElements = [clone, ...clone.querySelectorAll('*')];
  const elementIndexes = new Map(sourceElements.map((element, index) => [element, index]));
  const motionTargets=new Set([...svgDoc.querySelectorAll('animateMotion')].map(animation=>{const href=animation.getAttribute('href')||animation.getAttributeNS('http://www.w3.org/1999/xlink','href');return href?.startsWith('#')?svgDoc.getElementById(href.slice(1)):animation.parentElement;}));
  svgDoc.querySelectorAll('animate, animateTransform, animateMotion, animateColor, set').forEach(animation => {
    const href=animation.getAttribute('href')||animation.getAttributeNS('http://www.w3.org/1999/xlink','href');
    const target = href?.startsWith('#')?svgDoc.getElementById(href.slice(1)):animation.parentElement;
    const cloneTarget = cloneElements[elementIndexes.get(target)];
    if (!target || !cloneTarget) return;
    // These resource attributes are inapplicable on painted elements. The
    // browser ignores them too; preflight reports the authored no-op.
    if(inapplicableTransformWarning(animation,target))return;
    const attribute = animation.getAttribute('attributeName') || (animation.localName === 'animateMotion' ? 'transform' : '');
    if (!attribute) return;
    if(animation.localName==='animateMotion'||attribute==='transform'&&motionTargets.has(target)) {
      try {
        const matrix=target.parentElement.getCTM().inverse().multiply(target.getCTM());
        const value='matrix('+[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')+')';
        cloneTarget.setAttribute('transform',value);cloneTarget.style.setProperty('transform',value,'important');
        cloneTarget.style.setProperty('transform-origin','0 0','important');
      } catch {throw new Error('Unable to resolve animateMotion transform for frame capture');}
      return;
    }
    const transforms=target[attribute]?.animVal;
    if(transforms && typeof transforms.numberOfItems==='number' && typeof transforms.getItem==='function' && ['transform','gradientTransform','patternTransform'].includes(attribute)) {
      let matrix=new DOMMatrix();
      for(let i=0;i<transforms.numberOfItems;i++) matrix=matrix.multiply(transforms.getItem(i).matrix);
      cloneTarget.setAttribute(attribute,'matrix('+[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')+')');
      return;
    }
    // x/y/dx/dy are SVGLengthLists, not SVGTransformLists.
    if (transforms && typeof transforms.numberOfItems === 'number' && typeof transforms.getItem === 'function') {
      const values = Array.from({ length: transforms.numberOfItems }, (_, i) => {
        const item = transforms.getItem(i);
        return item.valueAsString ?? (typeof item.value === 'number' ? String(item.value) : '');
      });
      if (values.length && values.every(value => value !== '')) cloneTarget.setAttribute(attribute, values.join(' '));
      return;
    }
    const resolved=svgAnimatedValue(target,attribute);
    if(resolved!==null){cloneTarget.setAttribute(attribute,resolved);return;}
    const computed = localSvgUrls(getComputedStyle(target).getPropertyValue(attribute), svgDoc);
    if (computed) {
      try { cloneTarget.style.setProperty(attribute, computed); } catch (error) {}
    }
    if(!computed)throw new Error('Cannot freeze animated '+attribute+' on '+target.localName+'; export stopped instead of dropping the effect.');
  });
  if (options.layers) {
    clone.style.background = 'transparent';
    for (const layer of options.layers) {
      const node = cloneElements[elementIndexes.get(layer.el)];
      if (node && !options.include.includes(layer)) node.style.setProperty('display', 'none', 'important');
      else if (node && options.forceVisible) {
        const active=time>=timingStart(layer.timing)&&time<=Number(layer.timing?.endTime??Infinity);
        if(active)node.style.setProperty('display','inline','important');else node.style.setProperty('display','none','important');
      }
    }
  }
  clone.querySelectorAll('animate, animateTransform, animateMotion, animateColor, set').forEach(animation => animation.remove());
  clone.querySelectorAll('image').forEach(image => {
    const href = image.getAttribute('href') || image.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    if (!href || href.startsWith('#') || /^(data|blob):/i.test(href)) return;
    const absoluteHref = new URL(href, document.baseURI).href;
    image.setAttribute('href', absoluteHref);
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', absoluteHref);
  });
  // Replace live HTML video hosts with decoded PNGs in the SAME SVG layer.
  // This preserves the SVG compositor's masks, filters, blend modes and stacking.
  for(const [element,media] of options.mediaFrames||[]) {
    const node=cloneElements[elementIndexes.get(element)];if(!node)continue;
    const image=document.createElementNS('http://www.w3.org/2000/svg','image');
    for(const [key,value] of Object.entries(media.frame))image.setAttribute(key,value);
    image.setAttribute('href',media.url);image.setAttribute('preserveAspectRatio','none');
    const host=node.querySelector('[data-mf-media-preview]');
    if(host)image.setAttribute('style',host.getAttribute('style')||'');
    // HTML video clip-path is not inherited by its foreignObject. Carry the
    // model crop explicitly into SVG, in layer-local units (before transforms).
    // Reuse the editor clip builder rather than recropping/stretching pixels.
    let replacement=image;
    if(media.crop){
      replacement=document.createElementNS('http://www.w3.org/2000/svg','g');
      replacement.append(image);applyCrop(replacement,{crop:media.crop});
    }
    if(host)host.replaceWith(replacement);
    else {
      const parent=[...node.children].find(child=>child.hasAttribute('data-mf-crop-shell'))||node;
      parent.prepend(replacement);
    }
  }
  stripMediaPreviews(clone);
  applyFrameResources(clone,options.resources);
  const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

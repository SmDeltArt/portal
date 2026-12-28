// DOM animVal types differ: SVGAnimatedNumber.animVal is a number, while
// SVGAnimatedLength.animVal is an object. Filter pairs have separate accessors.
export function inapplicableTransformWarning(animation,target) {
  const attribute=animation.getAttribute('attributeName');
  const allowed=attribute==='gradientTransform'?['linearGradient','radialGradient']:attribute==='patternTransform'?['pattern']:null;
  if(!allowed || !target || allowed.includes(target.localName))return null;
  return 'Source animation '+attribute+' on <'+target.localName+'> has no visual effect in SVG; capture keeps the browser appearance. Apply it to '+allowed.map(name=>'<'+name+'>').join(' or ')+' to animate the resource.';
}
export function svgAnimatedValue(target,attribute) {
  const pairs={stdDeviation:['stdDeviationX','stdDeviationY'],baseFrequency:['baseFrequencyX','baseFrequencyY'],radius:['radiusX','radiusY'],order:['orderX','orderY'],kernelUnitLength:['kernelUnitLengthX','kernelUnitLengthY'],filterRes:['filterResX','filterResY']};
  if(pairs[attribute]){const values=pairs[attribute].map(key=>target[key]?.animVal);if(values.every(Number.isFinite))return values.join(' ');}
  if(attribute==='points'&&target.animatedPoints)return Array.from({length:target.animatedPoints.numberOfItems},(_,i)=>{const p=target.animatedPoints.getItem(i);return p.x+','+p.y;}).join(' ');
  const property=target[attribute==='xlink:href'?'href':attribute],value=property?.animVal;
  if(value===undefined||value===null)return null;
  if(attribute==='viewBox')return [value.x,value.y,value.width,value.height].join(' ');
  if(attribute==='preserveAspectRatio'){
    const align=['','none','xMinYMin','xMidYMin','xMaxYMin','xMinYMid','xMidYMid','xMaxYMid','xMinYMax','xMidYMax','xMaxYMax'][value.align];
    return align?align+(value.align===1?'':value.meetOrSlice===2?' slice':' meet'):null;
  }
  const unitAttrs=['gradientUnits','patternUnits','patternContentUnits','clipPathUnits','maskUnits','maskContentUnits','filterUnits','primitiveUnits'];
  let enumeration=unitAttrs.includes(attribute)?['','userSpaceOnUse','objectBoundingBox']:null;
  if(attribute==='spreadMethod')enumeration=['','pad','reflect','repeat'];
  if(attribute==='markerUnits')enumeration=['','userSpaceOnUse','strokeWidth'];
  if(attribute==='stitchTiles')enumeration=['','stitch','noStitch'];
  if(attribute==='edgeMode')enumeration=['','duplicate','wrap','none'];
  if(attribute==='operator')enumeration=target.localName==='feMorphology'?['','erode','dilate']:['','over','in','out','atop','xor','arithmetic','lighter'];
  if(attribute==='mode'&&target.localName==='feBlend')enumeration=['','normal','multiply','screen','darken','lighten'];
  if(attribute==='type'){
    if(target.localName==='feColorMatrix')enumeration=['','matrix','saturate','hueRotate','luminanceToAlpha'];
    else if(target.localName==='feTurbulence')enumeration=['','fractalNoise','turbulence'];
    else if(target.localName.startsWith('feFunc'))enumeration=['','identity','table','discrete','linear','gamma'];
  }
  if(enumeration){if(!enumeration[value])throw new Error('Unsupported animated '+attribute+' enum on '+target.localName);return enumeration[value];}
  if(property.constructor?.name==='SVGAnimatedEnumeration')throw new Error('Unsupported animated '+attribute+' enum on '+target.localName);
  if(typeof value==='number'||typeof value==='string'||typeof value==='boolean')return String(value);
  if(typeof value.valueAsString==='string')return value.valueAsString;
  if(typeof value.value==='number')return String(value.value);
  if(typeof value.numberOfItems==='number'&&typeof value.getItem==='function')return Array.from({length:value.numberOfItems},(_,i)=>{const item=value.getItem(i);return typeof item==='number'?item:item.valueAsString??item.value;}).join(' ');
  return null;
}

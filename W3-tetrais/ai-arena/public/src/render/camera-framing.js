const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const DEFAULT_CAMERA_VIEW=Object.freeze({theta:Math.atan2(.6,1),phi:Math.acos(.8/Math.sqrt(2)),zoom:1,focusY:0,autoZoom:true});
export function validateCameraView(view) {
  if(!view || Object.keys(view).sort().join(',')!=='autoZoom,focusY,phi,theta,zoom' ||
    !['theta','phi','zoom','focusY'].every(key=>Number.isFinite(view[key])) || Math.abs(view.theta)>Math.PI+1e-6 ||
    view.phi<.05 || view.phi>Math.PI-.05 || view.zoom<.15 || view.zoom>4 || Math.abs(view.focusY)>.45 || typeof view.autoZoom!=='boolean')throw Error('BAD_PAYLOAD');
  return {...view};
}
export const wrapAngle=value=>Math.atan2(Math.sin(value),Math.cos(value));

export function chooseBoardLayout({width,height,depth,hudHeight=110,players=2}) {
  if(players<2||width<=0||height<=hudHeight)return 'columns';
  const density=(columns,rows)=>{const w=(width-8*(columns-1))/columns,h=(height-8*(rows-1))/rows-hudHeight;if(w<=0||h<=0)return 0;return h/fitBoardCamera({depth,aspect:w/h}).radius;};
  return density(1,2)>density(2,1)*1.08?'rows':'columns';
}

// Solve the distance needed to contain all eight grid-box corners in both
// camera axes. A narrow viewport constrains horizontal FOV, not just height.
export function fitBoardCamera({width=10,height=22,depth=10,blockSize=1,aspect=1,fov=45,theta=DEFAULT_CAMERA_VIEW.theta,phi=DEFAULT_CAMERA_VIEW.phi,focusY=0,padding=.92}) {
  if(![width,height,depth,blockSize,aspect,fov,theta,phi,focusY,padding].every(Number.isFinite) || Math.min(width,height,depth,blockSize,aspect)<=0 || fov<=0 || fov>=170 || padding<=0 || padding>1)throw Error('Invalid camera bounds');
  const center={x:-blockSize/2,y:-blockSize/2,z:depth%2===0?-blockSize/2:0};
  const target={...center,y:center.y+clamp(focusY,-.45,.45)*height*blockSize};
  const direction={x:Math.sin(phi)*Math.sin(theta),y:Math.cos(phi),z:Math.sin(phi)*Math.cos(theta)};
  const right={x:Math.cos(theta),y:0,z:-Math.sin(theta)};
  const up={x:-Math.cos(phi)*Math.sin(theta),y:Math.sin(phi),z:-Math.cos(phi)*Math.cos(theta)};
  const tanY=Math.tan(fov*Math.PI/360)*padding,tanX=tanY*aspect,corners=[];
  let radius=1;
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]) {
    const corner={x:center.x+x*width*blockSize/2,y:center.y+y*height*blockSize/2,z:center.z+z*depth*blockSize/2};corners.push(corner);
    const delta={x:corner.x-target.x,y:corner.y-target.y,z:corner.z-target.z};
    const dot=axis=>delta.x*axis.x+delta.y*axis.y+delta.z*axis.z;
    radius=Math.max(radius,dot(direction)+Math.abs(dot(right))/tanX,dot(direction)+Math.abs(dot(up))/tanY,dot(direction)+1);
  }
  return {radius,target,corners};
}

// Original TETRAIS depth/radius and upward-look bias, expressed for the aspect-fit camera.
export function nativeCameraPlacement({depth=10,height=22,blockSize=1,highestY=-12,zoom=1,focusY=0,autoZoom=true}) {
 const depthFactor=(depth-1)/9,minRadius=24+12*depthFactor,maxRadius=34+16*depthFactor,baseRadius=20+20*depthFactor;
 const fill=clamp((highestY+height/2+1)/height,0,1),nativeRadius=autoZoom?minRadius+(maxRadius-minRadius)*fill:baseRadius;
 const pivotY=-height/2*blockSize+(7-4*depthFactor),lookY=pivotY+Math.max(0,nativeRadius*zoom-20)*.35;
 return {radiusScale:autoZoom?nativeRadius/minRadius:1,focusY:clamp((lookY+blockSize/2)/(height*blockSize)+focusY,-.45,.45)};
}

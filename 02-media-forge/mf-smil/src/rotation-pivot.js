const identity = {a:1,b:0,c:0,d:1,e:0,f:0};
const point = (m,x,y) => ({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
const spin = (x,y,degrees) => { const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a); return {x:x*c-y*s,y:x*s+y*c}; };
export function rotationSnapshot(layer, bounds, svg) {
  const data={...layer.data},sx=Number(data.scaleX)||1,sy=Number(data.scaleY)||1;
  let parent=identity;
  try { parent=svg.getCTM().inverse().multiply(layer.el.parentElement.getCTM()); } catch {}
  const local={x:(bounds.x+bounds.width/2)*sx,y:(bounds.y+bounds.height/2)*sy};
  const offset=spin(local.x,local.y,Number(data.rotation)||0);
  const center=point(parent,(Number(data.x)||0)+offset.x,(Number(data.y)||0)+offset.y);
  const corners=[[bounds.x,bounds.y],[bounds.x+bounds.width,bounds.y],[bounds.x,bounds.y+bounds.height],[bounds.x+bounds.width,bounds.y+bounds.height]].map(([x,y])=>{const p=spin(x*sx,y*sy,Number(data.rotation)||0);return point(parent,(Number(data.x)||0)+p.x,(Number(data.y)||0)+p.y);});
  const x=Math.min(...corners.map(p=>p.x)),y=Math.min(...corners.map(p=>p.y));
  return {data,local,parent,center,bounds:{x,y,width:Math.max(...corners.map(p=>p.x))-x,height:Math.max(...corners.map(p=>p.y))-y}};
}
export function rotationPivot(starts) {
  const boxes=starts.map(s=>s.bounds),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
  return {x:(x+Math.max(...boxes.map(b=>b.x+b.width)))/2,y:(y+Math.max(...boxes.map(b=>b.y+b.height)))/2};
}
export function rotateAroundPivot(start,pivot,delta) {
  const displacement=spin(start.center.x-pivot.x,start.center.y-pivot.y,delta);
  const next={x:pivot.x+displacement.x,y:pivot.y+displacement.y};
  const m=start.parent,det=m.a*m.d-m.b*m.c;
  if(Math.abs(det)<1e-12)return {...start.data};
  const x=next.x-m.e,y=next.y-m.f;
  const center={x:(m.d*x-m.c*y)/det,y:(-m.b*x+m.a*y)/det};
  const rotation=(Number(start.data.rotation)||0)+delta;
  const offset=spin(start.local.x,start.local.y,rotation);
  return {x:center.x-offset.x,y:center.y-offset.y,rotation};
}
export function shortestAngleDelta(previous,next) {return ((next-previous+540)%360+360)%360-180;}

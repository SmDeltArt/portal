// Mouse manipulation uses the rendered board plane, never pixel-repeat speed.
export function pointOnDragPlane(ray,y){
 if(!ray?.origin||!ray?.direction||!Number.isFinite(y)||Math.abs(ray.direction.y)<1e-5)return null;
 const distance=(y-ray.origin.y)/ray.direction.y;
 if(!Number.isFinite(distance)||distance<0||distance>100000)return null;
 const x=ray.origin.x+distance*ray.direction.x,z=ray.origin.z+distance*ray.direction.z;
 return Number.isFinite(x)&&Number.isFinite(z)?{x,z}:null;
}
// Invert the EXISTING keyboard camera mapping, so drag emits ordinary legal actions.
export function cameraMoveForWorld(dx,dz,theta=0){
 const turn=((theta%(2*Math.PI))+2*Math.PI)%(2*Math.PI),quadrant=Math.floor((turn+Math.PI/4)/(Math.PI/2))%4;
 return [{dx,dz},{dx:-dz,dz:dx},{dx:-dx,dz:-dz},{dx:dz,dz:-dx}][quadrant];
}

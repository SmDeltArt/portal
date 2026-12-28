import * as THREE from 'three';
import { gsap } from 'gsap';

const V = THREE.Vector3;
const neutral = () => new THREE.Quaternion();

// A GLB object's axes need not coincide with its painted face. Measure the UV
// corners in world space, including Blender's unapplied rotation and scale.
export function faceOf(mesh) {
  mesh.updateWorldMatrix(true, false);
  const { position, uv } = mesh.geometry.attributes;
  function corner(u, v) {
    let best = Infinity, at = 0;
    for (let i=0; i<uv.count; i++) {
      const d = (uv.getX(i)-u)**2 + (uv.getY(i)-v)**2;
      if (d < best) { best=d; at=i; }
    }
    return new V().fromBufferAttribute(position,at).applyMatrix4(mesh.matrixWorld);
  }
  const tl=corner(0,0), tr=corner(1,0), bl=corner(0,1), br=corner(1,1);
  const x=tr.clone().sub(tl), y=tl.clone().sub(bl);
  const w=x.length(), h=y.length();
  const z=x.clone().cross(y).normalize();
  y.crossVectors(z,x).normalize();
  const q=neutral().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x.normalize(),y,z));
  const center=tl.add(tr).add(bl).add(br).multiplyScalar(.25);
  return {center,w,h,q,z};
}

export function fittedPose(camera,face,margin=.79,shift=0) {
  const {center,w,h,q,z}=face;
  const tangent=Math.tan(camera.fov*Math.PI/360);
  const dist=Math.max(h,w/camera.aspect)/(2*tangent*margin);
  const position=center.clone().addScaledVector(z,dist)
    .add(new V(0,dist*tangent*shift,0).applyQuaternion(q));
  return {position,q};
}

export function travel(camera, pose, seconds, onComplete) {
  gsap.killTweensOf(camera.position);
  camera.userData.flight?.kill();
  const start=camera.position.clone(), rotation=camera.quaternion.clone();
  const t={progress:0};
  const move=()=>{
    camera.position.lerpVectors(start,pose.position,t.progress);
    camera.quaternion.slerpQuaternions(rotation,pose.q,t.progress);
    camera.updateMatrixWorld();
  };
  if (!seconds) { t.progress=1; move(); onComplete?.(); return; }
  camera.userData.flight=gsap.to(t,{progress:1,duration:seconds,ease:'power2.inOut',onUpdate:move,onComplete});
}

// Web content is flat. Use one plane for both the bezel and the CSS3D page.
// A curved, UV-mapped screen is used for video only.
export class PanelSurface {
  constructor(scene,mesh,aspect,texture=null) {
    this.mesh=mesh;
    this.scene=scene;
    this.aspect=aspect;
    this.curved=!!texture;
    this.material=mesh.material;
    mesh.visible=true;
    mesh.material=this.material.clone();
    mesh.material.visible=false;
    const geometry=new THREE.PlaneGeometry(1,1,texture?48:1,1);
    if (texture) {
      const pos=geometry.attributes.position;
      for(let i=0;i<pos.count;i++)pos.setZ(i,.16*pos.getX(i)**2);
      geometry.computeVertexNormals();
    }
    this.screen=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      color:texture?0xffffff:0x173649,map:texture,toneMapped:false,side:THREE.DoubleSide
    }));
    this.screen.renderOrder=10;
    scene.add(this.screen);
    this.sync();
  }
  sync(css) {
    this.mesh.updateWorldMatrix(true,false);
    if (!this.matrix?.equals(this.mesh.matrixWorld) || (css && this.css!==css)) {
      this.css=css;
      this.matrix=this.mesh.matrixWorld.clone();
      const f=faceOf(this.mesh);
      const h=Math.min(f.h,f.w/this.aspect),w=h*this.aspect;
      this.face={...f,w,h};
      this.screen.scale.set(w,h,w);
      this.screen.position.copy(f.center);
      this.screen.quaternion.copy(f.q);
      if (css) {
        css.position.copy(f.center).addScaledVector(f.z,.003);
        css.quaternion.copy(f.q);
        css.scale.setScalar(w*.986/parseFloat(css.element.style.width));
      }
    }
    this.screen.visible=this.mesh.visible;
  }
  dispose(){
    this.mesh.material.dispose();
    this.mesh.material=this.material;
    this.mesh.visible=false;
    this.screen.removeFromParent();
    this.screen.geometry.dispose();
    this.screen.material.dispose();
  }
}

export function brighten(model) {
  model.traverse(m=>{
    if(!m.isMesh)return;
    if(/^Wheel_\d-\d$/.test(m.name)){
      const old=m.material;
      m.material=new THREE.MeshBasicMaterial({map:old.map,side:THREE.DoubleSide,toneMapped:false});
    } else if(/^Header_btn|^Wheel_.*_btn_(video|info)/.test(m.name)) {
      m.material=new THREE.MeshBasicMaterial({color:0xe6fcff,side:THREE.DoubleSide,toneMapped:false});
      // Make the holes in a question mark and the gaps in a speaker tappable.
      m.geometry.computeBoundingBox();
      const bounds=m.geometry.boundingBox;
      const size=bounds.getSize(new V());
      const proxy=new THREE.Mesh(new THREE.BoxGeometry(...size.toArray().map(n=>Math.max(.001,n*1.22))),
        new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide}));
      proxy.position.copy(bounds.getCenter(new V()));
      proxy.userData.iconTarget=true;
      m.add(proxy);
    } else if(m.name==='title'){
      for(const child of m.children) child.material.toneMapped=false;
    }
  });
}

// The controls are real meshes from V003. The enlarged, transparent hit
// rectangles remain visible to the raycaster only when the bar is active.
export class Transport {
  constructor(scene,model,camera,registry) {
    this.camera=camera;
    this.group=model.getObjectByName(registry.group);
    this.parts={};
    this.targets=[];
    this.ray=new THREE.Raycaster();
    this.group.removeFromParent();
    scene.add(camera);
    camera.add(this.group);
    this.group.visible=false;
    for (const [action,name] of Object.entries(registry.controls)){
      const node=this.group.getObjectByName(name);
      this.parts[action]=node;
      node.material=new THREE.MeshBasicMaterial({color:action==='close'?0xff9a8f:0xd9fcff,side:THREE.DoubleSide,toneMapped:false,depthTest:false,depthWrite:false,transparent:true});
      node.renderOrder=102;
      const proxy=this.group.getObjectByName(name+'_hit');
      if(!proxy)continue;
      proxy.userData.command=action;
      proxy.material=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,transparent:true,opacity:0,side:THREE.DoubleSide});
      const tile=new THREE.Mesh(new THREE.PlaneGeometry(.91,.88),new THREE.MeshBasicMaterial({
        color:action==='play'?0x117d85:0x142d42,transparent:true,opacity:.98,depthTest:false,depthWrite:false,toneMapped:false
      }));
      tile.position.z=-.01;
      tile.renderOrder=101;
      proxy.add(tile);
      this.targets.push(proxy);
    }
    this.resize();
  }
  resize(){
    const units=2*Math.tan(this.camera.fov*Math.PI/360)*.38/innerHeight;
    const size=Math.min(48,(innerWidth-16)/5);
    this.group.scale.setScalar(units*size);
    this.group.position.set(0,(-innerHeight/2+42)*units,-.38);
  }
  update(active,paused) {
    this.group.visible=active;
    this.parts.play.visible=paused;
    this.parts.pause.visible=!paused;
  }
  hit(pointer){
    if (!this.group.visible)return null;
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(pointer,this.camera);
    return this.ray.intersectObjects(this.targets,false)[0]?.object.userData.command;
  }
}

// A fixed screen-space texture keeps the grid still while the camera travels.
// Rebuild on viewport changes only, with an opaque fallback for WebGL.
export function setBackdrop(scene) {
  const scale=Math.min(devicePixelRatio||1,2,2048/Math.max(innerWidth,innerHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(innerWidth*scale);
  canvas.height=Math.round(innerHeight*scale);
  const c=canvas.getContext('2d');
  if(!c)return;
  const w=canvas.width,h=canvas.height;
  c.fillStyle='#06101e';
  c.fillRect(0,0,w,h);
  function light(x,y,r,color){
    const glow=c.createRadialGradient(x*w,y*h,0,x*w,y*h,r*Math.max(w,h));
    glow.addColorStop(0,color);
    glow.addColorStop(1,'rgba(6,16,30,0)');
    c.fillStyle=glow;
    c.fillRect(0,0,w,h);
  }
  light(.35,.38,.53,'#0c4961');
  light(.69,.64,.44,'#1c325b');
  const step=Math.round(Math.max(36,Math.min(innerHeight/13,70))*scale);
  const x0=Math.floor(w/2)%step,y0=Math.floor(h/2)%step;
  c.fillStyle='rgba(139,214,238,.063)';
  for(let x=x0;x<w;x+=step)c.fillRect(x,0,1,h);
  for(let y=y0;y<h;y+=step)c.fillRect(0,y,w,1);
  c.fillStyle='rgba(142,213,236,.17)';
  for(let x=x0;x<w;x+=step*2)for(let y=y0;y<h;y+=step*2)c.fillRect(x-1,y-1,3,3);
  const shade=c.createRadialGradient(w/2,h/2,.12*Math.min(w,h),w/2,h/2,Math.hypot(w,h)/2);
  shade.addColorStop(0,'rgba(5,14,26,0)');
  shade.addColorStop(1,'rgba(5,14,26,.76)');
  c.fillStyle=shade;
  c.fillRect(0,0,w,h);
  scene.background?.dispose?.();
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=THREE.LinearFilter;
  scene.background=texture;
}

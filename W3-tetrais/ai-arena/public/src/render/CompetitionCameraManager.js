import { validateCameraView,wrapAngle,nativeCameraPlacement } from './camera-framing.js';
import { validateCameraCommand } from './camera-commands.js';
import { bindCameraPointerControls } from '../input/camera-pointer-controls.js';

let nextGroup=0;
export class CompetitionCameraManager {
  constructor(renderers,{bindInputs=renderers.map(()=>true),profile='play',sync=true,now=()=>performance.now()}={}) {
    this.renderers=renderers;this.now=now;this.id=++nextGroup;this.activeSide=0;this.manualUntil=0;this.seenEvents=new Set();this.disposers=[];
    this.settings={profile,sync,autoRotate:false,eventFocus:profile==='arena'};
    renderers.forEach((renderer,index)=>{
      this.disposers.push(renderer.onCameraChange((view,reason)=>this.manual(index,view,reason)));
      this.disposers.push(renderer.onBeforeRender(time=>this.tick(time)));
      if(bindInputs[index])this.disposers.push(bindCameraPointerControls(renderer.canvas,renderer));
    });
    if(sync && renderers.length>1)this.copy(0,renderers[0].getCameraView());
  }
  publish() {
    if(typeof window!=='undefined' && typeof CustomEvent!=='undefined')window.dispatchEvent(new CustomEvent('tetrais-camera-change',{detail:{id:this.id,state:this.snapshot()}}));
  }
  copy(source,view) {this.renderers.forEach((renderer,index)=>{if(index!==source)renderer.applyCameraView(view);});}
  manual(index,view) {
    this.heldCamera=null;
    this.endClearShot({except:index});
    this.activeSide=index;this.manualUntil=this.now()+5000;this.focusReturn=null;
    if(this.settings.sync)this.copy(index,view);
    this.publish();
  }
  command(input) {
    const command=validateCameraCommand(input);
    if(command.op==='options') {
      this.heldCamera=null;
      this.endClearShot();
      const next=command.settings;
      if(next.profile){this.settings.profile=next.profile;if(next.profile==='play'){this.settings.autoRotate=false;this.settings.eventFocus=false;this.restoreFocus();}else if(next.eventFocus===undefined)this.settings.eventFocus=true;}
      for(const key of ['sync','autoRotate','eventFocus'])if(next[key]!==undefined)this.settings[key]=next[key];
      if(this.settings.profile==='play')this.settings.eventFocus=false;
      if(!this.settings.eventFocus)this.restoreFocus();
      if(next.autoZoom!==undefined)for(const index of this.targets(this.activeSide)) {
        const renderer=this.renderers[index],view=renderer.getCameraView();renderer.applyCameraView({...view,autoZoom:next.autoZoom,zoom:next.autoZoom?1:view.zoom});
      }
      if(this.settings.sync)this.copy(this.activeSide,this.renderers[this.activeSide].getCameraView());
      this.manualUntil=this.now()+500;this.publish();return this.snapshot();
    }
    if(command.side>=this.renderers.length)throw Error('BAD_PAYLOAD');
    if(command.op==='hold'){
      if(command.action===null){
        if(this.heldCamera?.side===command.side)this.heldCamera=null;
      }else{
        this.endClearShot();this.restoreFocus();this.activeSide=command.side;
        this.heldCamera=command;
        this.moveHeldCamera(18);
        for(const target of this.targets(command.side))this.renderers[target].queueCameraRender?.();
      }
      this.publish();return this.snapshot();
    }
    this.activeSide=command.side;
    if(command.op==='select'){this.publish();return this.snapshot();}
    const renderer=this.renderers[command.side];
    const actions={left:()=>renderer.orbitCamera(-24,0),right:()=>renderer.orbitCamera(24,0),up:()=>renderer.orbitCamera(0,-24),down:()=>renderer.orbitCamera(0,24),
      'zoom-in':()=>renderer.zoomCamera(-100),'zoom-out':()=>renderer.zoomCamera(100),'focus-up':()=>renderer.applyManualLookPan(1),'focus-down':()=>renderer.applyManualLookPan(-1),reset:()=>renderer.recoverCameraFraming(),
      stack:()=>this.focusStack(command.side),balanced:()=>renderer.applyCameraView({...renderer.getCameraView(),zoom:1,focusY:0,autoZoom:true})};
    actions[command.action]();
    // Silent view restoration/focus also enters the same manual priority path.
    if(['stack','balanced'].includes(command.action))this.manual(command.side,renderer.getCameraView());
    return this.snapshot();
  }
  targets(side) {return this.settings.sync?this.renderers.map((_,index)=>index):[side];}
  moveHeldCamera(dt) {
    const {side,action}=this.heldCamera;
    const view=this.renderers[side].getCameraView();
    if(action==='left'||action==='right')view.theta=wrapAngle(view.theta+(action==='left'?1:-1)*dt*.0014);
    else view.zoom=Math.min(4,Math.max(.15,view.zoom*Math.exp((action==='zoom-in'?-1:1)*dt*.00115)));
    this.manualUntil=this.now()+5000;
    for(const target of this.targets(side))this.renderers[target].applyCameraView(view,{render:false});
  }
  focusStack(side,{automatic=false}={}) {
    const indexes=this.targets(side);
    const focusFor=renderer=>{if(!Number.isFinite(renderer.highestY)||renderer.highestY<=-renderer.height/2)return null;const wanted=Math.max(-.3,Math.min(.25,((renderer.highestY-renderer.height/2)/2+.5)/renderer.height)),base=nativeCameraPlacement({depth:renderer.depth,height:renderer.height,blockSize:renderer.blockSize,highestY:renderer.highestY,zoom:1,autoZoom:false}).focusY;return Math.max(-.45,Math.min(.45,wanted-base));};
    const filled=this.renderers.map(focusFor).filter(value=>value!==null),common=filled.length?Math.max(...filled):0;
    if(automatic)this.focusReturn=indexes.map(index=>({index,view:this.renderers[index].getCameraView()}));
    for(const index of indexes) {
      const renderer=this.renderers[index],focusY=this.settings.sync?common:focusFor(renderer)||0;
      renderer.applyCameraView({...renderer.getCameraView(),focusY,zoom:1,autoZoom:false});
    }
    if(automatic)this.focusExpires=this.now()+2500;
  }
  restoreFocus() {
    if(!this.focusReturn)return;
    for(const {index,view}of this.focusReturn)this.renderers[index]?.applyCameraView({...view,focusY:0,zoom:1});
    this.focusReturn=null;
  }
  observeEvents(events,{effects=true}={}) {
    const key=e=>[e.round,e.player,e.type,e.placement,e.index].join(':');
    if(!effects){this.seenEvents=new Set(events.map(key));this.restoreFocus();return;}
    for(const event of events) {
      const id=key(event);if(this.seenEvents.has(id))continue;this.seenEvents.add(id);
      if(this.settings.profile!=='arena'||!this.settings.eventFocus||this.now()<this.manualUntil||this.renderers.some(r=>r.reducedMotion))continue;
      if(!['clear','bonus','lead-change','finish'].includes(event.type))continue;
      if(event.type==='clear' && !(event.detail?.totalCleared>0))continue;
      const side=['A','B'].indexOf(event.player||event.to||event.winner);
      if(side>=0 && side<this.renderers.length){this.restoreFocus();this.focusStack(side,{automatic:true});}
      else if(event.type==='finish')this.restoreFocus();
    }
    if(this.seenEvents.size>10000){this.seenEvents.clear();for(const event of events)this.seenEvents.add(key(event));}
  }
  stageClear(side,cells,{highlight=true}={}) {
    const renderer=this.renderers[side];
    if(!renderer||!cells.length||renderer.reducedMotion||this.now()<this.manualUntil)return;
    this.endClearShot();
    const base=renderer.getCameraView(),rotate=this.settings.autoRotate,zoom=base.autoZoom,focus=this.settings.eventFocus;
    if(!rotate&&!zoom&&!focus)return;
    const bounds=cells.reduce((sum,[x,y])=>[sum[0]+x,sum[1]+y],[0,0]);
    const facing=side===0?-1:1;
    const direction=Math.abs(bounds[0]/cells.length)>.5?Math.sign(bounds[0]):facing;
    const offset=Math.max(-.45,Math.min(.45,base.focusY+(bounds[1]/cells.length+renderer.height/2-3)/renderer.height*.55))-base.focusY;
    let mesh;
    if(highlight){
      const {THREE,blockSize}=renderer;
      const geometry=new THREE.BoxGeometry(blockSize*.94,blockSize*.45,blockSize*.94);
      const material=new THREE.MeshBasicMaterial({color:side===0?0x71edff:0xddaaff,transparent:true,opacity:.43,depthWrite:false});
      mesh=new THREE.InstancedMesh(geometry,material,cells.length);
      const matrix=new THREE.Matrix4();
      cells.forEach(([x,y,z],i)=>mesh.setMatrixAt(i,matrix.makeTranslation(x*blockSize,y*blockSize,z*blockSize)));
      mesh.frustumCulled=false;renderer.gameGroup.add(mesh);
    }
    let finish;
    const done=new Promise(resolve=>{finish=resolve;});
    const board=highlight?renderer.canvas.closest('.player'):null;
    if(board)board.dataset.clearPhase='highlight';
    this.clearShot={side,renderer,base,mesh,board,done,finish,elapsed:0,turn:rotate?direction*Math.PI/6:0,zoom:zoom?-.1:0,focus:focus?offset:0};
    return done;
  }
  endClearShot({except}={}) {
    const shot=this.clearShot;
    if(!shot)return;
    this.clearShot=null;
    if(shot.board)delete shot.board.dataset.clearPhase;
    if(shot.mesh){shot.renderer.gameGroup.remove(shot.mesh);shot.mesh.dispose?.();shot.mesh.geometry.dispose();shot.mesh.material.dispose();}
    if(except!==shot.side)shot.renderer.applyCameraView(shot.base,{render:false});
    shot.finish();
  }
  tick(time) {
    if(this.destroyed||time===this.lastTick)return;
    const dt=Math.min(100,Math.max(0,time-(this.lastTick??time)));this.lastTick=time;
    if(this.heldCamera){this.moveHeldCamera(dt);return;}
    if(this.clearShot){
      const shot=this.clearShot;
      if(this.clearShotPaused)return;
      shot.elapsed+=dt;
      if(shot.elapsed>=4000){this.endClearShot();return;}
      const progress=Math.min(1,shot.elapsed/650,(4000-shot.elapsed)/1000);
      const ease=progress*progress*(3-2*progress);
      if(shot.board&&shot.elapsed>=3000)shot.board.dataset.clearPhase='return';
      if(shot.mesh){
        shot.mesh.visible=shot.elapsed<3000;
        shot.mesh.material.opacity=.3+.17*Math.sin(shot.elapsed/300)**2;
      }
      const {base}=shot;
      shot.renderer.applyCameraView({...base,theta:wrapAngle(base.theta+ease*shot.turn),zoom:Math.max(.15,base.zoom*(1+ease*shot.zoom)),focusY:base.focusY+ease*shot.focus},{render:false});
      return;
    }
    if(this.focusReturn && this.now()>=this.focusExpires)this.restoreFocus();
    if(this.cinematicReplay||!this.settings.autoRotate||this.now()<this.manualUntil||this.renderers.some(r=>r.reducedMotion))return;
    if(this.settings.sync){const view=this.renderers[this.activeSide].getCameraView();view.theta=wrapAngle(view.theta+dt*.00012);for(const renderer of this.renderers)renderer.applyCameraView(view,{render:false});}
    else for(const renderer of this.renderers){const view=renderer.getCameraView();renderer.applyCameraView({...view,theta:wrapAngle(view.theta+dt*.00012)},{render:false});}
  }
  snapshot() {
    return {id:this.id,...this.settings,side:this.activeSide,autoZoom:!!this.renderers[this.activeSide]?.autoZoomEnabled,manual:this.now()<this.manualUntil,
      views:this.renderers.map(r=>r.getCameraView()),performance:this.renderers.map(r=>r.performanceSnapshot())};
  }
  restore(state) {
    if(!state)return;
    this.heldCamera=null;
    this.endClearShot();
    this.settings={profile:state.profile,sync:!!state.sync,autoRotate:!!state.autoRotate,eventFocus:!!state.eventFocus};
    this.activeSide=Math.min(state.side||0,this.renderers.length-1);
    this.renderers.forEach((renderer,index)=>{const view=state.views[index]||state.views[0];if(view)renderer.applyCameraView(validateCameraView(view));});
    if(this.settings.sync)this.copy(this.activeSide,this.renderers[this.activeSide].getCameraView());
    this.manualUntil=state.manual?this.now()+5000:0;
  }
  destroy() {if(this.destroyed)return;this.endClearShot();this.destroyed=true;this.disposers.forEach(dispose=>dispose());this.disposers=[];this.focusReturn=null;}
}

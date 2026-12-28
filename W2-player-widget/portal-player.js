import * as THREE from 'three';
import { attachChromaKey } from './chroma-key.js';
import { faceOf, fittedPose, PanelSurface, Transport, travel } from '../src/presentation-surfaces.js';

export function cueAt(clip, seconds) {
  return clip.cues.find(([start,end])=>seconds>=start && seconds<end);
}

// One foreground video. Replacing a session invalidates all pending events,
// including play() rejections and a delayed camera arrival.
export class PortalPlayer {
  constructor({scene,model,camera,registry,reset,prepare,sound}) {
    Object.assign(this,{scene,model,camera,reset,prepare,sound});
    const {intro,transport}=registry.find(r=>r._presentation)._presentation;
    this.intro=intro;
    this.key='smrt.intro.'+intro.version;
    this.catalogue=registry.filter(row=>row.tutorial?.src && row['glb-object']);
    this.wheels=registry.filter(row=>row['thumb-1024']);
    this.bar=new Transport(scene,model,camera,transport);
    this.hud=document.getElementById('portal-presentation');
    this.label=this.hud.querySelector('output');
    this.seek=this.hud.querySelector('input');
    this.playButton=this.hud.querySelector('[data-do=resume]');
    this.avatar=this.hud.querySelector('canvas');
    this.ring=this.hud.querySelector('.cue-ring');
    this.hud.addEventListener('click',e=>{
      const command=e.target.closest('[data-do]')?.dataset.do;
      if(command)this.command(command);
    });
    this.seek.oninput=()=>{
      const v=this.active?.video;
      if(v&&Number.isFinite(v.duration))v.currentTime=+this.seek.value;
    };
    document.addEventListener('keydown',e=>{
      if(!this.active||(e.code!=='Escape' && e.target.closest?.('input,textarea,select,button,[contenteditable=true]')))return;
      const key={Escape:'stop',Space:'play',ArrowRight:'next',ArrowLeft:'previous'}[e.code];
      if(key){e.preventDefault();this.command(key);}
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.active?.video.pause();});
    window.addEventListener('pagehide',()=>this.stop(false));
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.syncSound();
    let seen=false;
    try{seen=!!localStorage.getItem(this.key);}catch{}
    if(intro.autoplay&&!seen&&!this.reduced){
      this.pending=setTimeout(()=>{if(!document.hidden)this.startIntro();},1100);
      for(const type of ['pointerdown','keydown','wheel'])window.addEventListener(type,()=>clearTimeout(this.pending),{once:true,capture:true});
    }
  }
  remember(){
    try{localStorage.setItem(this.key,'done');}catch{}
  }
  startIntro(index=0){
    const clip=this.intro.clips[index];
    if(clip)this.start({kind:'intro',clip,index,title:clip.title,url:clip.src});
  }
  wheel(item){
    const key=item['glb-object'];
    this.start({kind:'wheel',item,key,title:item['short-title']||item.title,url:item['thumb-1024']});
  }
  demo(item,action={}){
    this.start({kind:'demo',item,title:item.title,url:action.url||item.tutorial?.src,
      panel:action.panel||item['video-panel']||'Left_info_panel1',limit:action.seconds});
  }
  start(s) {
    clearTimeout(this.pending);
    const url=new URL(s.url,location.href);
    if(url.origin!==location.origin || !/\.(webm|mp4)$/i.test(url.pathname))return;
    this.stop(false);
    this.prepare();
    this.active=s;
    if(document.activeElement?.closest?.('#portal-tools'))document.activeElement.blur();
    window.pauseSpatialAudio?.();
    this.hud.hidden=false;
    this.hud.dataset.kind=s.kind;
    this.label.textContent=s.title;
    this.playButton.hidden=true;
    this.seek.value=0;
    this.seek.disabled=true;
    this.avatar.hidden=true;
    const v=s.video=document.createElement('video');
    v.playsInline=true;
    v.preload='auto';
    v.muted=false;v.loop=false;v.volume=1;
    const listen=(event,callback)=>v.addEventListener(event,()=>{if(this.active===s)callback();});
    listen('loadedmetadata',()=>{
      this.seek.max=v.duration;
      this.seek.disabled=false;
      if(s.kind==='demo'){
        if(!this.createScreen(s))return this.fail(s,'Missing video panel');
        this.fly(s);
      }
    });
    listen('playing',()=>{
      clearTimeout(s.stall);
      this.playButton.hidden=true;
      this.hud.dataset.state='playing';
    });
    listen('pause',()=>{if(!v.ended&&s.ready)this.prompt(s,'Resume');});
    listen('ended',()=>this.finish(s));
    listen('error',()=>this.fail(s,'Video unavailable'));
    listen('waiting',()=>this.watch(s));
    listen('timeupdate',()=>{
      this.seek.value=v.currentTime;
      if(s.limit>0&&v.currentTime>=s.limit)this.finish(s);
    });
    if(s.kind==='intro'){
      this.avatar.hidden=true;
      s.unkey=attachChromaKey(v,this.avatar,s.clip.chroma,ok=>{
        if(!ok&&this.active===s)this.fail(s,'Avatar unavailable');
      });
      s.ready=true;
    }else if(s.kind==='wheel'){
      s.mesh=this.model.getObjectByName(s.key);
      s.face=faceOf(s.mesh);
      this.fly(s);
    }
    v.src=url.href;
    this.watch(s);
    this.hud.dataset.state='loading';
    if(s.ready)this.play(s);
  }
  watch(s) {
    clearTimeout(s.stall);
    s.stall=setTimeout(()=>{
      if(this.active===s && s.video.readyState<2)this.fail(s,'Video took too long to load');
    },15000);
  }
  createScreen(s) {
    const mesh=this.model.getObjectByName(s.panel);
    if(!mesh)return false;
    const v=s.video;
    let input=v;
    if(s.item.tutorial?.chroma?.enabled){
      input=document.createElement('canvas');
      const scale=Math.min(1,640/Math.max(v.videoWidth,v.videoHeight));
      input.width=Math.round(v.videoWidth*scale);
      input.height=Math.round(v.videoHeight*scale);
      input.hidden=true;
      s.unkey=attachChromaKey(v,input,s.item.tutorial.chroma,ok=>{
        if(!ok&&this.active===s)this.fail(s,'Video keying unavailable');
      });
      s.texture=new THREE.CanvasTexture(input);
    }else s.texture=new THREE.VideoTexture(v);
    s.texture.colorSpace=THREE.SRGBColorSpace;
    s.surface=new PanelSurface(this.scene,mesh,v.videoWidth/v.videoHeight,s.texture);
    s.surface.screen.material.transparent=!!s.unkey;
    s.face=s.surface.face;
    return true;
  }
  fly(s,instant=false){
    const margin=Math.max(.31,Math.min(this.camera.aspect < .8 ? .88 : .73,1-196/innerHeight));
    travel(this.camera,fittedPose(this.camera,s.face,margin,-.055),instant||this.reduced ? 0 : window.ZOOM_TRANSITION_DURATION,()=>{
      if(s!==this.active||s.ready)return;
      s.ready=true;
      s.background=[];
      window.wheelThumbs.suspend();
      this.model.traverse(m=>{
        if(!m.isMesh || !m.visible || m.name===s.key || (s.key && m.name.startsWith(s.key+"_btn_")) || m.userData.iconTarget)return;
        s.background.push(m);
        m.visible=false;
      });
      if(s.kind==='wheel'){
        s.texture=new THREE.VideoTexture(s.video);
        s.texture.colorSpace=THREE.SRGBColorSpace;s.texture.flipY=false;
        window.wheelThumbs.present(s.key,{video:s.video,texture:s.texture,ready:true});
      }
      this.play(s);
    });
  }
  play(s) {
    if(!s?.ready||s!==this.active||s.failed)return;
    if(window.isSpatialAudioMuted||document.hidden)return this.prompt(s,'Play with sound');
    s.video.play().catch(e=>{
      if(s!==this.active || e.name==='AbortError')return;
      if(e.name==='NotAllowedError')this.prompt(s,'Play with sound');
      else this.fail(s,'Playback unavailable');
    });
  }
  prompt(s,label) {
    if(this.active!==s)return;
    this.hud.dataset.state='paused';
    this.playButton.textContent=label;
    this.playButton.hidden=false;
  }
  fail(s,label) {
    if(this.active!==s||s.failed)return;
    s.failed=true;
    this.label.textContent=label;
    this.playButton.hidden=true;
    s.exit=setTimeout(()=>{if(this.active===s)this.stop();},1800);
  }
  finish(s) {
    if(s.kind==='intro'&&s.index+1<this.intro.clips.length)this.startIntro(s.index+1);
    else this.stop();
  }
  command(cmd) {
    const s=this.active;
    if(!s)return;
    if(cmd==='play'||cmd==='resume'||cmd==='pause'){
      if(!s.video.paused)s.video.pause();
      else {
        if(window.isSpatialAudioMuted)this.sound();
        this.play(s);
      }
    }else if(cmd==='stop'||cmd==='close')this.stop();
    else if(cmd==='next'||cmd==='previous'){
      const d=cmd==='next'?1:-1;
      if(s.kind==='intro'){
        if(s.index+d>=this.intro.clips.length)this.stop();
        else this.startIntro(Math.max(0,s.index+d));
      }else{
        const list=s.kind==='wheel'?this.wheels:this.catalogue;
        const item=list[(list.indexOf(s.item)+d+list.length)%list.length];
        if(item)s.kind==='wheel'?this.wheel(item):this.demo(item);
      }
    }
  }
  syncSound(){
    const muted=window.isSpatialAudioMuted;
    const sound=document.querySelector('#portal-sound-on');
    sound.hidden=false;
    sound.setAttribute('aria-pressed',String(!muted));
    sound.title=sound.ariaLabel=muted?'Enable sound':'Mute sound';
    sound.querySelector('span').textContent=muted?'Sound off':'Sound on';
    this.model.getObjectByName('Header_btn1').material.color.setHex(muted?0xf9a684:0x70eddb);
    if(muted&&this.active){
      this.active.video.pause();
      this.prompt(this.active,'Play with sound');
    }
  }
  stopWheel(){if(this.active?.kind==='wheel')this.stop();}
  stop(home=true){
    clearTimeout(this.pending);
    const s=this.active;
    if(!s)return;
    this.active=null;
    this.camera.userData.flight?.kill();
    if(s.kind==='intro'&&home&&!s.failed)this.remember();
    clearTimeout(s.stall);clearTimeout(s.exit);
    s.video.pause();
    s.unkey?.();
    if(s.kind==='wheel')window.wheelThumbs.restore(s.key);
    for(const mesh of s.background||[])mesh.visible=true;
    if(s.background)window.wheelThumbs.resume();
    s.surface?.dispose();
    s.texture?.dispose();
    s.video.removeAttribute('src');s.video.load();
    this.hud.hidden=true;
    this.hud.dataset.state='idle';
    this.bar.update(false,false);
    this.ring.hidden=this.avatar.hidden=true;
    this.avatar.classList.remove("left");
    window.resumeSpatialAudio?.();
    if(home)this.reset();
  }
  resize(){
    this.bar.resize();
    if(this.active?.face)this.fly(this.active,true);
  }
  tick(){
    const s=this.active;
    if(!s)return;
    this.bar.update(true,s.video.paused);
    if(s.unkey&&s.texture&&!s.video.paused)s.texture.needsUpdate=true;
    if(s.kind!=='intro'||s.failed)return;
    const cue=cueAt(s.clip,s.video.currentTime);
    if(s.cue!==cue){
      s.cue=cue;
      this.label.textContent=cue?.[3]||s.title;
      s.target=cue&&this.model.getObjectByName(cue[2]);
      this.ring.hidden=!s.target || !s.target.visible;
    }
    if(!s.target || !s.target.visible)return;
    const box=new THREE.Box3().setFromObject(s.target);
    const a=box.max.project(this.camera),b=box.min.project(this.camera);
    const x=(1+b.x)*innerWidth/2,y=(1-a.y)*innerHeight/2;
    const w=(a.x-b.x)*innerWidth/2,h=(a.y-b.y)*innerHeight/2;
    Object.assign(this.ring.style,{left:x-7+'px',top:y-7+'px',width:w+14+'px',height:h+14+'px'});
    this.avatar.classList.toggle('left',x+w/2>innerWidth*.55);
  }
}

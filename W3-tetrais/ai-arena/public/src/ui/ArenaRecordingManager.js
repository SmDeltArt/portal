import {setRecordingCursorTrail} from './RecordingCursorTrail.js';

// A presentation barrier, never a game clock. Duration metadata does not release it.
export class ReplayMediaGate {
  constructor(){this.cancel();}
  cancel(){this.version=(this.version||0)+1;this.waiting=false;this.next=null;this.ready=false;}
  hold(completion,next){
    this.cancel();const version=this.version;this.waiting=true;this.next=next;
    Promise.resolve(completion).catch(()=>{}).then(()=>{
      if(version!==this.version)return;
      this.waiting=false;this.ready=true;this.flush();
    });
  }
  pause(){this.paused=true;}
  resume(){this.paused=false;this.flush();}
  flush(){if(this.ready&&!this.paused&&this.next){const next=this.next;this.next=null;this.ready=false;next();}}
}

export class ArenaRecordingView {
  constructor(element,{onChange=()=>{}}={}){
    this.element=element;this.onChange=onChange;this.active=false;
    this.events=new AbortController();
    element.ownerDocument.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.active){this.set(false);}}, {signal:this.events.signal});
  }
  set(active){
    this.active=!!active;this.element.classList.toggle('arena-recording-view',this.active);
    this.element.ownerDocument.documentElement.classList.toggle('has-arena-recording-view',this.active);
    setRecordingCursorTrail(this.element,this.active);
    this.onChange(this.active);
  }
  async fullscreen(){
    const doc=this.element.ownerDocument;
    try{if(doc.fullscreenElement)await doc.exitFullscreen();else await this.element.requestFullscreen();}catch{/* In-app framing stays available when fullscreen is unavailable. */}
  }
  destroy(){this.set(false);this.events.abort();}
}


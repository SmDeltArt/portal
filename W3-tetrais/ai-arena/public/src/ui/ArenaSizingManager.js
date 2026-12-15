// Presentation geometry only. No game, inference, camera or replay state is changed.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function arenaSplitBounds(size,gap=8) {
  const available=Math.max(1,size-gap),minimum=Math.min(220,available/2);
  const min=Math.max(.22,minimum/available);
  return {min,max:1-min};
}
export function boundedArenaSplit(value,size,gap=8) {
  const {min,max}=arenaSplitBounds(size,gap);
  return clamp(Number.isFinite(value)?value:.5,min,max);
}
export function boundedSettingsWidth(value,available) {
  const max=Math.max(0,Math.min(440,available-440-32)),min=Math.min(360,max);
  return clamp(typeof value==='number'&&!Number.isNaN(value)?value:400,min,max);
}
const readPreference=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return Number.isFinite(value)?value:fallback;}catch{return fallback;}};
const savePreference=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Resizing works without persistence. */}};

class DragDividerManager {
  constructor({container,label,className,getValue,setValue,getCoordinate,step,reset,refresh}) {
    Object.assign(this,{getValue,setValue,getCoordinate,step,reset,refresh});
    this.events=new AbortController();const options={signal:this.events.signal};
    this.handle=document.createElement('button');this.handle.type='button';this.handle.className='t-layout-divider '+className;
    this.handle.setAttribute('role','separator');this.handle.setAttribute('aria-label',label);this.handle.title=label+' · drag or use arrows · double-click to reset';container.append(this.handle);
    this.handle.addEventListener('pointerdown',event=>{
      if(event.button!==0||this.handle.hidden)return;
      event.preventDefault();event.stopPropagation();this.pointerId=event.pointerId;
      this.shield=document.createElement('div');this.shield.className='t-divider-shield';document.body.append(this.shield);
      document.body.classList.add('t-layout-resizing');this.handle.dataset.dragging='true';this.handle.setPointerCapture(event.pointerId);
    },options);
    this.handle.addEventListener('pointermove',event=>{
      if(event.pointerId!==this.pointerId)return;event.preventDefault();event.stopPropagation();setValue(getCoordinate(event));
    },options);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])this.handle.addEventListener(type,()=>this.endDrag(),options);
    this.handle.addEventListener('dblclick',event=>{event.preventDefault();reset();},options);
    this.handle.addEventListener('keydown',event=>{
      const delta={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
      if(delta){event.preventDefault();event.stopPropagation();setValue(getValue()+delta*step*(event.shiftKey?4:1));}
      else if(event.key==='Home'||event.key==='End'){event.preventDefault();event.stopPropagation();setValue(event.key==='Home'?-Infinity:Infinity);}
      else if(event.key==='Enter'){event.preventDefault();event.stopPropagation();reset();}
    },options);
    window.addEventListener('blur',()=>this.endDrag(),options);
  }
  endDrag() {
    const pointerId=this.pointerId;this.pointerId=null;
    if(pointerId!=null&&this.handle.hasPointerCapture?.(pointerId))this.handle.releasePointerCapture(pointerId);
    this.shield?.remove();this.shield=null;document.body.classList.remove('t-layout-resizing');this.handle.dataset.dragging='false';
  }
  range(value,min,max,horizontal=false) {
    this.handle.setAttribute('aria-orientation',horizontal?'horizontal':'vertical');
    for(const [name,number]of [['now',value],['min',min],['max',max]])this.handle.setAttribute('aria-value'+name,String(Math.round(number)));
  }
  destroy(){this.endDrag();this.events.abort();this.handle.remove();}
}

export class ArenaBoardSizingManager {
  constructor(boards) {
    this.boards=boards;this.key='tetrais:arena:board-split:v1';this.ratio=readPreference(this.key,.5);this.current=.5;
    this.divider=new DragDividerManager({container:boards,label:'Resize Arena competitor boards',className:'t-board-divider',step:.025,
      getValue:()=>this.current,setValue:value=>{const rect=boards.getBoundingClientRect(),size=this.rows?rect.height:rect.width;const bounds=arenaSplitBounds(size);this.ratio=clamp(value,bounds.min,bounds.max);savePreference(this.key,this.ratio);this.update();},
      getCoordinate:event=>{const rect=boards.getBoundingClientRect();return ((this.rows?event.clientY-rect.top:event.clientX-rect.left)-4)/Math.max(1,(this.rows?rect.height:rect.width)-8);},
      reset:()=>{this.ratio=.5;savePreference(this.key,this.ratio);this.update();}});
    this.observer=new ResizeObserver(()=>this.update());this.observer.observe(boards);
    this.mutations=new MutationObserver(()=>this.update());this.mutations.observe(boards,{attributes:true,attributeFilter:['data-camera-layout'],subtree:true});
    const right=boards.querySelector('.player.b');if(right)this.mutations.observe(right,{attributes:true,attributeFilter:['hidden']});
    this.update();
  }
  update() {
    const right=this.boards.querySelector('.player.b'),rect=this.boards.getBoundingClientRect();
    this.rows=this.boards.dataset.cameraLayout==='rows';const size=this.rows?rect.height:rect.width;
    const bounds=arenaSplitBounds(size);this.current=boundedArenaSplit(this.ratio,size);
    this.divider.handle.hidden=!right||right.hidden||size<1||bounds.max-bounds.min<.01;
    if(!right||right.hidden)return;
    const tracks='minmax(0,'+this.current+'fr) minmax(0,'+(1-this.current)+'fr)';
    this.boards.style.gridTemplateColumns=this.rows?'minmax(0,1fr)':tracks;
    this.boards.style.gridTemplateRows=this.rows?tracks:'';
    this.boards.style.setProperty('--arena-board-columns',tracks);
    this.divider.handle.classList.toggle('t-divider-rows',this.rows);
    const position='calc('+(this.current*100)+'% + '+((.5-this.current)*8)+'px)';
    this.divider.handle.style.left=this.rows?'0':position;this.divider.handle.style.top=this.rows?position:'0';
    this.divider.range(this.current*100,bounds.min*100,bounds.max*100,this.rows);
  }
  destroy(){this.observer.disconnect();this.mutations.disconnect();this.divider.destroy();}
}

export function initializeArenaSettingsSizing() {
  const container=document.querySelector('.container'),sidebar=container?.querySelector('.table-column');
  if(!container||!sidebar)return;
  const key='tetrais:arena:settings-width:v1';let width=readPreference(key,null),current=400;
  let divider;
  const bounds=available=>{
    if(container.classList.contains('arena-recording-view'))return {min:Math.min(240,available*.32),max:Math.min(490,available*.48)};
    const max=Math.min(440,available-472);
    return {min:Math.min(360,max),max};
  };
  const update=()=>{
    const recording=container.classList.contains('arena-recording-view');
    const enabled=(recording||innerWidth>=1040)&&document.documentElement.dataset.arenaActive==='true'&&!document.documentElement.hasAttribute('data-panel-closed');
    divider.handle.hidden=!enabled;
    if(!enabled)return;
    const available=container.getBoundingClientRect().width;
    const {min,max}=bounds(available);
    if(width!==null)container.style.setProperty('--t-panel-width',clamp(width,min,max)+'px');
    current=sidebar.getBoundingClientRect().width;
    divider.handle.style.left=(sidebar.getBoundingClientRect().left-container.getBoundingClientRect().left-6)+'px';
    divider.range(current,min,max);
  };
  divider=new DragDividerManager({container,label:'Resize Arena settings panel',className:'t-settings-divider',step:10,
    getValue:()=>current,setValue:value=>{const {min,max}=bounds(container.getBoundingClientRect().width);width=clamp(value,min,max);savePreference(key,width);update();},
    getCoordinate:event=>current+sidebar.getBoundingClientRect().left-event.clientX,
    reset:()=>{width=null;localStorage.removeItem(key);container.style.removeProperty('--t-panel-width');update();}});
  const observer=new ResizeObserver(update);observer.observe(container);
  const mutations=new MutationObserver(update);mutations.observe(document.documentElement,{attributes:true,attributeFilter:['data-arena-active','data-panel-closed','data-tetrais-layout']});
  mutations.observe(container,{attributes:true,attributeFilter:['class']});
  update();const destroy=()=>{observer.disconnect();mutations.disconnect();divider.destroy();};window.addEventListener('pagehide',destroy,{once:true});
  return {update,destroy};
}

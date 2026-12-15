// One trail per document, scoped to the recording surface in that document.
const trails=new WeakMap();
const lifetime=330,maxPoints=32;

export function setRecordingCursorTrail(surface,active){
  if(!surface)return;
  const doc=surface.ownerDocument;
  const current=trails.get(doc);
  if(active&&current?.surface===surface)return;
  current?.destroy();
  trails.delete(doc);
  if(!active)return;
  const win=doc.defaultView;
  if(win.matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  const canvas=doc.createElement('canvas');
  canvas.className='arena-recording-cursor';
  canvas.setAttribute('aria-hidden','true');
  const context=canvas.getContext('2d');
  if(!context)return;
  surface.append(canvas);
  const events=new AbortController(),points=[];
  let frame=0,pixelRatio=1;

  const resize=()=>{
    const bounds=surface.getBoundingClientRect();
    pixelRatio=Math.min(1.5,win.devicePixelRatio||1);
    canvas.width=Math.max(1,Math.round(bounds.width*pixelRatio));
    canvas.height=Math.max(1,Math.round(bounds.height*pixelRatio));
    context.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    context.lineCap='round';
  };
  const observer=new ResizeObserver(resize);
  observer.observe(surface);
  resize();

  function draw(now){
    frame=0;
    while(points.length&&now-points[0].at>lifetime)points.shift();
    context.clearRect(0,0,canvas.width/pixelRatio,canvas.height/pixelRatio);
    if(!points.length)return;
    for(let i=1;i<points.length;i++){
      const last=points[i-1],point=points[i];
      const fade=1-(now-point.at)/lifetime;
      const hue=point.at*1.1%360;
      context.beginPath();
      context.moveTo(last.x,last.y);context.lineTo(point.x,point.y);
      context.lineWidth=7*fade+1;
      context.strokeStyle='hsla('+hue+',100%,65%,'+(fade*.82)+')';
      context.shadowBlur=12;
      context.shadowColor='hsl('+hue+',100%,62%)';
      context.stroke();
    }
    const head=points.at(-1),opacity=Math.max(0,1-(now-head.at)/145);
    context.beginPath();context.arc(head.x,head.y,4,0,2*Math.PI);
    context.strokeStyle='rgba(215,255,255,'+opacity+')';context.lineWidth=1.8;
    context.shadowBlur=14;context.shadowColor='#69d9ff';context.stroke();
    frame=win.requestAnimationFrame(draw);
  }
  const move=event=>{
    if(event.pointerType==='touch')return;
    const box=surface.getBoundingClientRect(),at=win.performance.now();
    const point={x:event.clientX-box.left,y:event.clientY-box.top,at};
    const last=points.at(-1);
    if(last&&Math.hypot(point.x-last.x,point.y-last.y)<2)return;
    if(last&&at-last.at>120)points.length=0;
    points.push(point);
    if(points.length>maxPoints)points.shift();
    if(!frame)frame=win.requestAnimationFrame(draw);
  };
  for(const name of ['pointermove','pointerdown'])surface.addEventListener(name,move,{capture:true,passive:true,signal:events.signal});
  trails.set(doc,{surface,destroy(){
    events.abort();observer.disconnect();
    if(frame)win.cancelAnimationFrame(frame);
    canvas.remove();
  }});
}

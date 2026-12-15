// Camera-only gestures reuse RenderManager's original orbit/zoom/focus methods.
// They deliberately have no game action callback or piece-selection raycaster.
export function bindCameraPointerControls(canvas,renderer) {
  const points=new Map(),listeners=[],previousTouchAction=canvas.style.touchAction,previousTabIndex=canvas.getAttribute('tabindex');
  canvas.style.touchAction='none';canvas.tabIndex=0;
  const on=(type,listener,options)=>{canvas.addEventListener(type,listener,options);listeners.push(()=>canvas.removeEventListener(type,listener,options));};
  const release=id=>{try{if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);}catch{/* Already released by the browser. */}points.delete(id);};
  on('pointerdown',event=>{
    if(event.pointerType!=='touch' && ![0,1].includes(event.button))return;
    if(points.size>=2)return;event.preventDefault();canvas.focus?.({preventScroll:true});
    points.set(event.pointerId,{x:event.clientX,y:event.clientY});try{canvas.setPointerCapture(event.pointerId);}catch{/* Pointer may already have ended. */}
  });
  on('pointermove',event=>{
    const previous=points.get(event.pointerId);if(!previous)return;
    if(event.pointerType==='mouse' && !(event.buttons&5)){release(event.pointerId);return;}
    event.preventDefault();const next={x:event.clientX,y:event.clientY};
    if(points.size===2){const other=[...points].find(([id])=>id!==event.pointerId)?.[1];if(other)renderer.zoomCamera((Math.hypot(previous.x-other.x,previous.y-other.y)-Math.hypot(next.x-other.x,next.y-other.y))*2);}
    else if(event.shiftKey)renderer.applyManualLookPan(-(next.y-previous.y)*.05);
    else renderer.orbitCamera(next.x-previous.x,next.y-previous.y);
    points.set(event.pointerId,next);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,event=>release(event.pointerId));
  on('wheel',event=>{event.preventDefault();renderer.zoomCamera(event.deltaY);},{passive:false});
  on('dblclick',event=>{event.preventDefault();renderer.recoverCameraFraming();});
  on('contextmenu',event=>event.preventDefault());
  on('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const action=({'[':()=>renderer.orbitCamera(-20,0),']':()=>renderer.orbitCamera(20,0),'+':()=>renderer.zoomCamera(-100),'=':()=>renderer.zoomCamera(-100),'-':()=>renderer.zoomCamera(100),PageUp:()=>renderer.applyManualLookPan(.5),PageDown:()=>renderer.applyManualLookPan(-.5),Home:()=>renderer.recoverCameraFraming()})[event.key];
    if(action){event.preventDefault();event.stopPropagation();action();}
  });
  return ()=>{listeners.forEach(dispose=>dispose());for(const id of [...points.keys()])release(id);canvas.style.touchAction=previousTouchAction;if(previousTabIndex===null)canvas.removeAttribute('tabindex');else canvas.setAttribute('tabindex',previousTabIndex);};
}

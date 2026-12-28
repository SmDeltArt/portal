import { studioConfig } from './state.js';
// Scroll only: existing drag/drop handlers retain full ownership of moves and locks.
export function attachLayerDragScroll(tree, { edge = studioConfig.dragEdge, maxSpeed = studioConfig.dragSpeed, canDrag = () => true } = {}) {
  if (!tree) return;
  let raf = 0, velocity = 0, stamp = 0, pointerId = null, pointerX = 0, pointerY = 0, downY = 0, pointerWrap = null;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; velocity = 0; stamp = 0; };
  function tick(now) {
    const dt = stamp ? Math.min(.05, (now - stamp) / 1000) : 1 / 60; stamp = now;
    tree.scrollTop += velocity * dt;
    if(pointerId!==null){
      tree.querySelectorAll('.pt-drag-over').forEach(n=>n.classList.remove('pt-drag-over'));
      const target=document.elementFromPoint(pointerX,pointerY)?.closest('.pt-item-wrap');
      if(target&&target!==pointerWrap&&tree.contains(target))target.classList.add('pt-drag-over');
    }
    raf = requestAnimationFrame(tick);
  }
  function update(x,y) {
    const box = tree.getBoundingClientRect();
    if(x<box.left||x>box.right||y<box.top||y>box.bottom)return stop();
    const top = Math.max(0, 1 - (y - box.top) / edge), bottom = Math.max(0, 1 - (box.bottom - y) / edge);
    velocity = maxSpeed * (Math.min(1, bottom) ** 2 - Math.min(1, top) ** 2);
    if (!velocity) return stop();
    if (!raf) raf = requestAnimationFrame(tick);
  }
  tree.addEventListener('dragover', event => update(event.clientX,event.clientY));
  tree.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('.pt-drag-handle'),wrap=handle?.closest('.pt-item-wrap');
    if(!wrap||!canDrag(wrap.dataset.id))return;
    pointerId=event.pointerId;pointerWrap=wrap;downY=event.clientY;
  },true);
  document.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointerId)return;
    pointerX=event.clientX;pointerY=event.clientY;
    if(Math.abs(pointerY-downY)>4)update(pointerX,pointerY);
  },true);
  const endPointer=()=>{pointerId=null;pointerWrap=null;stop();};
  document.addEventListener('pointerup',endPointer,true);document.addEventListener('pointercancel',endPointer,true);
  document.addEventListener('lostpointercapture',endPointer,true);
  tree.addEventListener('dragleave', event => { if (!tree.contains(event.relatedTarget)) stop(); });
  document.addEventListener('drop', stop, true); document.addEventListener('dragend', stop, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { if(pointerWrap&&pointerId!==null&&pointerWrap.hasPointerCapture(pointerId))pointerWrap.releasePointerCapture(pointerId);endPointer(); } }, true);
  window.addEventListener('blur', endPointer);
}

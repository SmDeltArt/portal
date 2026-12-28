import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {rotationSnapshot,rotationPivot,rotateAroundPivot,shortestAngleDelta} from '../src/rotation-pivot.js';
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' != '+b);
const box={x:17,y:-9,width:80,height:30};
const layer={id:'a',data:{x:140,y:85,scaleX:1.7,scaleY:.6,rotation:37}};
let start=rotationSnapshot(layer,box,null),pivot=start.center;
for(const delta of [0,15,90,-145,360,720]) {
  const data=rotateAroundPivot(start,pivot,delta),after=rotationSnapshot({data:{...layer.data,...data}},box,null);
  close(after.center.x,pivot.x);close(after.center.y,pivot.y);
  if(delta===0){close(data.x,layer.data.x);close(data.y,layer.data.y);}
}
for(let i=0;i<40;i++) { const s=rotationSnapshot(layer,box,null);Object.assign(layer.data,rotateAroundPivot(s,s.center,23)); }
const repeated=rotationSnapshot(layer,box,null);close(repeated.center.x,pivot.x);close(repeated.center.y,pivot.y);
const second={id:'b',data:{x:-30,y:260,scaleX:.8,scaleY:2,rotation:-22}};
const starts=[rotationSnapshot(layer,box,null),rotationSnapshot(second,box,null)],groupPivot=rotationPivot(starts);
for(const delta of [45,90,-190,360]) {
  const points=starts.map(s=>rotationSnapshot({data:{...s.data,...rotateAroundPivot(s,groupPivot,delta)}},box,null).center);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  close(dist(points[0],points[1]),dist(starts[0].center,starts[1].center));
  points.forEach((p,i)=>close(dist(p,groupPivot),dist(starts[i].center,groupPivot)));
}
const parent={a:0,b:2,c:-2,d:0,e:300,f:100};
const svg={getCTM:()=>({inverse:()=>({multiply:()=>parent})})};
const inherited=rotationSnapshot({...second,el:{parentElement:{getCTM:()=>parent}}},box,svg);
const next=rotationSnapshot({data:{...second.data,...rotateAroundPivot(inherited,inherited.center,66)},el:{parentElement:{getCTM:()=>parent}}},box,svg);
close(next.center.x,inherited.center.x);close(next.center.y,inherited.center.y);
assert.equal(shortestAngleDelta(179,-179),2);assert.equal(shortestAngleDelta(-179,179),-2);
// Exercise the actual document-event handler without a browser or live Library.
const app=await fs.readFile('src/app.js','utf8');const body=app.slice(app.indexOf('function startRotateDrag('),app.indexOf('function canvasPointFromEvent(',app.indexOf('function startRotateDrag(')));
const listeners=new Map();let history=0,commits=0;
const document={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
const target={id:'one',data:{x:100,y:100,scaleX:2,scaleY:1,rotation:30}};
const bb={x:10,y:20,width:40,height:20};
const dependencies={document,rotationSnapshot,rotationPivot,rotateAroundPivot,shortestAngleDelta,svgDoc:null,getSelectedTreeGroup:()=>null,getTreeGroupLayers:()=>[],getSelectedLayers:()=>[target],getLayerBBox:()=>bb,canvasPointFromEvent:e=>({x:e.clientX,y:e.clientY}),invalidateCompositeFormatLayouts:()=>{},commitLayerData:()=>commits++,saveCurrentLayerFormatLayout:()=>{},updateTransformOverlay:()=>{},updateInspectorHUD:()=>{},recordHistoryState:()=>history++};
const run=new Function(...Object.keys(dependencies),'let txDragState=null,suppressCanvasClickUntil=0;'+body+'return startRotateDrag;')(...Object.values(dependencies));
const center=rotationSnapshot(target,bb,null).center;
const event=(x,y,shiftKey=false)=>({clientX:x,clientY:y,pointerId:4,shiftKey,preventDefault(){},stopPropagation(){}});
run(event(center.x+100,center.y),target);
listeners.get('pointermove')(event(center.x,center.y+100));close(target.data.rotation,120);
let actual=rotationSnapshot(target,bb,null);close(actual.center.x,center.x);close(actual.center.y,center.y);
listeners.get('pointerup')(event(center.x,center.y+100));assert.equal(history,1);assert.equal(commits,1);assert.equal(listeners.size,0);
run(event(center.x+100,center.y),target);listeners.get('pointermove')(event(center.x+70,center.y+35,true));assert.equal(target.data.rotation%15,0);listeners.get('pointercancel')(event(center.x+70,center.y+35));assert.equal(listeners.size,0);
console.log('PASS: offset artwork, nonuniform scale, pre-rotation, 40 consecutive rotations, group orbit/distances, inherited transform, ±180 wraparound, actual pointer handler, Shift snap, cancel cleanup, one undo checkpoint per gesture. Center error < 1e-8 project units.');
console.log('NOT TESTED: browser gestures, rendered pixels, animated bounds during drag, video rotation, other browsers.');

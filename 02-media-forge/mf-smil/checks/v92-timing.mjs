// Essential logic/integration checks only. No browser, rendering or encoders.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {speedRatio,mediaTimeFor,sourceTimeFor,projectTimeFor,sourceDurationFor,adjustedDuration,retimeAnimation,rememberAnimationTiming} from '../src/animation-speed.js';
import {seekSvgClock} from '../src/svg-css-clock.js';
import {svgAnimatedValue} from '../src/svg-animated-value.js';
import {audioTrack,audioFilter} from '../src/export-audio.js';
import {seekVideo,framePackageFiles} from '../src/frame-package.js';
import {exportCapturedFormats} from '../src/captured-formats.js';
import {beginExport,cleanExportResources} from '../src/export-activity.js';
const results=[];
for(const speed of [.2,.5,1,2,5]){
  const t={placementVersion:2,startTime:3,endTime:50,trimStart:2,trimEnd:6,speed};
  assert.equal(adjustedDuration(t,8),4/speed);
  assert.ok(Math.abs(sourceTimeFor(t,4)-(2+speed))<1e-10);
  assert.ok(Math.abs(projectTimeFor(t,sourceTimeFor(t,4))-4)<1e-10);
}
assert.equal(mediaTimeFor({speed:.2,placementVersion:2,startTime:0},8,8),1.6);
assert.equal(mediaTimeFor({speed:1,placementVersion:2,startTime:0},8,8),8);
assert.equal(mediaTimeFor({speed:.2,placementVersion:2,startTime:0},8,Infinity),1.6);
assert.equal(adjustedDuration({speed:.2},Infinity),null);
assert.equal(sourceDurationFor({timing:{sourceDuration:8}},{duration:Infinity}),8);
assert.equal(sourceDurationFor({timing:{}},{duration:Infinity}),null);
results.push('0.2x source mapping, trim/inverse mapping, adjusted duration and unknown source metadata');
function animation(attrs){return {attrs:new Map(attrs),hasAttribute(k){return this.attrs.has(k)},getAttribute(k){return this.attrs.get(k)??null},setAttribute(k,v){this.attrs.set(k,String(v))},removeAttribute(k){this.attrs.delete(k)}};}
let a=animation([['dur','8s'],['begin','1s'],['repeatCount','2']]);
for(let cycle=0;cycle<6;cycle++){
  retimeAnimation(a,{speed:.2,startTime:2,placementVersion:2});
  assert.equal(a.getAttribute('dur'),'40s');assert.equal(a.getAttribute('begin'),'7s');
  a=animation(JSON.parse(JSON.stringify([...a.attrs])));rememberAnimationTiming(a);
  assert.equal(a.getAttribute('data-mf-speed-dur'),'8s');assert.equal(a.getAttribute('data-mf-original-begin'),'1s');
}
retimeAnimation(a,{speed:1,startTime:0,placementVersion:2});assert.equal(a.getAttribute('dur'),'8s');assert.equal(a.getAttribute('begin'),'1s');assert.equal(a.getAttribute('repeatCount'),'2');
results.push('Six serialized SMIL baseline round-trips do not accumulate scaling; 1x restores authored timing');
const clocks=[];const inner={pauseAnimations(){clocks.push('inner pause')},setCurrentTime(t){clocks.push(t)}};
seekSvgClock({pauseAnimations(){clocks.push('outer pause')},setCurrentTime(t){clocks.push(t)},querySelectorAll(){return [inner]}},2.75);
assert.deepEqual(clocks,['outer pause',2.75,'inner pause',2.75]);
class Video extends EventTarget{duration=Infinity;readyState=2;seeking=false;_time=0;pause(){this.paused=true}get currentTime(){return this._time}set currentTime(t){this.seeking=true;this.readyState=1;queueMicrotask(()=>{this._time=t;this.seeking=false;this.readyState=2;this.dispatchEvent(new Event('seeked'))})}}
const video=new Video();await seekVideo(video,8,{timing:{startTime:0,placementVersion:2,speed:.2,sourceDuration:8}});assert.equal(video.currentTime,1.6);assert.equal(video.paused,true);
results.push('Nested SVG clocks use the project sample time; mocked Infinity-duration video waits for seeked/decoded data');
const timing={speed:.2,startTime:1,endTime:41,trimStart:0,sourceDuration:8,placementVersion:2};
const audio=audioTrack({timing},{el:{duration:Infinity,volume:.7,muted:false}},41,'source.webm');
const filter=audioFilter(audio,41),factors=filter.split(',').filter(s=>s.startsWith('atempo=')).map(s=>Number(s.slice(7)));
assert.ok(Math.abs(factors.reduce((a,b)=>a*b,1)-.2)<1e-10);assert.ok(filter.includes('adelay=1000'));assert.equal(audio.trimEnd,8);
globalThis.window={addEventListener(){}};
const {rangeFor}=await import('../src/text-timeline.js');
const media={getAttribute:k=>({'data-mf-speed':'.2','data-mf-speed-start':'1','data-mf-media-trim-start':'0'})[k]};
const el={ownerSVGElement:{getElementById:()=>media},getAttribute:k=>({'data-mf-caption-time-mode':'relative','data-mf-caption-source':'media','data-mf-speed':'1'})[k],closest(){return this}};
assert.deepEqual(rangeFor({el,timing:{placementVersion:2,startTime:0,endTime:41,speed:1}},{getAttribute:()=>JSON.stringify([2,4])},41),[11,21]);
results.push('Audio tempo applies 0.2x once; linked caption cues map through the same media clock');
const archives=[],draws=[];let current=0;
globalThis.document={querySelectorAll:()=>[],dispatchEvent(){},createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}};
class Zip{constructor(){this.entries=new Map;archives.push(this)}file(k,v){this.entries.set(k,v);return this}async generateAsync(o,p){p?.({});return new Blob(['mock ZIP'])}}
const canvas={width:2,height:2,toBlob(done){done(new Blob([String(current)]))}};
const end=beginExport();await exportCapturedFormats({formats:['png','frames'],batch:true,canvas,draw:async t=>{await new Promise(r=>setTimeout(r,1));draws.push(t);current=mediaTimeFor({speed:.2,startTime:0,placementVersion:2},t,8)},duration:.4,playing:false,oldTime:.275,name:'timing',selected:[],videoOverlays:{},documents:[],getJSZip:async()=>Zip,update(){},fps:10});end();
assert.deepEqual(draws,[.275,0,.1,.2,.3]);
const batch=archives.find(z=>z.entries.has('timing.png'));assert.ok(Math.abs(Number(await batch.entries.get('timing.png').text())-.055)<1e-10);
const sequence=archives.find(z=>z.entries.has('frame-000003.png'));assert.equal(Number(await sequence.entries.get('frame-000003.png').text()),.06);
const manifest=JSON.parse(sequence.entries.get('manifest.json'));assert.equal(manifest.fps,10);assert.equal(manifest.timing.reimportSpeed,1);assert.equal(manifest.timing.video,'baked');
assert.ok(framePackageFiles(manifest)['make-webm.cmd'].includes('-framerate %FPS%'));cleanExportResources();
results.push('Mock batch keeps the selected still separate, samples i/FPS despite async waits and marks frame timing as baked');
assert.equal(svgAnimatedValue({seed:{animVal:3.25}},'seed'),'3.25');
assert.equal(svgAnimatedValue({stdDeviationX:{animVal:2},stdDeviationY:{animVal:4}},'stdDeviation'),'2 4');
assert.equal(svgAnimatedValue({offset:{animVal:.35}},'offset'),'0.35');
assert.equal(svgAnimatedValue({viewBox:{animVal:{x:0,y:0,width:512,height:1024}}},'viewBox'),'0 0 512 1024');
assert.equal(svgAnimatedValue({gradientUnits:{animVal:1}},'gradientUnits'),'userSpaceOnUse');
assert.equal(svgAnimatedValue({animatedPoints:{numberOfItems:2,getItem:i=>({x:i,y:i+1})}},'points'),'0,1 1,2');
assert.throws(()=>svgAnimatedValue({localName:'test',custom:{animVal:8,constructor:{name:'SVGAnimatedEnumeration'}}},'custom'));
results.push('SMIL numeric values, gradient offsets, filter pairs, points and viewBoxes freeze explicitly; unknown enums report errors');
const modules=new Map();
async function moduleAt(url){const id=url.href;if(modules.has(id))return modules.get(id);const mod=new vm.SourceTextModule(await fs.readFile(url,'utf8'),{identifier:id});modules.set(id,mod);return mod;}
const root=await moduleAt(new URL('../src/app.js',import.meta.url));
await root.link(async(spec,parent)=>{assert.ok(spec.startsWith('.'),'Unexpected external module '+spec);return moduleAt(new URL(spec,parent.identifier));});
results.push('Syntax and named-import linking for '+modules.size+' browser modules (not executed)');
console.log(results.map((text,i)=>(i+1)+'. PASS '+text).join('\n'));
process.exit(0);

// Focused DOM/IndexedDB integration checks. No browser, GPU, AI or encoder.
// Tool dependencies live OUTSIDE the project:
// npm install --prefix /tmp/v96-check-tools jsdom@26 fake-indexeddb@6 jszip@3
// V96_CHECK_TOOLS=/tmp/v96-check-tools node checks/v96-library.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const tools = createRequire((process.env.V96_CHECK_TOOLS || '/tmp/v96-check-tools')+'/runner.cjs');
const {JSDOM} = tools('jsdom');
const {indexedDB, IDBObjectStore} = tools('fake-indexeddb');
const JSZip = tools('jszip');
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://studio.test/'});
const iterate = function* () { for(let i=0;i<this.length;i++)yield this[i]; };
dom.window.CSSStyleDeclaration.prototype[Symbol.iterator] = iterate;
// jsdom's inert documents do not attach CSSStyleSheets; provide its own CSSOM
// from a separate document. This is a harness adapter, not app code.
dom.window.document.implementation.createHTMLDocument = () => {
  const document = new JSDOM('<!doctype html><head></head><body></body>').window.document;
  const append = document.head.append.bind(document.head);
  document.head.append = node => {
    append(node);
    for(const rule of node.sheet?.cssRules || []) if(rule.style) rule.style.constructor.prototype[Symbol.iterator] = iterate;
  };
  return document;
};
Object.assign(globalThis,{document:dom.window.document,window:dom.window,DOMParser:dom.window.DOMParser,XMLSerializer:dom.window.XMLSerializer,
  getComputedStyle:dom.window.getComputedStyle.bind(dom.window),localStorage:dom.window.localStorage,indexedDB});
const {createLibraryStore} = await import('../src/library-store.js');
const {validateLibrarySvg,validateLibraryAsset,inspectLibraryAsset,verifiedLibraryBackup,libraryRecords,mergeLibraryRecords} = await import('../src/library-integrity.js');
const {parseSmartSvg,serializeSmartSvg} = await import('../src/smart-svg-import.js');
const {planSmartImport} = await import('../src/smart-import-plan.js');
const {smartResourceMarkup,smartLayerLabel} = await import('../src/smart-svg-resources.js');
const {namespaceImportedIds} = await import('../src/import-resource-ids.js');
const {snapshotLayerSvg} = await import('../src/layer-save-snapshot.js');
const {analyzeSvgTiming} = await import('../src/smart-svg-duration.js');
const {sourceTimeFor} = await import('../src/animation-speed.js');
const {serializeArtwork} = await import('../src/media-stacking.js');
const {svgCssRules} = await import('../src/svg-css.js');
const {cleanSvgResources} = await import('../src/svg-export-cleanup.js');
const {deriveSvgExportTiming} = await import('../src/svg-export-timing.js');
const {inapplicableTransformWarning} = await import('../src/svg-animated-value.js');
const NS='http://www.w3.org/2000/svg', key='mf-smil-studio-library-v1';
const xml = body => `<svg xmlns="${NS}" width="120" height="80" viewBox="10 20 120 80">${body}</svg>`;
const base = xml('<g id="first"><rect width="20" height="20"><animate id="a" attributeName="x" dur="2s" values="0;10" fill="freeze"/></rect></g><g id="second"><text x="10" y="30">Editable</text></g>');
const make = (options={})=>createLibraryStore({databaseName:'v96-check-'+crypto.randomUUID(),...options});
const result = (r)=>{assert.equal(r.success,true,r.error);return r;};
const passes=[];
const invalidTransform=new DOMParser().parseFromString(xml('<text><animateTransform attributeName="gradientTransform"/></text><defs><linearGradient><animateTransform attributeName="gradientTransform"/></linearGradient></defs>'),'image/svg+xml');
const [invalidAnimation,validAnimation]=invalidTransform.querySelectorAll('animateTransform');
assert.match(inapplicableTransformWarning(invalidAnimation,invalidAnimation.parentElement),/no visual effect/);
assert.equal(inapplicableTransformWarning(validAnimation,validAnimation.parentElement),null);
passes.push('Inapplicable authored resource transforms are diagnosed; valid gradient transforms remain capture targets');
for (const legacy of [[{id:'legacy',svgContent:base,formatLayouts:{square:{x:1}},thumbSnapshot:'data:image/png;base64,AA',thumbSnapshotTime:2,version:3}],{assets:[{id:'legacy',svgContent:base,favorite:true,tags:['one'],ratioPresets:{wide:true}}],tabs:[{id:'tab'}]}]) {
  localStorage.setItem(key,JSON.stringify(legacy));
  const store=make();result(await store.loadLocal());
  const asset=store.assets[0];assert.equal(asset.svgContent,base);
  assert.equal(localStorage.getItem(key),JSON.stringify(legacy));
  assert.equal(asset.storageChoice,'local');
}
passes.push('Legacy array and object migration retains SVG, metadata and original localStorage');
localStorage.removeItem(key);
const databaseName='v96-reload-'+crypto.randomUUID(), store=make({databaseName});result(await store.loadLocal());
const saved=result(await store.create({id:'stable',svgContent:base,name:'Test',version:1,formatLayouts:{wide:{x:2}},thumbSnapshotTime:1.25,storageChoice:'local'}));
assert.equal(saved.storage,'indexeddb');assert.equal(saved.assetId,'stable');assert.ok(saved.bytes>base.length);
result(await store.update('stable',{name:'Edited'}));
assert.equal(store.assets[0].version,2);assert.equal((await store.history('stable'))[0].asset.name,'Test');
assert.equal((await store.update('stable',{svgContent:''})).success,false);assert.equal(store.assets[0].svgContent,base);
assert.equal((await store.create({id:'stable',svgContent:base})).success,false);
const reload=make({databaseName});result(await reload.loadLocal());assert.deepEqual(reload.assets,store.assets);
passes.push('Stable IDs, explicit results, versions/history, empty-update rejection and fresh-store reload');
const put=IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put=function(...args){if(this.name==='assets')throw new DOMException('Injected quota failure','QuotaExceededError');return put.apply(this,args);};
const failed=await store.update('stable',{name:'Unsaved change'});
assert.equal(failed.success,false);assert.equal(store.dirty,true);
IDBObjectStore.prototype.put=put;
const disk=make({databaseName});result(await disk.loadLocal());assert.equal(disk.assets[0].name,'Edited');
result(await store.saveLocal());assert.equal(store.dirty,false);
assert.ok((await store.history('stable')).some(r=>r.asset.name==='Edited'),'Retry archives the last saved revision, not the dirty candidate');
const stale=await reload.update('stable',{name:'Stale tab'});assert.equal(stale.success,false);assert.match(stale.error,/Another Studio tab/);
result(await reload.loadLocal());assert.ok(reload.assets[0]._localConflict);
assert.equal((await reload.saveLocal()).success,false,'Reload must not silently overwrite a newer revision with stale pending edits');
passes.push('Injected quota failure aborts transaction, retains previous disk SVG, marks dirty, retries; stale-tab overwrite rejected');
const realDB=globalThis.indexedDB;delete globalThis.indexedDB;
const unavailable=make();assert.equal((await unavailable.loadLocal()).success,false);assert.equal((await unavailable.create({svgContent:base})).success,false);
globalThis.indexedDB=realDB;
const fetchSaved=globalThis.fetch;
globalThis.fetch=async url=>{assert.equal(url,'blob:https://studio.test/image');return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/png'}});};
const blobStore=make();result(await blobStore.loadLocal());
result(await blobStore.create({id:'blob',svgContent:xml('<image href="blob:https://studio.test/image" width="10" height="10"/>')}));
assert.match(blobStore.assets[0].svgContent,/data:image\/png;base64,AQID/);
globalThis.fetch=fetchSaved;
const local=[{id:'local',svgContent:base,storageChoice:'local',version:2,dateModified:'2026-10-01'},{id:'shared',svgContent:base,storageChoice:'both',version:3,dateModified:'2026-10-01'}];
const remote=[{id:'local',svgContent:xml('<circle r="4"/>'),version:9},{id:'shared',svgContent:base,version:2,dateModified:'2026-09-01'},{id:'cloud',svgContent:base,version:1}];
const merged=mergeLibraryRecords(local,remote);assert.equal(merged.length,3);assert.equal(merged[0].svgContent,base);assert.equal(merged[1].version,3);
assert.equal(mergeLibraryRecords(local,[]).length,2);
passes.push('Unavailable storage returns failure; cloud merge retains unrelated/local-only/newer assets');
const noOpName='v96-subscription-'+crypto.randomUUID(), editingTab=make({databaseName:noOpName});
result(await editingTab.loadLocal());result(await editingTab.create({id:'editing',svgContent:base,storageChoice:'local'}));
const readingTab=make({databaseName:noOpName});result(await readingTab.loadLocal());
assert.equal(result(await readingTab.mergeRemote([])).unchanged,true);
assert.equal(result(await readingTab.mergeRemote([{id:'editing',svgContent:base,version:99}])).unchanged,true);
result(await editingTab.update('editing',{name:'Still editable after another tab connects'}));
passes.push('Unchanged/empty cloud subscriptions do not write or invalidate another tab’s local revision');
const shared=xml('<defs><linearGradient id="grad"><stop stop-color="red"/><animate attributeName="x1" dur="3s" values="0;1" repeatCount="indefinite"/></linearGradient><mask id="mask"><rect width="120" height="80" fill="white"/></mask></defs><g id="paint" mask="url(#mask)"><rect width="100" height="60" fill="url(#grad)"/></g><g id="label"><text>Label</text></g>');
const cross=xml('<g id="one"><rect width="20" height="20"><animate id="c1" attributeName="x" dur="2s" values="0;10"/></rect></g><g id="two"><rect width="20" height="20"><animate id="c2" attributeName="y" begin="c1.end;5s" dur="3s" values="0;10" fill="freeze"/></rect></g>');
const css=xml('<style>@keyframes pulse {from{opacity:0}to{opacity:1}} .pulse{animation-name:pulse;animation-duration:4s;animation-iteration-count:infinite}</style><g id="css" class="pulse"><rect width="20" height="20"/></g><g id="still"><text>Still</text></g>');
// Chromium's CSS nesting API exposes an EMPTY cssRules list on CSSStyleRule.
// jsdom lacks that API: model its shape to catch dropping every live selector.
const styleRulePrototype=Object.getPrototypeOf(svgCssRules('rect {fill:red}').rules[0]);
const oldNestedRules=Object.getOwnPropertyDescriptor(styleRulePrototype,'cssRules');
Object.defineProperty(styleRulePrototype,'cssRules',{configurable:true,get(){return [];}});
try {
  const modernCss=parseSmartSvg(css).svg;
  cleanSvgResources(modernCss);
  assert.match(modernCss.querySelector('style').textContent,/\.pulse\s*\{/);
  assert.equal(analyzeSvgTiming(modernCss).cssAnimationCount,1);
} finally {
  if(oldNestedRules)Object.defineProperty(styleRulePrototype,'cssRules',oldNestedRules);
  else delete styleRulePrototype.cssRules;
}
passes.push('Modern CSSStyleRule.cssRules preserves live declarations, keyframes and CSS duration detection');
const gateSource=parseSmartSvg(xml('<g data-mf-layer-visible="true" data-mf-layer-timing=\'{"startTime":0,"endTime":4}\'><rect><animate attributeName="x" dur="4s" repeatCount="indefinite"/></rect></g>')).svg;
gateSource.setAttribute('data-mf-project-duration','4');
gateSource.setAttribute('data-mf-composition-repeat','indefinite');
const ungated=deriveSvgExportTiming(gateSource,gateSource.cloneNode(true));
assert.equal(ungated.querySelector('[data-mf-export-layer-visibility]'),null);
gateSource.querySelector('g').setAttribute('data-mf-layer-timing','{"startTime":1,"endTime":3}');
const gated=deriveSvgExportTiming(gateSource,gateSource.cloneNode(true));
assert.equal(gated.querySelector('[data-mf-export-layer-visibility]').getAttribute('repeatCount'),'indefinite');
assert.equal(gated.querySelector('rect > animate').getAttribute('repeatCount'),'indefinite');
const externalComposition=parseSmartSvg(xml('<svg data-mf-source-clock="true"><rect><animate attributeName="x" dur="3.2s" repeatCount="indefinite"/></rect></svg>')).svg;
assert.match(deriveSvgExportTiming(externalComposition,externalComposition.cloneNode(true)).getAttribute('data-mf-export-warning'),/project boundary/);
passes.push('Standalone composition visibility gates repeat without hiding full-span layers or rewriting authored repeats');
const image=xml('<g id="image"><image width="120" height="80" href="data:image/png;base64,'+'A'.repeat(1450000)+'"/></g>');
const wrapper=xml('<g transform="translate(3 4)" fill="blue"><svg width="120" height="80" viewBox="10 20 120 80"><g id="left"><path d="M0 0h10v10z"/></g><g id="right"><text>Right</text></g></svg></g>');
const reference=await fs.readFile(new URL('../uploads/smai-studio-source-source-animated-1080x1080-en-v001.svg',import.meta.url),'utf8');
const fixtures=[['ordinary',base],['shared resources',shared],['large embedded image',image],['CSS',css],['syncbase',cross],['neutral/nested wrappers',wrapper],['Streaming Studio 1080',reference]];
const count=svg=>[...svg.querySelectorAll('animate,animateTransform,animateMotion,animateColor,set')].length;
const resources=svg=>['linearGradient','radialGradient','mask','filter','clipPath','symbol','image'].map(tag=>svg.querySelectorAll(tag).length);
const keyframes=svg=>([...svg.querySelectorAll('style')].map(n=>n.textContent).join('\n').match(/@(?:-webkit-)?keyframes\b/g)||[]).length;
for (const [name,text] of fixtures) {
  const {svg,width,height}=parseSmartSvg(text), before=count(svg);
  namespaceImportedIds(svg,'fixture-'+name.replace(/\W/g,''));
  const plan=planSmartImport(svg,{mode:'auto'});
  assert.ok(plan.entries.length,name);
  if(name==='ordinary')assert.deepEqual(plan.entries.map((entry,i)=>smartLayerLabel(entry.source,i)),['first','second'],'Authored names survive ID namespacing');
  if(name==='syncbase'){assert.equal(plan.entries.length,1);assert.match(plan.reason,/dependency/);}
  if(name==='ordinary'||name==='shared resources'||name==='neutral/nested wrappers')assert.ok(plan.entries.length>1,name+' should extract');
  const composition=document.createElementNS(NS,'svg');composition.setAttribute('viewBox',`0 0 ${width} ${height}`);
  if (!plan.entries[0].wholeDocument) {
    const resourceDoc=validateLibrarySvg(xml(smartResourceMarkup(svg,plan.entries)));
    const defs=document.createElementNS(NS,'defs');defs.append(...[...resourceDoc.children].map(n=>document.importNode(n,true)));composition.append(defs);
  }
  plan.entries.forEach(entry=>composition.append(document.importNode(entry.el,true)));
  assert.equal(count(composition),before,name+' composition animation count');
  for (const [i,entry] of plan.entries.entries()) {
    const el=composition.children[(plan.entries[0].wholeDocument?0:1)+i];el.id ||= 'fixture-layer-'+i;
    el.setAttribute('transform','translate(1 2)'); // a small editable placement change
    const timing={speed:.2,startTime:0,endTime:30,placementVersion:2,mode:'original'};
    const layer={id:el.id,el,name:name+' '+i,timing,visible:true,animMode:'preserve'};
    const assetSvg=snapshotLayerSvg(composition,layer,{width,height});
    const svgContent=serializeArtwork(assetSvg);validateLibrarySvg(svgContent);
    const originalAnimationCount=count(assetSvg);
    const fixtureDatabase='v96-fixture-'+crypto.randomUUID();
    const fixtureStore=make({databaseName:fixtureDatabase});result(await fixtureStore.loadLocal());
    const created=result(await fixtureStore.create({svgContent,name:layer.name,version:1,animationMetadata:{timing}}));
    const restoredStore=make({databaseName:fixtureDatabase});result(await restoredStore.loadLocal());
    const asset=restoredStore.assets.find(a=>a.id===created.assetId);
    assert.ok(!inspectLibraryAsset(asset).some(s=>s.startsWith('Missing resources')),name);
    const json=verifiedLibraryBackup(await fixtureStore.exportRecords());
    const zip=new JSZip();zip.file('library.json',json);zip.file('asset.svg',svgContent);
    const archive=await JSZip.loadAsync(await zip.generateAsync({type:'uint8array'}));
    assert.equal(await archive.file('asset.svg').async('string'),svgContent);
    const restored=libraryRecords(JSON.parse(await archive.file('library.json').async('string')))[0];
    assert.equal(restored.svgContent,svgContent);assert.equal(restored.animationMetadata.timing.speed,.2);
    let serialized=restored.svgContent;
    for(let cycle=0;cycle<3;cycle++){
      const {svg:reimport}=parseSmartSvg(serialized);
      assert.equal(count(reimport),originalAnimationCount,name+' repeated animation count');
      assert.deepEqual(resources(reimport),resources(assetSvg),name+' repeated resource/image counts');
      assert.equal(keyframes(reimport),keyframes(assetSvg),name+' repeated CSS keyframes');
      assert.equal(JSON.parse(reimport.getAttribute('data-mf-layer-timing')).speed,.2);
      serialized=serializeSmartSvg(reimport);
    }
    if(name==='large embedded image')assert.ok(restored.svgContent.length>1450000);
  }
}
passes.push('7 SVG fixtures: extraction → portable snapshot → IndexedDB → JSON/ZIP → repeated XML reimport; animation/resource references and 1.45 MB image retained');
const {svg:sequence}=parseSmartSvg(cross);
assert.equal(analyzeSvgTiming(sequence).finiteSequenceDuration,8); // second explicit begin at 5s ends at 8s
assert.equal(sourceTimeFor({speed:.2,startTime:0,placementVersion:2},5),1);
assert.throws(()=>validateLibrarySvg('<svg><g></svg>'));
assert.throws(()=>validateLibrarySvg('<g/>'));
assert.ok(inspectLibraryAsset({thumbSvg:base}).includes('Preview only — original SVG unavailable'));
const {svg:original}=parseSmartSvg(base);
assert.equal(planSmartImport(original,{mode:'original'}).entries.length,1);
assert.ok(planSmartImport(original,{mode:'editable'}).entries.length>1);
passes.push('Finite syncbase sequence, 0.2x mapping, invalid XML/root rejection, preview-only diagnosis and explicit import modes');
// Exercise the EXISTING app facade and actual libAddFromLayerId body without
// starting the editor or mocking away its persistence/serialization functions.
const app=await fs.readFile(new URL('../src/app.js',import.meta.url),'utf8');
const adapter=app.slice(app.indexOf("const LS_KEY = 'mf-smil"),app.indexOf('// LIBRARY JSON SAVE/LOAD'));
const transfer=app.slice(app.indexOf('async function libAddFromLayerId('),app.indexOf('\nfunction libRemoveAsset('));
const backups=app.slice(app.indexOf('async function libExportJSON('),app.indexOf('// ── Clear local library'));
const messages=[],uploads=[];
const downloads=[];
let choices=[];
// JSZip in a real browser reads Blob through FileReader. The Node harness uses
// arrayBuffer instead; ZIP contents and production route bodies stay unchanged.
const BrowserZip=function(){return new JSZip();};
BrowserZip.loadAsync=async value=>JSZip.loadAsync(value?.arrayBuffer?await value.arrayBuffer():value);
window.JSZip=BrowserZip;
const cloudCollection={subscribe(){},async upsert(data){uploads.push(data);throw new Error('offline injection');},async update(){throw new Error('offline injection');}};
const editorSvg=validateLibrarySvg(base),editorLayer={id:'first',el:editorSvg.getElementById('first'),name:'Actual app transfer',visible:true,timing:{speed:.2,startTime:0,endTime:10,placementVersion:2},animMode:'preserve'};
const dependencies={
  createLibraryStore,validateLibraryAsset,validateLibrarySvg,verifiedLibraryBackup,libraryRecords,serializeArtwork,snapshotLayerSvg,
  localStorage,room:{async initialize(){},collection(){return cloudCollection;}},
  document:{getElementById(){return {value:''};},createElement(){return {click(){}};}},showToast:m=>messages.push(m),
  URL:{createObjectURL(blob){downloads.push(blob);return 'blob:download';},revokeObjectURL(){}},setTimeout:fn=>fn(),
  libRender(){},libUpdateStoreModeLabel(){},saveUserLibTabs(){},userLibTabs:[],
  layers:[editorLayer],svgDoc:editorSvg,svgWidth:120,svgHeight:80,
  libCatFromRole:()=> 'Groups',libGenerateThumb:()=>'',getProjectName:()=> 'Fixture',
  getLayerSnapshotTime:()=>0,libUpdateCatBar(){},libLinkedFolder:null,libCurrentCat:'All',showConfirm(message,callback,actions){choices=actions;},
  libSelectedIds:new Set(),libRenderCatBar(){},
};
const facade=new Function(...Object.keys(dependencies),adapter+'\n'+transfer+'\n'+backups+'\nreturn {store:LibraryStore,transfer:libAddFromLayerId,create:libCreate,exportJSON:libExportJSON,importJSON:libImportJSON,exportZIP:libExportZIP,importZIP:libImportZIP,get assets(){return libraryAssets;}};')(...Object.values(dependencies));
result(await facade.store.init());
result(await facade.transfer('first'));
assert.equal(uploads.length,0,'Local-only transfer must not upload');
assert.equal(facade.assets.length,1);validateLibrarySvg(facade.assets[0].svgContent);
assert.equal(count(validateLibrarySvg(facade.assets[0].svgContent)),1);
assert.equal((await facade.transfer('first')).pending,true);
await choices[0].action();assert.equal(facade.assets[0].version,2);
const existingId=facade.assets[0].id;
result(await facade.store.local.update(existingId,{_cloudId:'legacy-cloud-id'}));
await facade.transfer('first');await choices[1].action();
assert.equal(facade.assets.length,2);assert.notEqual(facade.assets[1].id,existingId);
assert.equal(facade.assets[1]._cloudId,undefined,'New version must not update its parent cloud record');
assert.equal(facade.assets[1].parentAssetId,existingId);
assert.equal(uploads.length,0);
facade.store.mode='both';
const fallback=result(await facade.create({name:'Cloud unavailable',svgContent:base}));
assert.equal(fallback.cloudUnavailable,true);assert.ok(messages.at(-1).startsWith('⚠ Cloud unavailable — saved locally'));
cloudCollection.upsert=async data=>{uploads.push(data);return data;};
const online=result(await facade.create({name:'Cloud available',svgContent:base}));
assert.equal(online.storage,'local+websim');assert.equal(uploads.at(-1).id,online.assetId);
assert.ok(messages.at(-1).startsWith('✓ Saved to WebSim'));
passes.push('Actual app transfer/facade: serialized SVG saved, local-only sends no upload, offline cloud warns after local commit, cloud success awaited with stable ID (mock service)');
const originalAssets=facade.assets;
result(await facade.exportJSON(originalAssets));
const jsonBackup=downloads.at(-1), uploadCount=uploads.length;
result(await facade.store.local.saveLocal([]));
result(await facade.importJSON(jsonBackup));
assert.deepEqual(facade.assets.map(a=>a.svgContent),originalAssets.map(a=>a.svgContent));
assert.equal(uploads.length,uploadCount,'Restoring a backup must not upload local assets');
result(await facade.exportZIP(facade.assets));
const zipBackup=downloads.at(-1);Object.defineProperty(zipBackup,'name',{value:'library.zip'});
result(await facade.store.local.saveLocal([]));
result(await facade.importZIP(zipBackup));
assert.deepEqual(facade.assets.map(a=>a.svgContent),originalAssets.map(a=>a.svgContent));
assert.ok(messages.some(m=>m.startsWith('✓ Local backup verified')));
passes.push('Actual app JSON/ZIP export → verification → clear test DB → import: full SVGs restored locally without cloud writes (Node Blob adapter)');
console.log(passes.map((s,i)=>`${i+1}. PASS ${s}`).join('\n'));
console.log('NOT TESTED: actual browser reload, playback/rendering, encoders, signed-in WebSim, real quota or filesystem permissions.');

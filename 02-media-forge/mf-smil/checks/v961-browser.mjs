// Isolated real Chromium acceptance runner. Never connects to the preview origin,
// a real WebSim room, or the owner's browser profile.
// Tools outside the project:
// npm install --prefix /tmp/v96-check-tools playwright-core@1.58.2 pngjs@7
// unzip uploads/SMIL-Forge-v96-test-kit.zip -d /tmp/v961-kit
// node checks/v961-browser.mjs [--probe]
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const tools = createRequire((process.env.V96_CHECK_TOOLS || '/tmp/v96-check-tools') + '/runner.cjs');
const {chromium} = tools('playwright-core');
const {PNG} = tools('pngjs');
const root = fileURLToPath(new URL('../', import.meta.url));
const kit = process.env.V961_KIT || '/tmp/v961-kit';
const output = process.env.V961_OUTPUT || '/tmp/v961-browser';
await fs.mkdir(output, {recursive:true});
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webm':'video/webm','.wasm':'application/wasm'};
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {res.writeHead(503, {'Content-Type':'application/json'});res.end('{"error":"Isolated acceptance origin: service unavailable"}');return;}
    const base = url.pathname.startsWith('/__kit/') ? kit : url.pathname.startsWith('/__output/') ? output : root;
    const relative = decodeURIComponent(url.pathname.replace(/^\/__(?:kit|output)\//,'/'));
    const filename = path.resolve(base, '.' + (relative === '/' ? '/index.html' : relative));
    if (!filename.startsWith(path.resolve(base) + path.sep)) throw new Error('Invalid path');
    const bytes = await fs.readFile(filename);
    const headers={'Content-Type':mime[path.extname(filename)] || 'application/octet-stream','Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'credentialless','Accept-Ranges':'bytes'};
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if(range){
      const start=Number(range[1]),end=Math.min(bytes.length-1,range[2]?Number(range[2]):bytes.length-1);
      if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return;}
      res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${bytes.length}`,'Content-Length':end-start+1});
      res.end(bytes.subarray(start,end+1));
    }else{
      res.writeHead(200,{...headers,'Content-Length':bytes.length});
      res.end(bytes);
    }
  } catch {res.writeHead(404);res.end('Not found');}
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report = {browser:browser.version(),origin,started:new Date().toISOString(),imports:[],errors:[],tests:[]};
const contexts = [];
async function context() {
  const ctx = await browser.newContext({viewport:{width:1600,height:1200},acceptDownloads:true});
  contexts.push(ctx);
  // Instrument the existing room API; writes are recorded and cannot leave this
  // disposable context. No platform runtime/account is loaded on this origin.
  await ctx.addInitScript(() => {
    window.__cloudWrites = [];
    window.WebsimSocket = class {
      async initialize() {}
      collection(name) {return {
        subscribe(fn) {fn([]);return () => {};},
        async getList() {return [];},
        async upsert(value) {window.__cloudWrites.push({name,value});throw new Error('Test room: cloud write forbidden');},
        async update(id,value) {window.__cloudWrites.push({name,id,value});throw new Error('Test room: cloud write forbidden');},
        async delete(id) {window.__cloudWrites.push({name,id});throw new Error('Test room: cloud write forbidden');},
      };}
    };
  });
  return ctx;
}
async function editor(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(origin);
  await page.waitForFunction(()=>window.SmilStudio && window.Timeline && document.querySelector('#svg-container > svg'));
  await page.evaluate(()=>window.SmilStudio.ready);
  await page.waitForFunction(()=>document.getElementById('lib-store-mode')?.textContent || document.querySelector('.lib-empty'));
  await page.evaluate(()=>{window.Timeline.pause();document.getElementById('np-overlay')?.classList.add('hidden');});
  return page;
}
async function importFile(page, filename, mode='auto') {
  // For indefinitely repeating external artwork, choose a presentation range
  // explicitly. This is test setup, not an import duration inference rule.
  const authored = await fs.readFile(path.join(kit,filename),'utf8');
  const periods = [...authored.matchAll(/\bdur="([\d.]+)s"/g)].map(m=>Number(m[1]));
  if(!authored.includes('data-mf-project-duration') && periods.length)await page.evaluate(t=>window.setProjectDuration(t),Math.max(...periods));
  await page.evaluate(()=>window.SmilStudio.triggerSmartImport());
  await page.selectOption('#si-import-mode', mode);
  await page.setInputFiles('#si-file-input', path.join(kit,filename));
  await page.waitForFunction(()=>!document.getElementById('si-apply-btn').disabled && document.getElementById('si-apply-btn').style.display !== 'none');
  const summary = await page.locator('#si-summary').textContent();
  const log = await page.locator('#si-log').textContent();
  await page.click('#si-apply-btn');
  await page.evaluate(()=>window.Timeline.pause());
  const data = await page.evaluate(async()=>JSON.parse(await window.saveProjectJSON(true).text()));
  const live=await page.evaluate(()=>{
    const svg=document.querySelector('#svg-container > svg');
    return {cssAnimations:svg.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation).length,
      links:[...svg.querySelectorAll('a')].map(n=>n.getAttribute('href')||n.getAttributeNS('http://www.w3.org/1999/xlink','href')),
      uniqueIds:new Set([...svg.querySelectorAll('[id]')].map(n=>n.id)).size===svg.querySelectorAll('[id]').length};
  });
  if(live.cssAnimations)live.cssDiagnostic=await page.evaluate(async()=>{
    const {svgCssRules,walkCss}=await import('/src/svg-css.js');
    const {analyzeSvgTiming}=await import('/src/smart-svg-duration.js');
    const {cleanSvgResources}=await import('/src/svg-export-cleanup.js');
    const svg=document.querySelector('#svg-container > svg'),copy=svg.cloneNode(true);
    const rules=[];
    for(const style of copy.querySelectorAll('style'))walkCss(svgCssRules(style.textContent).rules,r=>{
      if(r.style?.getPropertyValue('animation') || r.style?.getPropertyValue('animation-name'))rules.push({selector:r.selectorText,name:r.style.getPropertyValue('animation-name'),shorthand:r.style.getPropertyValue('animation'),matches:r.selectorText?copy.querySelectorAll(r.selectorText).length:0});
    });
    const beforeStyles=copy.querySelectorAll('style').length;
    cleanSvgResources(copy);
    return {analysis:analyzeSvgTiming(svg),beforeStyles,styleCount:copy.querySelectorAll('style').length,matchedAnimationRules:rules.filter(r=>r.matches>0).length};
  });
  const result = {file:filename,mode,summary,log,...live,duration:data.settings.projectDuration,layers:data.layers.map(l=>({name:l.name,id:l.id,timing:l.timing,animations:(l.svgContent?.match(/<animate|<set\b/g)||[]).length}))};
  report.imports.push(result);
  console.log(filename,mode,result.duration,result.layers.map(l=>l.name).join(' | '));
  return result;
}
function pixels(a,b) {
  a = PNG.sync.read(a); b = PNG.sync.read(b);
  if (a.width!==b.width || a.height!==b.height) return {sizeMismatch:[a.width,a.height,b.width,b.height]};
  let changed=0,total=0;
  for(let i=0;i<a.data.length;i+=4) {
    let delta=0;
    for(let c=0;c<3;c++) {const d=Math.abs(a.data[i+c]-b.data[i+c]);delta=Math.max(delta,d);total+=d;}
    if(delta>8) changed++;
  }
  return {changedFraction:changed/(a.width*a.height),meanChannelError:total/(a.width*a.height*3)};
}
async function rawPage(ctx, filename) {
  const raw=await ctx.newPage();
  await raw.goto(origin+(filename.startsWith('/__output/')?filename:'/__kit/'+filename));
  await raw.evaluate(()=>{
    const svg=document.documentElement;
    svg.style.width='512px';svg.style.height='512px';svg.style.background='#08111c';
  });
  return raw;
}
async function rawSeek(page,time) {
  await page.evaluate(t=>{
    const root=document.documentElement;
    for(const svg of [root,...root.querySelectorAll('svg')]){svg.pauseAnimations();svg.setCurrentTime(t);}
    for(const animation of root.getAnimations({subtree:true})){animation.pause();animation.currentTime=t*1000;}
  },time);
}
async function picture(page, raw=false) {
  if(!raw)await page.evaluate(()=>{
    const wrap=document.getElementById('canvas-wrap');
    wrap.style.setProperty('width','512px','important');wrap.style.setProperty('height','512px','important');
    document.getElementById('transform-overlay').style.visibility='hidden';
  });
  return page.locator(raw?'svg:root':'#svg-container > svg').screenshot({animations:'allow'});
}
async function capturedPicture(page,time) {
  const captured=await page.evaluate(async t=>{
    const {renderSvgFrame}=await import('/src/svg-frame-render.js');
    const image=await renderSvgFrame(document.querySelector('#svg-container > svg'),t,512,512);
    if(!image)throw new Error('Production frame renderer returned no image');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const c=canvas.getContext('2d');c.fillStyle='#08111c';c.fillRect(0,0,512,512);c.drawImage(image,0,0);
    return canvas.toDataURL();
  },time);
  return Buffer.from(captured.split(',')[1],'base64');
}
async function visuals(ctx,page,file) {
  const raw=await rawPage(ctx,file);
  const periods=await raw.evaluate(()=>[...document.querySelectorAll('[dur]')].map(n=>parseFloat(n.getAttribute('dur'))).filter(Number.isFinite));
  const cycle=Math.max(...periods);
  const times=file.includes('-512')?[0,3,6,8.9]:[0,cycle/3,2*cycle/3,cycle-.1];
  const comparisons=[];
  for(const t of times) {
    await rawSeek(raw,t);
    await page.evaluate(t=>{window.Timeline.pause();window.Timeline.seek(t);},t);
    const original=await picture(raw,true),imported=await picture(page);
    const stem=path.basename(file,'.svg')+'-'+t.toFixed(2);
    await fs.writeFile(path.join(output,stem+'-raw.png'),original);
    await fs.writeFile(path.join(output,stem+'-editor.png'),imported);
    const raster=await capturedPicture(page,t);
    await fs.writeFile(path.join(output,stem+'-captured.png'),raster);
    comparisons.push({time:t,...pixels(original,imported),capture:pixels(imported,raster)});
  }
  report.tests.push({name:'Raw/editor painted pixels',file,cycle,comparisons});
  console.log('Pixels',file,JSON.stringify(comparisons));
  await raw.close();
}
async function standalone(ctx,page,file) {
  const downloading=page.waitForEvent('download');
  page.once('dialog',dialog=>dialog.accept());
  await page.evaluate(()=>window.saveAllSVG());
  const download=await downloading, filename=path.basename(file,'.svg')+'-export.svg';
  await download.saveAs(path.join(output,filename));
  const reopened=await rawPage(ctx,'/__output/'+filename);
  const comparisons=[];
  const duration=await page.evaluate(()=>window.Timeline.duration);
  const times=process.argv.includes('--standalone')?[3,duration+3]:[0,3,6,8.9,duration+3];
  for(const time of times.filter(t=>t<duration || t===duration+3)) {
    await page.evaluate(t=>{window.Timeline.pause();window.Timeline.seek(t);},time>=duration?time%duration:time);
    await rawSeek(reopened,time);
    comparisons.push({time,...pixels(await picture(page),await picture(reopened,true))});
  }
  await reopened.close();
  report.tests.push({name:'Actual standalone SVG download reopened outside editor',file,comparisons});
  console.log('Standalone SVG',file,comparisons);
}
const loopJobs=[];
async function startLoops(ctx,file) {
  const loopPage=await editor(ctx);
  const entry=await importFile(loopPage,file);
  const job=loopPage.evaluate(()=>new Promise(resolve=>{
    let previous=0,wraps=0,samples=0;
    const duration=window.Timeline.duration,start=performance.now();
    const event=()=>{
      const t=window.Timeline.currentTime;samples++;
      if(previous>duration*.75 && t<duration*.25)wraps++;
      previous=t;
      if(wraps>=2)finish();
    };
    const finish=()=>{
      clearTimeout(timer);document.removeEventListener('studio:timeline',event);
      window.Timeline.pause();resolve({duration,wraps,samples,elapsed:(performance.now()-start)/1000});
    };
    const timer=setTimeout(finish,(duration*2+8)*1000);
    window.Timeline.seek(0);document.addEventListener('studio:timeline',event);window.Timeline.play();
  })).then(async result=>{report.tests.push({name:'Actual requestAnimationFrame playback through two composition loops',file,...result});await loopPage.close();assert.equal(result.wraps,2);});
  loopJobs.push(job);
  console.log('Playing loops',file,entry.duration);
}
async function disk(page,store='assets') {
  return page.evaluate(store=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('mf-smil-studio-library-v96',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction(store),req=tx.objectStore(store).getAll();
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      tx.oncomplete=()=>db.close();
    };
  }),store);
}
async function savedWhen(page,predicate) {
  for(let attempt=0;attempt<100;attempt++) {
    const assets=await disk(page),found=predicate(assets);
    if(found)return found;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw new Error('Expected committed IndexedDB revision was not saved: '+await page.locator('#toast').textContent());
}
const transfers=[];
async function transfer(page,entry,name) {
  const layer=entry.layers.find(l=>l.name===name);
  if(!layer)throw new Error('Acceptance fixture missing layer '+name);
  const before=await disk(page);
  await page.locator(`.pt-item-wrap[data-id="${layer.id}"] .ptb-lib`).click();
  await page.waitForFunction(n=>document.querySelectorAll('.lib-asset-card').length>n,before.length);
  const saved=await savedWhen(page,assets=>assets.find(a=>a.sourceLayerId===layer.id));
  if(!saved?.svgContent)throw new Error('Missing persisted original for '+name);
  const diagnostic=await page.evaluate(async asset=>{
    const {inspectLibraryAsset}=await import('/src/library-integrity.js');
    const doc=new DOMParser().parseFromString(asset.svgContent,'image/svg+xml');
    return {issues:inspectLibraryAsset(asset),animations:doc.querySelectorAll('animate,animateTransform,animateMotion,set').length,
      gradients:doc.querySelectorAll('linearGradient,radialGradient').length,clipPaths:doc.querySelectorAll('clipPath').length,
      imageBytes:[...doc.querySelectorAll('image')].map(n=>(n.getAttribute('href')||n.getAttributeNS('http://www.w3.org/1999/xlink','href')||'').length)};
  },saved);
  await page.evaluate(id=>{
    window.Timeline.pause();window.Timeline.seek(3);
    const style=document.createElement('style');style.id='acceptance-isolation';
    style.textContent=`#svg-container [data-mf-layer-timing]:not([id="${id}"]) {display:none!important}`;
    document.head.append(style);
  },layer.id);
  const painted=[];
  for(const time of [3,8.9]){
    await page.evaluate(t=>window.Timeline.seek(t),time);
    painted.push({time,bytes:await picture(page)});
  }
  await fs.writeFile(path.join(output,name.replace(/\W/g,'-')+'-source.png'),painted[1].bytes);
  await page.evaluate(()=>document.getElementById('acceptance-isolation').remove());
  transfers.push({asset:saved,painted,diagnostic});
  if(diagnostic.animations)assert.ok(pixels(painted[0].bytes,painted[1].bytes).changedFraction>0,'Animated source must actually paint differently at the sampled times');
  report.tests.push({name:'Layer → Library disk original',layer:name,id:saved.id,bytes:saved.svgContent.length,diagnostic});
  console.log('Library saved',name,saved.svgContent.length,JSON.stringify(diagnostic));
}
async function blank(page) {
  await page.evaluate(()=>window.SmilStudio.showNewProjectDialog());
  await page.click('.np-card[data-id="blank"]');
  await page.click('#np-create-btn');
  await page.evaluate(()=>window.Timeline.pause());
}
async function restoreTransfers(ctx,oldPage) {
  await oldPage.close();
  const page=await editor(ctx);
  for(const {asset,painted,diagnostic} of transfers) {
    const saved=(await disk(page)).find(a=>a.id===asset.id);
    if(saved.svgContent!==asset.svgContent)throw new Error('Disk original changed after close/reopen');
    await blank(page);
    await page.locator(`.lib-asset-card[data-id="${asset.id}"]`).dragTo(page.locator('#layer-list'));
    await page.waitForFunction(()=>document.querySelectorAll('.pt-item-wrap').length===1);
    if(await page.locator('#confirm-modal:not(.hidden)').count())await page.getByRole('button',{name:'Extend and restore',exact:true}).click();
    const comparison=[];
    for(const sample of painted){
      await page.evaluate(t=>{window.Timeline.pause();window.Timeline.seek(t);},sample.time);
      const restored=await picture(page);
      comparison.push({time:sample.time,...pixels(sample.bytes,restored)});
      assert.deepEqual(pixels(sample.bytes,restored),{changedFraction:0,meanChannelError:0},'Portable Library layer must paint identically after reopening');
      await fs.writeFile(path.join(output,asset.name.replace(/\W/g,'-')+'-'+sample.time+'-restored.png'),restored);
    }
    const data=await page.evaluate(async()=>JSON.parse(await window.saveProjectJSON(true).text()));
    const restoredSvg=data.layers[0].svgContent || data.layers[0].svg;
    report.tests.push({name:'Close/reopen → blank → drag Library to tree (painted pixels)',layer:asset.name,comparison,
      restoredBytes:restoredSvg?.length,diagnostic});
    console.log('Library restored',asset.name,comparison);
  }
  return page;
}
async function revisions(page,layerId) {
  const original=(await disk(page)).find(a=>a.sourceLayerId===layerId);
  await page.locator(`.pt-item-wrap[data-id="${layerId}"] .ptb-edit`).click();
  await page.locator(`.pt-item-wrap[data-id="${layerId}"] .pt-name`).dblclick();
  await page.locator('.layer-name-input').fill(original.name+' edited');
  await page.locator('.layer-name-input').press('Enter');
  const send=()=>page.locator(`.pt-item-wrap[data-id="${layerId}"] .ptb-lib`).click();
  await send();
  await page.getByRole('button',{name:'↑ Update Asset',exact:true}).click();
  await page.waitForFunction(id=>document.querySelector(`.lib-asset-card[data-id="${id}"]`)?.title.includes('edited'),original.id);
  // Wait for the explicit completed save notice, not just a dirty in-memory card.
  await page.waitForFunction(()=>document.getElementById('toast').textContent==='✓ Saved locally');
  const updated=await savedWhen(page,assets=>assets.find(a=>a.id===original.id && a.version===original.version+1));
  assert.equal(updated.version,original.version+1);
  const history=await disk(page,'history');
  assert.ok(history.some(r=>r.asset.svgContent===original.svgContent && r.assetId===original.id));
  const count=(await disk(page)).length;
  await send();
  await page.getByRole('button',{name:'＋ Save as New Version',exact:true}).click();
  await page.waitForFunction(n=>document.querySelectorAll('.lib-asset-card').length>n,count);
  await page.waitForFunction(()=>document.getElementById('toast').textContent==='✓ Saved locally');
  const next=await savedWhen(page,assets=>assets.find(a=>a.parentAssetId===original.id));
  assert.ok(next && next.id!==original.id);
  report.tests.push({name:'UI update and separate version; previous disk original recoverable',id:original.id,version:updated.version,newId:next.id,history:history.length});
  const item=transfers.find(t=>t.asset.id===original.id);
  if(item)item.asset=updated;
}
async function persistenceCases(ctx,page) {
  // Verify actual generated downloads and actual UI restore in clean profiles.
  const before=await disk(page);
  for(const format of ['JSON','ZIP']) {
    const downloadPromise=page.waitForEvent('download');
    await page.evaluate(format=>window.SmilStudio['libExport'+format](),format);
    const download=await downloadPromise;
    const filename=path.join(output,download.suggestedFilename());
    await download.saveAs(filename);
    const clean=await context(), restored=await editor(clean);
    await restored.setInputFiles(format==='JSON'?'#lib-json-input':'#lib-zip-input',filename);
    await restored.waitForFunction(n=>document.querySelectorAll('.lib-asset-card').length===n,before.length);
    await restored.waitForFunction(()=>/Saved locally|ZIP imported/.test(document.getElementById('toast').textContent));
    const after=await savedWhen(restored,assets=>assets.length===before.length && assets);
    for(const asset of before) {
      const match=after.find(a=>a.id===asset.id);
      assert.equal(match.svgContent,asset.svgContent);
      assert.equal(match.version,asset.version);
      assert.deepEqual(match.animationMetadata,asset.animationMetadata);
    }
    assert.ok(after.some(a=>a.versionHistory?.length),'Previous versions survive the backup');
    report.tests.push({name:format+' actual download → clean-profile UI restore',assets:after.length,bytes:(await fs.stat(filename)).size});
    await restored.close();
  }
  const target=before[0];
  await page.evaluate(()=>{
    window.__originalPut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='assets')throw new DOMException('Acceptance test simulated write failure','QuotaExceededError');
      return window.__originalPut.apply(this,args);
    };
  });
  await page.locator(`.lib-asset-card[data-id="${target.id}"] .lib-act-btn`).first().click({force:true});
  await page.waitForFunction(()=>document.getElementById('toast').textContent.startsWith('✕ Save failed'));
  const notice=await page.locator('#toast').textContent();
  const dirty=await page.locator('#lib-store-mode').textContent();
  assert.match(dirty,/Unsaved changes/);
  assert.deepEqual(await disk(page),before);
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.__originalPut;delete window.__originalPut;});
  report.tests.push({name:'Simulated QuotaExceededError in real IndexedDB write path (not real quota exhaustion)',notice,dirty,previousDiskDataUnchanged:true});
  const retried=await page.evaluate(()=>window.SmilStudio.saveLibraryLocal());
  assert.equal(retried.success,true);
  await ctx.setOffline(true);
  const offlineSave=await page.evaluate(()=>window.SmilStudio.saveLibraryLocal());
  assert.equal(offlineSave.success,true);
  await ctx.setOffline(false);
  await page.reload();await page.waitForFunction(()=>window.SmilStudio && document.querySelectorAll('.lib-asset-card').length);
  assert.equal((await disk(page)).length,before.length);
  assert.equal(await page.evaluate(()=>window.__cloudWrites.length),0);
  report.tests.push({name:'Dirty retry, offline save, actual browser reload and Local-only cloud-write guard',assets:before.length,offlineSave,cloudWrites:0});
}
async function shortWebM(ctx,page) {
  await importFile(page,'references/W2-Player-Widget-512.smil.svg');
  await page.evaluate(()=>{
    window.Timeline.pause();window.setProjectDuration(2);
    document.querySelector('#svg-container > svg').setAttribute('data-mf-fps','12');
  });
  const baseline=[];
  for(const time of [.5,1.5]){
    await page.evaluate(t=>window.Timeline.seek(t),time);
    const bytes=await picture(page),captured=await capturedPicture(page,time);
    await fs.writeFile(path.join(output,'short-'+time+'-preview.png'),bytes);
    await fs.writeFile(path.join(output,'short-'+time+'-captured.png'),captured);
    baseline.push({time,bytes,captured});
  }
  if(process.env.V961_MEDIA)await fs.copyFile(process.env.V961_MEDIA,path.join(output,'short.webm'));
  else {
  page.on('dialog',dialog=>dialog.accept());
  const downloading=page.waitForEvent('download',{timeout:90000});
  await page.evaluate(()=>{window.__acceptanceExport=window.exportWebM();});
  let download;
  try {download=await downloading;}
  catch(error) {
    const status=await page.locator('#webm-status').textContent();
    await page.evaluate(async()=>{const {cancelExport}=await import('/src/export-activity.js');cancelExport?.();});
    report.tests.push({name:'Short direct WebM export',success:false,error:error.message,status});
    return;
  }
  await download.saveAs(path.join(output,'short.webm'));
  }
  const outside=await ctx.newPage();await outside.goto(origin+'/__output/short.webm');
  await outside.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
  const metadata=await outside.evaluate(()=>{
    const v=document.querySelector('video');v.pause();
    return {duration:v.duration,width:v.videoWidth,height:v.videoHeight};
  });
  const comparisons=[];
  for(const sample of baseline) {
    const url=await outside.evaluate(async time=>{
      const v=document.querySelector('video');v.pause();
      if(Math.abs(v.currentTime-time)>.00001)await new Promise((resolve,reject)=>{
        let callback;const observed=[];
        const timer=setTimeout(()=>{if(callback!==undefined)v.cancelVideoFrameCallback(callback);reject(new Error('Outside-player decoded frame timed out: '+JSON.stringify({time,currentTime:v.currentTime,observed})));},10000);
        const frame=(now,metadata)=>{
          observed.push(metadata.mediaTime);
          if(Math.abs(metadata.mediaTime-time)<.002){clearTimeout(timer);resolve();}
          else callback=v.requestVideoFrameCallback(frame);
        };
        callback=v.requestVideoFrameCallback(frame);
        v.currentTime=time;
      });
      const c=document.createElement('canvas');c.width=c.height=512;const draw=c.getContext('2d');
      draw.fillStyle='#08111c';draw.fillRect(0,0,512,512);draw.drawImage(v,0,0,512,512);
      return c.toDataURL();
    },sample.time);
    const rendered=Buffer.from(url.split(',')[1],'base64');
    await fs.writeFile(path.join(output,'short-'+sample.time+'.png'),rendered);
    comparisons.push({time:sample.time,...pixels(sample.bytes,rendered),capture:pixels(sample.bytes,sample.captured),encoding:pixels(sample.captured,rendered)});
  }
  await outside.close();
  report.tests.push({name:'Short direct WebM download reopened in browser outside editor',success:true,bytes:(await fs.stat(path.join(output,'short.webm'))).size,metadata,comparisons});
  console.log('WebM',metadata,comparisons);
}
try {
  const ctx = await context(); let page = await editor(ctx);
  const counts = JSON.parse(await fs.readFile(path.join(kit,'source-counts.json')));
  for (const file of Object.keys(counts)) {
    if(process.env.V961_FILE && !file.includes(process.env.V961_FILE))continue;
    if(process.argv.includes('--loops-only')){
      if(file.startsWith('references/'))await startLoops(ctx,file);
      continue;
    }
    const entry=await importFile(page,file);
    if(!process.argv.includes('--storage'))await visuals(ctx,page,file);
    if((!process.argv.includes('--storage') || process.argv.includes('--standalone')) && file.startsWith('references/'))await standalone(ctx,page,file);
    if(!process.argv.includes('--no-storage-cases')){
      if(file==='references/W2-Player-Widget-512.smil.svg')await transfer(page,entry,'Rotating ring');
      if(file==='references/W2-Player-Widget-512.smil.svg')await revisions(page,entry.layers.find(l=>l.name==='Rotating ring').id);
      if(file==='references/W3-TetrAIs-512.smil.svg')for(const name of ['TetrAIs original banner','Blue L'])await transfer(page,entry,name);
    }
    if (!process.argv.includes('--probe')) for (const mode of ['editable','original']) {
      // A new page avoids importing an in-memory edited package in place of the
      // unchanged uploaded reference when comparing modes.
      const comparison = await editor(ctx);
      await importFile(comparison,file,mode);
      await comparison.close();
    }
  }
  if(transfers.length){
    page=await restoreTransfers(ctx,page);
    await persistenceCases(ctx,page);
  }
  if(process.argv.includes('--media') || !process.argv.includes('--storage') && !process.argv.includes('--probe') && !process.argv.includes('--loops-only'))await shortWebM(ctx,page);
  if(!process.argv.includes('--storage') && !process.argv.includes('--probe') && !process.argv.includes('--loops-only')){
    for(const file of Object.keys(counts).filter(f=>f.startsWith('references/')))await startLoops(ctx,file);
    await Promise.all(loopJobs);
  }
  if(process.argv.includes('--loops-only'))await Promise.all(loopJobs);
  report.cloudWrites = await page.evaluate(()=>window.__cloudWrites.length);
} catch (error) {
  report.failure = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  for (const ctx of contexts) await ctx.close();
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
  console.log('Report:',path.join(output,'report.json'));
}

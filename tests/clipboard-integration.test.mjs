import test from 'node:test';

import assert from 'node:assert/strict';

import vm from 'node:vm';

import {existsSync, readFileSync, mkdtempSync,writeFileSync,rmSync} from 'node:fs';

import {join,resolve} from 'node:path';

import {tmpdir} from 'node:os';

import {createHash} from 'node:crypto';

import {spawnSync} from 'node:child_process';

import {bindApiSettingsPopupClose} from '../src/portal-settings-popup.js';

const root=resolve(import.meta.dirname,'..');
const widgetsSource=resolve(process.env.PORTAL_WIDGETS_SOURCE || join(root,'../../widgets'));
const builderOptions={skip: existsSync(join(widgetsSource,'release-profiles/w1.json')) ? false : 'Set PORTAL_WIDGETS_SOURCE to the Widgets source checkout'};

const read=path=>readFileSync(join(root,path),'utf8');

const runtime=read('src/clipboard-portal.js');
const portalApiRuntime=read('lib/portal-api-settings.js');

function context(parent){

 const assigned=[],notice={hidden:true,textContent:''};

 const location={origin:'http://127.0.0.1:8080',assign:path=>assigned.push(path)};

 const window={SmartNav:{},location};window.parent=parent||window;

 const document={getElementById:()=>notice,addEventListener(){}};

 vm.runInNewContext(portalApiRuntime+'\n'+runtime,{window,location,document,URL});

 return {window,assigned,notice};

}

test('embedded Settings reuses the parent popup without navigating or changing Clipboard state',()=>{

 let opens=0;const draft={value:'unsaved draft'};

 const c=context({location:{origin:'http://127.0.0.1:8080'},openAPISettingsWidget(){opens++;}});

 assert.equal(c.window.PortalClipboard.openApp('api'),true);assert.equal(opens,1);assert.deepEqual(c.assigned,[]);assert.equal(draft.value,'unsaved draft');

});

test('standalone or cross-origin hosts navigate only to the sibling settings route',()=>{

 for(const parent of [null,{location:{origin:'https://other.invalid'},openAPISettingsWidget(){throw Error('must not call');}},{get location(){throw Error('cross-origin');}}]){

  const c=context(parent);c.window.PortalClipboard.openSettings();assert.deepEqual(c.assigned,['/00-api-settings/']);

 }

});

test('excluded apps refuse navigation rather than loading private entrypoints',()=>{

 const c=context();for(const id of ['code','iceoff','3d'])assert.equal(c.window.PortalClipboard.openApp(id),false);

 assert.deepEqual(c.assigned,[]);assert.equal(c.notice.hidden,false);

});

function popupContext(){

 const listeners=new Set(),source={};let closes=0;

 const host={location:{origin:'http://127.0.0.1:8080',href:'http://127.0.0.1:8080/'},addEventListener:(_,fn)=>listeners.add(fn),removeEventListener:(_,fn)=>listeners.delete(fn)};

 const frame={src:'http://127.0.0.1:8080/00-api-settings/',contentWindow:source};

 const popup={element:{querySelector:()=>frame},close(){closes++;}};

 const emit=patch=>{for(const fn of listeners)fn({origin:host.location.origin,source,data:{type:'smart-widget',action:'api-settings-back'},...patch});};

 return {host,popup,emit,frame,get closes(){return closes;},listeners};

}

test('popup close rejects wrong origin, wrong source, unrelated actions and wrong routes',()=>{

 const c=popupContext();bindApiSettingsPopupClose(c.popup,c.host);

 c.emit({origin:'https://evil.invalid'});c.emit({source:{}});c.emit({data:{type:'smart-widget',action:'settings-saved'}});

 c.frame.src='http://127.0.0.1:8080/W1-widgets/clipboard/';c.emit({});assert.equal(c.closes,0);

 c.frame.src='http://127.0.0.1:8080/00-api-settings/';c.emit({});assert.equal(c.closes,1);assert.equal(c.listeners.size,0);

});

test('popup X cleanup removes its message listener',()=>{

 const c=popupContext();const cleanup=bindApiSettingsPopupClose(c.popup,c.host);cleanup();c.emit({});assert.equal(c.closes,0);

});

test('public artifact contains only reviewed files and matching hashes, without private credentials or tools',()=>{

 const manifest=JSON.parse(read('W1-widgets/clipboard/public-files.json'));assert.deepEqual(manifest.apps,['clipboard','svg-editor']);assert.equal(manifest.apiSettings,'/00-api-settings/');

 for(const row of manifest.files){

  assert.doesNotMatch(row.path,/(^|\/)(api|node_modules|tools|docs|\.docs|\.git|\.vercel)(\/|$)|^api-settings\/|library-metadata\.json|cloudinary-assets\.json/);

  const data=readFileSync(join(root,'W1-widgets/clipboard',row.path));assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256,row.path);

  if(/\.(js|html|json)$/.test(row.path))assert.doesNotMatch(data.toString(),/https:\/\/api\.caddeltai\.com|https:\/\/api-caddeltai\.vercel\.app|discord\.com\/api\/webhooks\/|sk-[A-Za-z0-9_-]{20,}/,row.path);

 }

});

test('public policy allows personal provider and Ollama requests but blocks managed proxies using mocks only',async()=>{

 const calls=[],store=new Map();class Storage{getItem(k){return store.get(k)||null;}setItem(k,v){store.set(k,v);}removeItem(k){store.delete(k);}}

 const window={Storage,localStorage:new Storage(),sessionStorage:new Storage(),location:{origin:'http://127.0.0.1:8080',href:'http://127.0.0.1:8080/W1-widgets/clipboard/'},fetch:async(url)=>{calls.push(url);return {ok:true,json:async()=>({mock:true})};},document:{documentElement:{setAttribute(){}}}};

 vm.runInNewContext(read('00-api-settings/src/restricted-edition-policy.js'),{window,URL,console});

 await window.fetch('http://127.0.0.1:11434/api/tags');await window.fetch('https://api.openai.com/v1/chat/completions');

 await assert.rejects(window.fetch('/api/openai-chat'),{code:'RESTRICTED_EDITION_MANAGED_SERVICE_BLOCKED'});

 assert.equal(calls.length,2);

 const clean=window.SMART_API_SETTINGS_EDITION.sanitizeSettings({providerMode:'proxy',smrtProxyToken:'dummy-private-token',paidTextApiKey:'dummy-personal-key',ollamaModel:'exact:tag'});

 assert.equal(clean.providerMode,'byok');assert.equal(clean.paidTextApiKey,'dummy-personal-key');assert.equal(clean.ollamaModel,'exact:tag');assert.equal('smrtProxyToken' in clean,false);

});

test('generated bridge exposes personal settings and refuses managed-proxy execution or sessions',()=>{

 const store=()=>{const map=new Map();return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};

 const localStorage=store(),sessionStorage=store(),listeners={};

 localStorage.setItem('smdeltartApiSettings',JSON.stringify({paidTextApiKey:'dummy-personal-key',ollamaModel:'exact:tag',providerMode:'proxy',smrtProxyToken:'dummy-private-token'}));

 const source={},frame={src:'http://127.0.0.1:8080/00-api-settings/',contentWindow:source,getAttribute(){return this.src;}};

 const window={localStorage,sessionStorage,location:{origin:'http://127.0.0.1:8080',href:'http://127.0.0.1:8080/W1-widgets/clipboard/',pathname:'/W1-widgets/clipboard/',protocol:'http:'},document:{querySelectorAll:()=>[frame]},addEventListener:(name,fn)=>listeners[name]=fn,dispatchEvent(){},SMART_API_SETTINGS_EDITION:{sanitizeSettings(value){const {smrtProxyToken,proxyBaseUrl,...safe}=value;return {...safe,providerMode:'byok'};}}};

 const context={window,localStorage,sessionStorage,URL,console,CustomEvent:class {constructor(type,options){this.type=type;Object.assign(this,options);}}};

 vm.runInNewContext(read('lib/smart-api-settings-bridge.js'),context);

 const api=window.SmartApiSettingsBridge;

 assert.equal(api.getProviderMode({providerMode:'proxy'}),'byok');

 assert.equal(api.getSettings().paidTextApiKey,'dummy-personal-key');assert.equal(api.getSettings().ollamaModel,'exact:tag');assert.equal('smrtProxyToken' in api.getSettings(),false);

 listeners.message({origin:window.location.origin,source,data:{type:'smart-widget',action:'proxy-session',data:{smrtProxyToken:'dummy-private-token-long-enough'}}});

 assert.equal(sessionStorage.getItem('cadAiApiSettings'),null);assert.throws(()=>api.proxyUrl('/api/openai-chat'),/unavailable/);
 listeners.message({origin:window.location.origin,source:{},data:{type:'smart-widget',action:'settings-saved',data:{paidTextApiKey:'spoofed-key'}}});
 assert.equal(api.getSettings().paidTextApiKey,'dummy-personal-key');
 listeners.message({origin:'https://other.invalid',source,data:{type:'smart-widget',action:'settings-saved',data:{paidTextApiKey:'spoofed-key'}}});
 assert.equal(api.getSettings().paidTextApiKey,'dummy-personal-key');
 listeners.message({origin:window.location.origin,source,data:{type:'smart-widget',action:'settings-saved',data:{paidTextApiKey:'dummy-updated-key',ollamaModel:'exact-updated:tag'}}});
 assert.equal(api.getSettings().paidTextApiKey,'dummy-updated-key');assert.equal(api.getSettings().ollamaModel,'exact-updated:tag');


});

test('Portal routes use Clipboard and the one root settings page; redirect keeps query and hash',()=>{

 const registry=JSON.parse(read('config/smart-collection-linked-data.json'));

 assert.equal(registry.find(row=>row.id==='w1-clipboard-manager')['widget-path'],'/W1-widgets/clipboard/');

 assert.match(read('W1-widgets/index.html'),/href="\/W1-widgets\/clipboard\/"/);

 assert.doesNotMatch(read('00-api-settings/index.html'),/libs\/smart-popup-library/);

 const routes=JSON.parse(read('vercel.json')).redirects;
 assert.ok(routes.some(r=>r.source==='/widgets/api-settings.html' && r.destination==='/00-api-settings'));
 let result;
 const location={href:'http://127.0.0.1:8080/W1-widgets/?app=api&embed=true&source=w1#ollama',replace:url=>result=String(url)};
 const script=read('W1-widgets/index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
 vm.runInNewContext(script,{URL,location});
 assert.equal(result,'http://127.0.0.1:8080/00-api-settings/?embed=true&source=w1#ollama');

});

test('builder refuses an overlapping generated edit without replacing it',builderOptions,()=>{

 const dest=mkdtempSync(join(tmpdir(),'portal-clipboard-test-'));

 const run=()=>spawnSync(process.execPath,[join(root,'tools/build-clipboard.mjs'),'--source',widgetsSource,'--dest',dest,'--apply'],{encoding:'utf8',timeout:30000});

 try{

  const first=run();assert.equal(first.status,0,first.error?.message || first.stderr || 'Builder did not run');

  const file=join(dest,'index.html');writeFileSync(file,'another session is editing');

  const second=run();assert.notEqual(second.status,0);assert.match(second.stderr,/OVERLAPPING EDIT/);assert.equal(readFileSync(file,'utf8'),'another session is editing');

 }finally{rmSync(dest,{recursive:true,force:true});}

});


test('nested SVG Settings finds the same-origin Portal host without navigating either child',()=>{
 let opens=0;const top={location:{origin:'http://127.0.0.1:8080'},openAPISettingsWidget(){opens++;}};
 const mid={location:top.location,parent:top};const c=context(mid);c.window.PortalClipboard.openSettings();
 assert.equal(opens,1);assert.deepEqual(c.assigned,[]);
});
test('SVG Back closes its own parent overlay, or navigates to Clipboard when standalone',()=>{
 const direct=context();direct.window.location.pathname='/W1-widgets/clipboard/smart-svg-editor.html';direct.window.SmartNav.goBack();assert.deepEqual(direct.assigned,['/W1-widgets/clipboard/']);
 let closed=0,c;const parent={location:{origin:'http://127.0.0.1:8080'},PortalClipboard:{isSvgEditorSource:source=>source===c.window,closeSvgEditor(){closed++;}}};
 c=context(parent);c.window.location.pathname='/W1-widgets/clipboard/smart-svg-editor.html';c.window.SmartNav.goBack();assert.equal(closed,1);assert.deepEqual(c.assigned,[]);
});
test('SVG handoff mounts once, validates its close source, and preserves the Clipboard document',()=>{
 const listeners={},nodes=[],draft={value:'unsaved Clipboard draft'},location={origin:'http://127.0.0.1:8080',pathname:'/W1-widgets/clipboard/',href:'http://127.0.0.1:8080/W1-widgets/clipboard/'};
 const document={body:{appendChild:node=>nodes.push(node)},addEventListener(){},getElementById(){return null;},createElement(tag){return {tag,style:{},contentWindow:tag==='iframe'?{}:null,children:[],setAttribute(){},addEventListener(){},append(...children){this.children.push(...children);},remove(){nodes.splice(nodes.indexOf(this),1);}};}};
 const window={SmartNav:{},location,addEventListener:(type,fn)=>listeners[type]=fn};window.parent=window;
 vm.runInNewContext(portalApiRuntime+'\n'+runtime,{window,document,location,URL});
 window.PortalClipboard.openApp('svg');window.PortalClipboard.openApp('svg');assert.equal(nodes.length,1);
 const frame=nodes[0].children.find(node=>node.tag==='iframe');assert.equal(frame.src,'/W1-widgets/clipboard/smart-svg-editor.html?embed=true');assert.match(frame.allow,/clipboard-write/);
 listeners.message({origin:location.origin,source:{},data:{type:'CLOSE_EDITOR'}});assert.equal(nodes.length,1);
 listeners.message({origin:'https://other.invalid',source:frame.contentWindow,data:{type:'CLOSE_EDITOR'}});assert.equal(nodes.length,1);
 listeners.message({origin:location.origin,source:frame.contentWindow,data:{type:'CLOSE_EDITOR'}});assert.equal(nodes.length,0);assert.equal(draft.value,'unsaved Clipboard draft');
});

test('all W1 consumers load the same public Portal adapter and opener',()=>{
 const canonical=read('lib/smart-api-settings-bridge.js');
 assert.equal(canonical,read('W1-widgets/clipboard/shared/smart-api-settings-bridge.js'));
 for(const path of ['W1-widgets/clipboard/index.html','W1-widgets/clipboard/smart-svg-editor.html']) {
  assert.match(read(path),/src="\/lib\/smart-api-settings-bridge\.js/);
  assert.match(read(path),/src="\/lib\/portal-api-settings\.js/);
 }
 assert.equal(canonical.includes('PortalClipboard'),false);
 const manifest=JSON.parse(read('W1-widgets/clipboard/public-files.json'));
 assert.equal(createHash('sha256').update(canonical).digest('hex'),manifest.sharedSettingsBridge.sha256);
});
test('a future app can open public settings without the Clipboard runtime',()=>{
 const location={origin:'http://127.0.0.1:8080',assign:path=>location.last=path};const window={location};window.parent=window;
 vm.runInNewContext(portalApiRuntime,{window});window.PortalApiSettings.open();assert.equal(location.last,'/00-api-settings/');assert.equal('PortalClipboard' in window,false);
});

test('builder preserves an overlapping edit to the canonical shared adapter',builderOptions,()=>{
 const dest=mkdtempSync(join(tmpdir(),'portal-shared-adapter-test-'));
 const run=()=>spawnSync(process.execPath,[join(root,'tools/build-clipboard.mjs'),'--source',widgetsSource,'--dest',dest,'--apply'],{encoding:'utf8',timeout:30000});
 try{
  const first=run();assert.equal(first.status,0,first.error?.message || first.stderr || 'Builder did not run');
  const file=join(dest,'portal-lib-smart-api-settings-bridge.js');writeFileSync(file,'another session shared settings work');
  const second=run();assert.notEqual(second.status,0);assert.match(second.stderr,/OVERLAPPING EDIT: shared Portal API adapter/);assert.equal(readFileSync(file,'utf8'),'another session shared settings work');
 }finally{rmSync(dest,{recursive:true,force:true});}
});

test("the Widgets hub links all present apps to their registered local entry pages", () => {
  const page = read('W1-widgets/index.html');
  const registry = JSON.parse(read('config/smart-collection-linked-data.json'));
  for (const [id, field] of [
    ['w1-clipboard-manager', 'widget-path'],
    ['w1-smart-svg-editor', 'widget-path'],
    ['Media-Player', 'widget-path'],
    ['tetrAIs-3d', 'widget-path'],
  ]) {
    const path = registry.find(row => row.id === id)?.[field];
    assert.ok(path?.startsWith('/'), id);
    assert.ok(page.includes(`href="${path}"`), path);
    assert.ok(existsSync(join(root, path.slice(1), path.endsWith('/') ? 'index.html' : '')), path);
  }
  // This tutorial snapshot omits the full Studio and Media Forge app folders.
  const studio = registry.find(row => row.id === "01-streaming-studio");
  const media = registry.find(row => row.id === "02-media-forge");
  assert.equal(studio.websim, "");
  assert.equal(media.websim, "");
  assert.ok(page.includes(`href="${studio.github}"`));
  assert.ok(page.includes('href="/W2-player-widget/tutorials.html?wheel=Wheel_1-2"'));
  assert.ok(existsSync(join(root,"W2-player-widget/tutorials.html")));
  assert.ok(page.includes('href="/00-api-settings/"'));
  assert.ok(read('index.html').includes('id="portal-settings-key"'));
  assert.ok(read('index.html').includes('id="portal-debug-toggle"'));
  assert.doesNotMatch(read('index.html'), /portal-widgets-link/);
  assert.equal(registry.find(row => row.id === 'w1-clipboard-manager')['widget-panel'], 'Right_info_panel1');
  assert.equal(registry.find(row => row.id === 'Media-Player')['widget-panel'], 'Right_info_panel1');
  assert.equal(registry.find(row => row.id === 'tetrAIs-3d')['widget-panel'], 'Right_Perpendicular_modal_panel1');
});

test("Smart SVG Editor Back works with the Vercel clean URL", () => {
  const c = context();
  c.window.location.pathname = '/W1-widgets/clipboard/smart-svg-editor';
  c.window.SmartNav.goBack();
  assert.deepEqual(c.assigned, ['/W1-widgets/clipboard/']);
});

test('embedded Clipboard and SVG Editor enter and leave through the Portal scene host', () => {
  let openedFrom;
  let closedFrom;
  const host = {
    location: { origin: 'http://127.0.0.1:8080' },
    openPortalSvgEditor(source) { openedFrom = source; return true; },
    closePortalSvgEditor(source) { closedFrom = source; return true; },
  };
  const clipboard = context(host);
  clipboard.window.location.pathname = '/W1-widgets/clipboard/';
  assert.equal(clipboard.window.PortalClipboard.openApp('svg'), true);
  assert.equal(openedFrom, clipboard.window);
  assert.deepEqual(clipboard.assigned, []);
  const svg = context(host);
  svg.window.location.pathname = '/W1-widgets/clipboard/smart-svg-editor';
  svg.window.SmartNav.goBack();
  assert.equal(closedFrom, svg.window);
  assert.deepEqual(svg.assigned, []);
});

test('Cloudinary launch preserves the active Clipboard in the same scene panel', () => {
  let opened;
  const host = {
    location: { origin: 'http://127.0.0.1:8080' },
    openPortalCloudinaryManager(source, search) { opened = { source, search }; return true; },
  };
  const clipboard = context(host);
  clipboard.window.location.href = 'http://127.0.0.1:8080/W1-widgets/clipboard/';
  assert.equal(clipboard.window.SmartNav.navigateTo('cloudinary-manager.html?tab=upload'), true);
  assert.equal(opened.source, clipboard.window);
  assert.equal(opened.search, '?tab=upload');
  assert.deepEqual(clipboard.assigned, []);
  const standalone = context();
  assert.equal(standalone.window.PortalClipboard.openApp('cloud'), true);
  assert.deepEqual(standalone.assigned, ['/W1-widgets/cloudinary-manager/']);
});

test('Clipboard restores the last available tab and reading position from browser storage', () => {
  const pageHandlers = {};
  const windowHandlers = {};
  const views = { clipboardTab: { scrollTop: 0 }, tssLabTab: { scrollTop: 0 } };
  const key = 'portal-clipboard-view-v1';
  const state = { tab: 'tssLab', views: { tssLab: { section: 'translationSection', scrollTop: 190 } } };
  const storage = new Map([[key, JSON.stringify(state)]]);
  const location = { origin: 'http://127.0.0.1:8080', pathname: '/W1-widgets/clipboard/' };
  let activeTab = 'clipboard';
  const document = {
    head: { append() {} },
    createElement() { return {}; },
    addEventListener(name, handler) { pageHandlers[name] = handler; },
    querySelector(selector) {
      if (selector === '.tab-btn.active') return { dataset: { tab: activeTab } };
      return { click() { activeTab = 'tssLab'; } };
    },
    querySelectorAll() { return []; },
    getElementById(id) { return views[id] || null; },
  };
  const window = {
    location,
    SmartNav: {},
    addEventListener(name, handler) { windowHandlers[name] = handler; },
    localStorage: { getItem: name => storage.get(name), setItem: (name, value) => storage.set(name, value) },
  };
  window.parent = window;
  vm.runInNewContext(portalApiRuntime + '\n' + runtime, { window, location, document, URL });
  pageHandlers.DOMContentLoaded();
  windowHandlers.load();
  assert.equal(activeTab, 'tssLab');
  assert.equal(views.tssLabTab.scrollTop, 190);
  views.tssLabTab.scrollTop = 320;
  windowHandlers.pagehide();
  assert.deepEqual(JSON.parse(storage.get(key)), {
    tab: 'tssLab',
    views: { tssLab: { section: 'translationSection', scrollTop: 320 } },
  });
});

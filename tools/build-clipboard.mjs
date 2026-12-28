/** Clipboard + SVG Editor derivative of Widgets release-profiles/w1.json; no FULL writes. */

import {readFile,writeFile,mkdir,readdir,lstat} from 'node:fs/promises';

import {resolve,dirname,join,relative,sep} from 'node:path';

import {createHash} from 'node:crypto';

import {execFileSync} from 'node:child_process';

const portal=resolve(import.meta.dirname,'..');

const args=process.argv.slice(2),apply=args.includes('--apply');

const value=(flag,fallback)=>args.includes(flag)?args[args.indexOf(flag)+1]:fallback;

const source=resolve(value('--source',join(portal,'../../widgets')));

const dest=resolve(value('--dest',join(portal,'W1-widgets/clipboard')));

if(dest===source||source.startsWith(dest+sep)||dest.startsWith(source+sep)||dest===portal)throw Error('Unsafe destination');

const hash=data=>createHash('sha256').update(data).digest('hex');

const included=new Map(),inputs=new Map();

async function read(rel){

 if(rel.split('/').some(s=>s==='..'||s==='')||rel.startsWith('/'))throw Error('Unsafe input '+rel);

 const path=resolve(source,rel);if(!path.startsWith(source+sep))throw Error('Outside source');

 const info=await lstat(path);if(!info.isFile()||info.isSymbolicLink())throw Error('Unsafe file '+rel);

 const data=await readFile(path);inputs.set(rel,hash(data));return data;

}

async function add(rel){if(!included.has(rel))included.set(rel,await read(rel));}

async function addDir(rel){for(const e of await readdir(join(source,rel),{withFileTypes:true})){

 if(e.isSymbolicLink())throw Error('Symlink '+rel);

 if(e.isDirectory())await addDir(rel+'/'+e.name);else await add(rel+'/'+e.name);

}}

const w1=JSON.parse(await read('release-profiles/w1.json'));

// Entry and directories must already be approved by the existing W1 profile.

if(!w1.applicationEntryFiles.includes('clipboard-manager.html'))throw Error('Clipboard not approved');

for(const directory of ['clipboard/src','clipboard/i18n','clipboard/assets/emoji','assets/widgets/icons','svg-editor/src','shared/ffmpeg']){

 if(!w1.sourceDirectories.includes(directory))throw Error('Directory not approved '+directory);await addDir(directory);

}

for(const rel of ['shared/smart-spa-base.css','shared/smart-favicon.js','shared/smart-title-animation.js','shared/smart-text-snippets.js','shared/smart-nav-manager.js','shared/smart-widget-sync.js','shared/smart-app-binding.js','shared/smart-api-settings-bridge.js','shared/widget-bridge.js','shared/smart-controls.js']){

 if(!w1.selectedShared.includes(rel))throw Error('Shared file not approved '+rel);await add(rel);

}

await add('clipboard-manager.html');
if(!w1.applicationEntryFiles.includes('smart-svg-editor.html')||!w1.sourceDirectories.includes('color'))throw Error('SVG dependencies not approved');
await add('smart-svg-editor.html');
for(const rel of ['color/smart-color-picker.html','color/smart-colorset.json','color/smart-color-picker.i18n.csv'])await add(rel);

// Resolve only approved application/shared ESM dependencies.

for(let previous=-1;previous!==included.size;){previous=included.size;

 for(const [rel,data] of [...included])if(rel.endsWith('.js')){

  const text=data.toString();const rx=/(?:\bfrom\s*|\bimport\s*\()(['"])(\.[^'"\n]+)\1/g;

  for(const match of text.matchAll(rx)){

   const path=relative(source,resolve(source,dirname(rel),match[2].split(/[?#]/)[0])).replaceAll('\\','/');

   if(!/^(shared\/|clipboard\/src\/|svg-editor\/src\/)/.test(path)||!path.endsWith('.js'))throw Error('Unapproved import '+path);

   await add(path);

  }

 }

}

function change(rel,transform){const original=included.get(rel).toString().replaceAll("\r\n","\n");included.set(rel,Buffer.from(transform(original)));}

function replaceOnce(text,find,replacement){if(!text.includes(find))throw Error('Source contract changed: '+find.slice(0,65));return text.replace(find,replacement);}

// Delimited replacement must fail if the upstream function layout changes.

function section(text,start,end,body){const a=text.indexOf(start),b=text.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Source contract changed: '+start);return text.slice(0,a)+body+'\n\n'+text.slice(b);}

change('clipboard/src/clipboard-manager.js',text=>{

 text=section(text,'async function loadLibraryMetadata() {','// Load Cloudinary assets', 'async function loadLibraryMetadata() { libraryMetadataLoaded=true; return libraryMetadataCache={categories:{}}; }');

 text=section(text,'async function loadCloudinaryAssets() {','// Get assets from library metadata','async function loadCloudinaryAssets() { window.cloudinaryAssets=[]; return []; }');

 text=section(text,'const defaultIconsFallback = [','const storedIconsKey','const defaultIconsFallback = [];');

 text=section(text,'function logAdminAction(','// Show reset encryption password modal','function logAdminAction() { /* No private admin logging in the public edition. */ }');

 text=text.replace('isTrustedApiSettingsOrigin(event.origin)', 'isTrustedApiSettingsOrigin(event.origin, event.source)');

 text=section(text,'function isTrustedApiSettingsOrigin(','function cacheIncomingApiSettings','function isTrustedApiSettingsOrigin(origin, source) { return origin === location.origin && source === window.parent && window.parent !== window; }');

 // The public bridge reads personal settings but cannot select a managed proxy.

 text=replaceOnce(text,'  if (e.data.type === \"EDITOR_READY\") {','  if (e.origin !== location.origin || !window.PortalClipboard.isSvgEditorSource(e.source)) return;\n  if (e.data.type === \"EDITOR_READY\") {');
 text=section(text,'function openClipboardApp(appId) {','window.openClipboardApp = openClipboardApp;', 'function openClipboardApp(appId) { return window.PortalClipboard.openApp(appId); }');

 for (const name of ['openEditorEmbed','openIceoffEmbed']) text=replaceOnce(text,`function ${name}({ payload } = {}) {`,`function ${name}({ payload } = {}) { return window.PortalClipboard.unavailable();`);

 return text;

});

change('shared/smart-api-settings-bridge.js',text=>{
 text=text.replace('const marker = "/widgets/";','const marker = "/W1-widgets/";');

 text=section(text,'  function getProviderMode(','  function normalizeProvider','  function getProviderMode() { return "byok"; }');

 text=section(text,'  function getApiSettingsTarget() {','  function getProxyConfig(','  function getApiSettingsTarget() { return new URL("/00-api-settings/", location.origin).href; }\n  function openApiSettings() { return window.PortalApiSettings.open(); }');

 text=section(text,'  function getProxyConfig(','  function isTrustedOrigin(', '  function getProxyConfig() { return {baseUrl:"",token:""}; }\n  function proxyUrl() { throw new Error("Managed proxy unavailable in Portal"); }\n  function proxyHeaders() { throw new Error("Managed proxy unavailable in Portal"); }');

 text=replaceOnce(text,'    return merged;','    return global.SMART_API_SETTINGS_EDITION.sanitizeSettings(merged);');

 text=text.replace('    const token = session.smrtProxyToken;\n','').replace('    if (token) session.smrtProxyToken = token;\n','');

 text=section(text,'  function withoutProxyToken(','  function purgePersistedProxyTokens(', '  function withoutProxyToken(settings) { return global.SMART_API_SETTINGS_EDITION.sanitizeSettings(settings); }');



 const a=text.indexOf('    if (\n      message.action !== "proxy-session"'),b=text.indexOf('\n  function subscribe(',a);

 if(a<0||b<0)throw Error('Proxy message contract changed');text=text.slice(0,a)+'    // Proxy session messages are intentionally unsupported.\n  }\n'+text.slice(b);

 return text.replace(/https:\/\/api(?:-caddeltai\.vercel\.app|\.caddeltai\.com|\.smdeltart\.com)/g,'https://portal.smdeltart.com');

});

// The shared public adapter accepts only its actual same-origin Settings iframe.
change('shared/smart-api-settings-bridge.js',text=>{
 text=section(text,'  function isTrustedOrigin(','  function isApiSettingsWindow(', '  function isTrustedOrigin(origin) { return origin === global.location.origin; }');
 return section(text,'  function isApiSettingsWindow(','  function notify(', `  function isApiSettingsWindow(source) {
    if (!source) return false;
    for (const frame of global.document?.querySelectorAll?.('iframe') || []) {
      if (frame.contentWindow !== source) continue;
      try {
        const url = new URL(frame.getAttribute('src') || frame.src, global.location.href);
        if (url.origin === global.location.origin && url.pathname === '/00-api-settings/') return true;
      } catch (_) { return false; }
    }
    return false;
  }`);
});
change('shared/smart-library-client.js',text=>replaceOnce(text,'  async connect({ interactive = false } = {}) {','  async connect({ interactive = false } = {}) {\n    if (!interactive) return null;\n    throw new Error("Library Hub is not included in Portal Clipboard. Use local import/export.");'));

change('svg-editor/src/smart-svg-editor.js',text=>{
 text=replaceOnce(text,'window.addEventListener("message", (e) => {\n  if (e.data.type === "LOAD_ICONS")', 'window.addEventListener("message", (e) => {\n  if (e.origin !== location.origin || e.source !== window.parent) return;\n  if (e.data.type === "LOAD_ICONS")');
 return text.replace('"/shared/ffmpeg/worker.js"','"/W1-widgets/clipboard/shared/ffmpeg/worker.js"').replace('"/color/smart-color-picker.html?embed=overlay"','"/W1-widgets/clipboard/color/smart-color-picker.html?embed=overlay"');
});
change('smart-svg-editor.html',text=>{
 text=replaceOnce(text,'  <head>','  <head>\n    <base href="/W1-widgets/clipboard/">\n    <script src="/00-api-settings/src/restricted-edition-policy.js"></script>');
 // Isolation is controlled by the Portal host; do not install a second service worker.
 text=replaceOnce(text,'    <script src="shared/coi-serviceworker.js"></script>','');
 text=replaceOnce(text,'    <style>','    <script src="/src/clipboard-portal.js"></script>\n    <style>');
 return text;
});
// Never include professional endpoint origins, even in disabled trust lists.

for(const [rel,data]of included)if(/\.(js|html)$/.test(rel))included.set(rel,Buffer.from(data.toString().replace(/https:\/\/api(?:-caddeltai\.vercel\.app|\.caddeltai\.com)/g,'https://portal.smdeltart.com')));

let html=included.get('clipboard-manager.html').toString();included.delete('clipboard-manager.html');

html=replaceOnce(html,'  <head>','  <head>\n    <base href="/W1-widgets/clipboard/">\n    <script src="/00-api-settings/src/restricted-edition-policy.js"></script>');

html=replaceOnce(html,'    <style>','    <script src="/src/clipboard-portal.js"></script>\n    <style>');

html=replaceOnce(html,'  <body>','  <body>\n    <p id="portalClipboardNotice" role="status" hidden></p>');

html=html.replace(/src="https:\/\/res\.cloudinary\.com\/[^"\n]+"/g,'src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'%3E%3Cpath fill=\'%236d9eeb\' d=\'M6 17a5 5 0 010-10 6 6 0 0112 1 4 4 0 010 9z\'/%3E%3C/svg%3E"');

included.set('index.html',Buffer.from('<!doctype html>\n'+html));

// Both W1 entries consume the same Portal-owned bridge. The bundled copy is legacy compatibility.
for (const rel of ['index.html','smart-svg-editor.html']) change(rel,text=>text
 .replace('src="shared/smart-api-settings-bridge.js?v=20260729-3"','src="/lib/smart-api-settings-bridge.js?v=20261214-public"')
 .replace('<script src="/src/clipboard-portal.js"></script>','<script src="/lib/portal-api-settings.js"></script>\n    <script src="/src/clipboard-portal.js"></script>'));
const sharedBridgeData=included.get('shared/smart-api-settings-bridge.js');
const sharedSettingsBridge={path:'lib/smart-api-settings-bridge.js',sha256:hash(sharedBridgeData),bytes:sharedBridgeData.length};
const defaultBundle=resolve(portal,'W1-widgets/clipboard');
const sharedBridgeTarget=dest===defaultBundle?join(portal,sharedSettingsBridge.path):join(dest,'portal-lib-smart-api-settings-bridge.js');
// Public provenance contains hashes and relative file names, never machine paths or settings.

let sourceCommit=null;try{sourceCommit=execFileSync('git',['-C',value('--source-checkout',source),'rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}

const files=[...included].map(([path,data])=>({path,sha256:hash(data),bytes:data.length}));

const manifest={schema:'portal-clipboard/v1',sourceCommit,sourceInputs:Object.fromEntries(inputs),apps:['clipboard','svg-editor'],apiSettings:'/00-api-settings/',sharedSettingsBridge,files};

// Preflight every target before ANY writes; preserve edits to generated files.

let old=null;try{old=JSON.parse(await readFile(join(dest,'public-files.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}

const oldHashes=new Map((old?.files||[]).map(row=>[row.path,row.sha256]));

let sharedBefore=null;
try { sharedBefore=await readFile(sharedBridgeTarget); } catch(e) { if(e.code!=='ENOENT')throw e; }
if(sharedBefore&&!sharedBefore.equals(sharedBridgeData)&&hash(sharedBefore)!==old?.sharedSettingsBridge?.sha256)throw Error('OVERLAPPING EDIT: shared Portal API adapter');
const sharedBridgeChanged=!sharedBefore||!sharedBefore.equals(sharedBridgeData);
const snapshots=new Map(),updates=[];

async function existingFiles(dir){let entries;try{entries=await readdir(dir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return [];throw e;}

 const result=[];for(const e of entries){if(e.isSymbolicLink())throw Error('Destination symlink');const path=join(dir,e.name);if(e.isDirectory())result.push(...await existingFiles(path));else result.push(relative(dest,path).replaceAll('\\','/'));}return result;

}

for(const path of await existingFiles(dest))if(path!=='public-files.json'&&!(dest!==defaultBundle&&path==='portal-lib-smart-api-settings-bridge.js')&&!included.has(path))throw Error('UNREVIEWED TARGET FILE: '+path);



for(const [rel,data]of included){let before=null;try{before=await readFile(join(dest,rel));}catch(e){if(e.code!=='ENOENT')throw e;}

 snapshots.set(rel,before===null?null:hash(before));

 if(before&&!before.equals(data)&&hash(before)!==oldHashes.get(rel))throw Error('OVERLAPPING EDIT: '+rel);

 if(!before||!before.equals(data))updates.push({path:rel,action:before?'UPDATE':'ADD'});

}

for(const [rel,sha]of inputs)if(hash(await readFile(join(source,rel)))!==sha)throw Error('CONCURRENT SOURCE EDIT: '+rel);

console.log(JSON.stringify({mode:apply?'apply':'dry-run',files:files.length,changes:updates,sharedBridgeChanged,excluded:['API Settings copy','private media','admin webhook','backend functions','professional proxy','unrelated tools']},null,2));

if(apply){
 let sharedNow=null;try { sharedNow=hash(await readFile(sharedBridgeTarget)); } catch(e) { if(e.code!=='ENOENT')throw e; }
 if(sharedNow!==(sharedBefore?hash(sharedBefore):null))throw Error('CONCURRENT EDIT: shared Portal API adapter');


 for(const [rel,before]of snapshots){let now=null;try{now=hash(await readFile(join(dest,rel)));}catch(e){if(e.code!=='ENOENT')throw e;}if(now!==before)throw Error('CONCURRENT TARGET EDIT: '+rel);}

 for(const {path:rel}of updates){const data=included.get(rel);await mkdir(dirname(join(dest,rel)),{recursive:true});await writeFile(join(dest,rel),data);}

 if(sharedBridgeChanged){await mkdir(dirname(sharedBridgeTarget),{recursive:true});await writeFile(sharedBridgeTarget,sharedBridgeData);}
 await writeFile(join(dest,'public-files.json'),JSON.stringify(manifest,null,2)+'\n');}


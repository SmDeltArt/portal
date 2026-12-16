/* Portal W1 navigation; provider settings remain on /api-settings/. */
(function (global) {
  'use strict';
  const svgPath='/widgets/clipboard/smart-svg-editor.html';
  let editorFrame=null,editorOverlay=null;
  function openSettings() { return global.PortalApiSettings.open(); }
  function unavailable() {
    const notice=document.getElementById('portalClipboardNotice');
    if(notice){notice.hidden=false;notice.textContent='This tool is available in the full Widgets edition.';}
    return false;
  }
  function isSvgEditorSource(source) { return !!editorFrame&&source===editorFrame.contentWindow; }
  function closeSvgEditor() {
    editorOverlay?.remove();editorOverlay=null;editorFrame=null;
  }
  function openSvgEditor() {
    if(location.pathname?.endsWith('/smart-svg-editor.html')||editorOverlay)return true;
    editorOverlay=document.createElement('section');editorOverlay.id='portalSvgEditorOverlay';
    editorOverlay.setAttribute('aria-label','Smart SVG Editor');
    editorOverlay.style.cssText='position:fixed;inset:0;z-index:999999;background:#151620;display:flex;flex-direction:column';
    const close=document.createElement('button');close.type='button';close.textContent='← Clipboard';
    close.setAttribute('aria-label','Close SVG Editor and return to Clipboard');
    close.style.cssText='align-self:flex-start;border:1px solid #6d9eeb;background:#1a1d2e;color:#e0e0e0;padding:6px 12px;cursor:pointer';
    close.addEventListener('click',closeSvgEditor);
    editorFrame=document.createElement('iframe');editorFrame.title='Smart SVG Editor';
    editorFrame.allow="clipboard-read 'self'; clipboard-write 'self'";
    editorFrame.style.cssText='flex:1;min-height:0;width:100%;border:0';
    editorFrame.src=svgPath+'?embed=true';
    editorOverlay.append(close,editorFrame);document.body.appendChild(editorOverlay);return true;
  }
  function goBack() {
    if(location.pathname?.endsWith('/smart-svg-editor.html')) {
      try {
        const host=global.parent;
        if(host!==global&&host.location.origin===location.origin&&host.PortalClipboard?.isSvgEditorSource(global)) {
          host.PortalClipboard.closeSvgEditor();return;
        }
      } catch (_) {}
      location.assign('/widgets/clipboard/');return;
    }
    location.assign('/widgets/');
  }
  function openApp(id) {
    if(id==='api'){openSettings();return true;}
    if(id==='svg')return openSvgEditor();
    if(id==='clip'){if(location.pathname?.endsWith('/smart-svg-editor.html'))goBack();return true;}
    return unavailable();
  }
  Object.assign(global.SmartNav,{
    openApp,goBack,goHome:goBack,
    navigateTo(path){
      const target=new URL(path,location.href);
      if(target.origin!==location.origin)return unavailable();
      if(/api-settings/.test(target.pathname))return openSettings();
      if(target.pathname.endsWith('/smart-svg-editor.html'))return openSvgEditor();
      return unavailable();
    },
  });
  global.PortalClipboard=Object.freeze({openSettings,openApp,unavailable,isSvgEditorSource,closeSvgEditor});
  global.addEventListener?.('message',event=>{
    if(event.origin===location.origin&&isSvgEditorSource(event.source)&&event.data?.type==='CLOSE_EDITOR')closeSvgEditor();
  });
  document.addEventListener('DOMContentLoaded',()=>{
    for(const element of document.querySelectorAll('[data-app]:not([data-app="api"]):not([data-app="clip"]):not([data-app="svg"])'))element.hidden=true;
  });
})(window);

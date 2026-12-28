/* Portal W1 navigation; provider settings remain on /00-api-settings/. */
(function (global) {
  'use strict';
  const svgPath='/W1-widgets/clipboard/smart-svg-editor.html';
  const isSvgPath = pathname => pathname === svgPath || pathname === svgPath.slice(0, -5);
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
    if(isSvgPath(location.pathname)||editorOverlay)return true;
    try {
      if(global.parent!==global && global.parent.location.origin===location.origin &&
          global.parent.openPortalSvgEditor?.(global)) return true;
    } catch (_) {}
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
    if(isSvgPath(location.pathname)) {
      try {
        const host=global.parent;
        if(host!==global&&host.location.origin===location.origin&&host.closePortalSvgEditor?.(global)) return;
        if(host!==global&&host.location.origin===location.origin&&host.PortalClipboard?.isSvgEditorSource(global)) {
          host.PortalClipboard.closeSvgEditor();return;
        }
      } catch (_) {}
      location.assign('/W1-widgets/clipboard/');return;
    }
    try {
      const host=global.parent;
      if(host!==global&&host.location.origin===location.origin&&host.closePortalClipboard?.(global)) return;
    } catch (_) {}
    location.assign('/W1-widgets/');
  }
  function openCloudinary(target = new URL("/W1-widgets/cloudinary-manager/", location.origin)) {
    try {
      if (global.parent !== global && global.parent.location.origin === location.origin &&
          global.parent.openPortalCloudinaryManager?.(global, target.search)) return true;
    } catch (_) {}
    location.assign("/W1-widgets/cloudinary-manager/" + target.search);
    return true;
  }
  function openApp(id) {
    if(id==='api'){openSettings();return true;}
    if(id==='svg')return openSvgEditor();
    if(id==='cloud')return openCloudinary();
    if(id==='clip'){if(isSvgPath(location.pathname))goBack();return true;}
    return unavailable();
  }
  Object.assign(global.SmartNav,{
    openApp,goBack,goHome:goBack,
    navigateTo(path){
      const target=new URL(path,location.href);
      if(target.origin!==location.origin)return unavailable();
      if(/(?:^|\/)(?:00-)?api-settings(?:\.html|\/)?$/.test(target.pathname))return openSettings();
      if(isSvgPath(target.pathname))return openSvgEditor();
      if (target.pathname === "/W1-widgets/cloudinary-manager/" ||
          target.pathname === "/W1-widgets/clipboard/cloudinary-manager.html") return openCloudinary(target);
      return unavailable();
    },
  });
  global.PortalClipboard=Object.freeze({openSettings,openApp,unavailable,isSvgEditorSource,closeSvgEditor});
  global.addEventListener?.('message',event=>{
    if(event.origin===location.origin&&isSvgEditorSource(event.source)&&event.data?.type==='CLOSE_EDITOR')closeSvgEditor();
  });
  function rememberClipboardView() {
    const key = "portal-clipboard-view-v1";
    const tabs = new Set(["clipboard", "library", "aiLab", "tssLab"]);
    let state = { tab: "clipboard", views: {} };
    try {
      const stored = JSON.parse(global.localStorage.getItem(key) || "null");
      if (stored && tabs.has(stored.tab) && stored.views && typeof stored.views === "object") state = stored;
    } catch (_) {}

    const activeTab = () => document.querySelector(".tab-btn.active")?.dataset.tab;
    const save = () => {
      try { global.localStorage.setItem(key, JSON.stringify(state)); } catch (_) {}
    };
    const persistView = (tab, section) => {
      if (!tabs.has(tab)) return;
      const panel = document.getElementById(tab + "Tab");
      if (!panel) return;
      const view = state.views[tab] || {};
      if (section !== undefined) view.section = section;
      view.scrollTop = panel.scrollTop;
      state.views[tab] = view;
      state.tab = tab;
      save();
    };

    global.addEventListener("load", () => {
      const tab = state.tab;
      const view = state.views[tab];
      const panel = document.getElementById(tab + "Tab");
      if (tab !== activeTab()) document.querySelector(`.tab-btn[data-tab="${tab}"]`)?.click();
      if (panel && view) {
        const section = typeof view.section === "string" && document.getElementById(view.section);
        if (section && panel.contains(section) && view.scrollTop == null) {
          section.scrollIntoView({ block: "nearest" });
        } else if (Number.isFinite(view.scrollTop)) {
          panel.scrollTop = Math.max(0, view.scrollTop);
        }
      }
      document.addEventListener("click", event => {
        const panel = event.target.closest(".tab-content.active");
        const section = event.target.closest('[id$="Section"]');
        persistView(activeTab(), section && panel?.contains(section) ? section.id : undefined);
      });
      // Save scroll changes as well as clicks so the last reading position survives a reload.
      let timer;
      document.addEventListener("scroll", event => {
        if (event.target !== document.getElementById(activeTab() + "Tab")) return;
        clearTimeout(timer);
        timer = setTimeout(() => persistView(activeTab()), 120);
      }, true);
      global.addEventListener("pagehide", () => persistView(activeTab()));
    }, { once: true });
  }

  document.addEventListener('DOMContentLoaded',()=>{
    if (!isSvgPath(location.pathname)) {
      rememberClipboardView();
      const style = document.createElement('style');
      style.textContent = `
        #libraryPersistencePanel > div:has(#libraryFolderStatus),
        #libraryPersistencePanel > small, #addAiImageToLibraryBtn,
        .send-to-iceoff-btn, .send-to-editor-btn, .iceoff-virtual-tile,
        .snippet-folder-btn[data-folder="iceoff"], .snippet-folder-btn[data-folder="code"] img,
        [data-app="iceoff"], [data-app="code"] { display:none !important; }
      `;
      document.head.append(style);
    }
    for(const element of document.querySelectorAll('[data-app]:not([data-app="api"]):not([data-app="clip"]):not([data-app="svg"])'))element.hidden=true;
  });
})(window);

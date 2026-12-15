// Moves one panel and its existing content nodes; never clones controls or editors.
export class TetrAIsPanelLayoutManager {
  constructor({ onEnterDesktop = null, onInteract = () => {} } = {}) {
    this.onEnterDesktop = onEnterDesktop;
    this.panel = document.getElementById('music-settings-container');
    this.toolbar = document.getElementById('controlGrid');
    this.sidebar = document.querySelector('.table-column');
    this.modal = document.getElementById('tutorial-content');
    this.stage = document.querySelector('.game-column');
    this.logo = document.querySelector('#game-hud > .brand-title');
    this.originalLogoSource=this.logo.getAttribute('src');
    this.originalLogoAlt=this.logo.alt;
    this.controlSection = document.querySelector('.control-section');
    this.rotatePanel = document.getElementById('rotate-buttons-float');
    this.rotateHome = document.querySelector('.game-controls');
    this.views = {
      settings: document.getElementById('tutorial-music'),
      controls: document.getElementById('tutorial-controls'),
      score: document.getElementById('tutorial-scoreRules'),
      api: document.getElementById('tutorial-api'),
      arena: document.getElementById('tutorial-arena'),
    };
    this.views=Object.fromEntries(Object.entries(this.views).filter(([,node])=>node));
    this.musicSettings = document.getElementById('musicSettings');
    this.arenaMusicSettings = document.getElementById('arenaMusicSettings');
    this.musicSettingsHome = this.musicSettings?.parentElement;
    this.musicSettingsNext = this.musicSettings?.nextElementSibling;
    this.arenaActive=false;
    this.activeView = 'settings';
    this.desktop = null;
    this.media = window.matchMedia('(min-width: 1040px)');
    if (!this.panel || !this.toolbar || !this.sidebar || !this.modal) return;

    for (const button of this.panel.querySelectorAll('[data-panel-view]')) {
      const view = this.views[button.dataset.panelView];
      if(!view){button.hidden=true;button.disabled=true;continue;}
      view.setAttribute('role', 'region');
      view.setAttribute('aria-labelledby', button.id);
      button.addEventListener('click', () => button.dataset.panelView==='arena'?this.setArenaActive(!this.arenaActive):this.setActiveView(button.dataset.panelView));
    }
    this.toolbar.addEventListener('keydown', (event) => {
      const buttons = [...this.toolbar.querySelectorAll('button')].filter((button) => !button.hidden && !button.disabled && button.getClientRects().length);
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      const next = event.key === 'ArrowRight' ? (index + 1) % buttons.length
        : event.key === 'ArrowLeft' ? (index - 1 + buttons.length) % buttons.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      buttons[next].focus();
      if (buttons[next].dataset.panelView&&!(this.arenaActive&&buttons[next].dataset.panelView==='score')) this.setActiveView(buttons[next].dataset.panelView);
    });
    this.panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        document.getElementById('closeTutorialButton').click();
      }
      if (!this.desktop && event.key === 'Tab') {
        const focusable = [...this.panel.querySelectorAll('button, input, select, a[href], iframe, [tabindex="0"]')]
          .filter((node) => !node.disabled && !node.closest('[hidden]') && node.getClientRects().length);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
      }
      // Panel navigation must never reach global game shortcuts.
      event.stopPropagation();
    });
    this.panel.addEventListener('keyup', (event) => event.stopPropagation());
    this.panel.addEventListener('pointerdown', onInteract);
    this.panel.addEventListener('focusin', onInteract);
    this.updateLayout();
    this.setActiveView(this.activeView);
  }

  setArenaActive(active) {if(!this.views.arena)return;this.arenaActive=!!active;this.setActiveView(active?'arena':'settings');}

  setActiveView(view) {
    if(!Object.hasOwn(this.views,view))return;
    if(view==='arena')this.arenaActive=true;
    if(view==='settings'&&this.arenaActive)view='arena';
    document.documentElement.dataset.arenaActive=String(!!this.arenaActive);
    if (!Object.hasOwn(this.views, view)) return;
    this.placeMusicSettings(view);
    const focused = document.activeElement;
    const focusWasInHiddenView = Object.entries(this.views).some(([key, node]) => key !== view && node.contains(focused));
    this.activeView = view;
    this.logo.src=this.arenaActive?new URL('../assets/branding/tetrais-brand-title-arena-mini.svg',import.meta.url).href:this.originalLogoSource;
    this.logo.alt=this.arenaActive?'TetrAIs Arena':this.originalLogoAlt;
    for (const [key, node] of Object.entries(this.views)) {
      const active = key === view;
      node.hidden = !active;
      node.inert = !active;
      node.classList.toggle('active', active);
      node.setAttribute('aria-hidden', String(!active));
      const selector = '[data-panel-view="' + key + '"]';
      const button = this.toolbar.querySelector(selector) || this.panel.querySelector(selector);
      button.setAttribute('aria-pressed', String(active));
      if (active && focusWasInHiddenView) button.focus();
    }
    this.panel.querySelector('[data-panel-view="arena"]')?.setAttribute('aria-pressed',String(this.arenaActive));
    if(this.arenaActive&&view==='arena')this.toolbar.querySelector('[data-panel-view="settings"]').setAttribute('aria-pressed','true');
    document.getElementById('desktopSettingsContent').scrollTop = 0;
    this.panel.dispatchEvent(new CustomEvent('tetrais-panel-view', { detail: { view,arenaActive:this.arenaActive } }));
  }

  placeMusicSettings(view) {
    if (!this.musicSettings || !this.arenaMusicSettings) return;
    const destination = view === 'arena' ? this.arenaMusicSettings : this.musicSettingsHome;
    if (this.musicSettings.parentElement === destination) return;
    const next = destination === this.musicSettingsHome ? this.musicSettingsNext : null;
    if (typeof destination.moveBefore === 'function') destination.moveBefore(this.musicSettings, next);
    else destination.insertBefore(this.musicSettings, next);
  }

  updateLayout() {
    if(document.querySelector('.container.arena-recording-view'))return;
    const desktop = this.media.matches;
    if (desktop === this.desktop) return;
    const focused = document.activeElement;
    const focusInPanel = this.panel.contains(focused);
    if (desktop && this.desktop === false) this.onEnterDesktop?.();
    this.desktop = desktop;
    document.documentElement.dataset.tetraisLayout = desktop ? 'desktop' : 'mobile';
    const parent = desktop ? this.sidebar : this.modal;
    // State-preserving reparenting keeps the embedded API document, Vault,
    // unsaved provider choices and reports alive across responsive changes.
    if (typeof parent.moveBefore === 'function' && this.panel.isConnected) parent.moveBefore(this.panel, null);
    else parent.append(this.panel);
    this.panel.querySelector('.settings-brand').append(this.logo);
    if (focusInPanel) {
      if (desktop || document.getElementById('tutorial-screen').style.display === 'flex') focused.focus();
      else document.getElementById('settingsButton')?.focus();
    }
  }
}

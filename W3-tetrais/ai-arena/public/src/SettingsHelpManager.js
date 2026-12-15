import { SETTINGS_HELP, HELP_STATUS } from './settings-help-data.js';

/** Adds accessible documentation buttons without changing game settings or registering input handlers. */
export class SettingsHelpManager {
  constructor({ root = document, items = SETTINGS_HELP } = {}) {
    this.root = root;
    this.items = items;
    this.buttons = new Map();
    this.activeId = null;
    this.pinned = false;
    this.popover = document.createElement('section');
    this.popover.id = 'tetrais-settings-help-popover';
    this.popover.className = 'tetrais-help-popover';
    this.popover.hidden = true;
    this.popover.setAttribute('role', 'dialog');
    this.popover.setAttribute('aria-modal', 'false');
    this.popover.setAttribute('aria-label', 'Setting documentation');
    this.popover.innerHTML = '<header class="th-head"><div><span class="th-group"></span><h3 class="th-title"></h3></div><button type="button" class="th-close" aria-label="Close setting help">×</button></header><div class="th-meta"><span class="th-state"></span><span class="th-default"></span></div><p class="th-summary"></p><p class="th-detail"></p><p class="th-modes"></p>';
    document.body.appendChild(this.popover);
    this.closeButton = this.popover.querySelector('.th-close');
    this.handleDocPointer = this.handleDocPointer.bind(this);
    this.handleKey = this.handleKey.bind(this);
    this.handlePosition = this.handlePosition.bind(this);
    this.handleMediaChange = this.handleMediaChange.bind(this);
    this.closeButton.addEventListener('click', () => this.close({returnFocus:true}));
    document.addEventListener('pointerdown', this.handleDocPointer, true);
    document.addEventListener('keydown', this.handleKey, true);
    window.addEventListener('scroll', this.handlePosition, {passive:true, capture:true});
    window.addEventListener('resize', this.handlePosition, {passive:true});
    this.finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    this.finePointer.addEventListener?.('change', this.handleMediaChange);
    this.mount();
  }

  mount() {
    for (const item of this.items) {
      const control = this.root.getElementById?.(item.id) || this.root.querySelector?.(`#${CSS.escape(item.id)}`) || (item.selector ? this.root.querySelector?.(item.selector) : null);
      if (!control || this.buttons.has(item.id)) continue;
      if (item.id === 'tutorialMusicButton' && control.closest('.music-playback-controls')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tetrais-help-trigger';
      button.textContent = '?';
      button.setAttribute('aria-label', `Help: ${item.label}`);
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-expanded','false');
      button.setAttribute('aria-controls', this.popover.id);
      button.dataset.helpId = item.id;
      const slot = this.root.querySelector?.(`[data-help-for="${item.id}"]`);
      if (slot) {
        slot.appendChild(button);
      } else {
        const label = this.root.querySelector?.(`label[for="${item.id}"]`);
        const heading = control.querySelector?.('h4');
        const target = label || heading || control.closest('label') || control;
        // Never nest a <button> inside another interactive element or a <label>.
        target.insertAdjacentElement('afterend', button);
      }
      this.buttons.set(item.id, button);
      if (control.closest('#tutorial-music') && item.id !== 'musicTrack') this.alignSettingRow(control, button, item);
      button.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (this.activeId === item.id && this.pinned) this.close();
        else this.open(item.id, { pin: true });
      });
      button.addEventListener('pointerenter', () => {
        clearTimeout(this.openTimer);
        if (this.finePointer.matches && !this.pinned) this.openTimer = setTimeout(() => this.open(item.id), 320);
      });
      button.addEventListener('pointerleave', () => {
        clearTimeout(this.openTimer);
        if (this.finePointer.matches) this.scheduleClose();
      });
    }
    this.popover.addEventListener('pointerenter', () => clearTimeout(this.closeTimer));
    this.popover.addEventListener('pointerleave', () => {
      if (this.finePointer.matches) this.scheduleClose();
    });
  }

  alignSettingRow(control, button, item) {
    const existing = control.closest('.settings-controls, .settings-field-row, .audio-field');
    const row = existing || document.createElement('div');
    row.className = 'setting-row';
    const value = document.createElement('div');
    value.className = 'setting-value';
    let label;
    if (existing) {
      label = row.querySelector('label');
      for (const child of [...row.children]) {
        if (child !== label && !child.matches('[data-help-for]') && child !== button) value.append(child);
      }
      for (const slot of row.querySelectorAll(':scope > [data-help-for]')) slot.remove();
    } else if (control.id === 'difficultySettings') {
      label = document.createElement('span');
      label.textContent = item.label;
      value.append(...control.querySelectorAll('label'));
      control.append(row);
      control.querySelector('h4')?.remove();
    } else {
      label = control.closest('label');
      const anchor = label || control;
      anchor.before(row);
      if (label) {
        label.htmlFor = control.id;
        value.append(control);
      } else {
        label = document.createElement('label');
        label.htmlFor = control.id;
        label.textContent = item.label;
        value.append(control);
      }
    }
    if (!label) {
      label = document.createElement('label');
      label.htmlFor = control.id;
      label.textContent = item.label;
    }
    row.replaceChildren(label, value, button);
    row.dataset.setting = item.id;
    if (!existing && ['tutorialMusicButton', 'fxSoundButton', 'performancePreset', 'applyPerformanceBtn', 'resetControlsButton'].includes(item.id)) {
      const card = row.closest('.audio-card, .settings-category-card');
      card?.append(row);
    }
  }

  open(id, {pin=false}={}) {
    const item = this.items.find(x=>x.id===id);
    if (!item) return;
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    if (this.activeId !== null && this.buttons.has(this.activeId)) {
      this.buttons.get(this.activeId).setAttribute('aria-expanded', 'false');
    }
    this.activeId = id;
    this.pinned = pin;
    this.buttons.get(id)?.setAttribute('aria-expanded','true');
    const text = (cls, value) => { this.popover.querySelector(cls).textContent = value; };
    text('.th-group', item.group.toUpperCase());
    text('.th-title', item.label);
    text('.th-state', HELP_STATUS[item.state] || 'Unknown');
    this.popover.querySelector('.th-state').dataset.state = item.state;
    text('.th-default', `Default: ${item.def}`);
    text('.th-summary', item.summary);
    text('.th-detail', item.detail);
    text('.th-modes', `Availability: ${item.modes}`);
    this.popover.hidden = false;
    this.handlePosition();
  }

  handlePosition() {
    if (this.activeId === null || this.popover.hidden) return;
    const button = this.buttons.get(this.activeId);
    if (!button || !button.isConnected) return this.close();
    const r = button.getBoundingClientRect();
    const gutter = 12;
    const width = Math.min(375, window.innerWidth - 2*gutter);
    this.popover.style.width = `${width}px`;
    const boxH = this.popover.offsetHeight;
    const left = Math.max(gutter, Math.min(window.innerWidth - width - gutter, r.left + r.width / 2 - width / 2));
    const bottomSpace = window.innerHeight - r.bottom;
    const top = bottomSpace >= boxH + 18 ? r.bottom + 9 : Math.max(gutter, r.top - boxH - 9);
    this.popover.style.left = `${left}px`;
    this.popover.style.top = `${Math.max(gutter, Math.min(top,window.innerHeight-boxH-gutter))}px`;
  }

  scheduleClose() { if(this.pinned) return; clearTimeout(this.closeTimer); this.closeTimer = setTimeout(()=>this.close(), 230); }
  close({returnFocus=false}={}) {
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    if (this.activeId !== null) {
      const target = this.buttons.get(this.activeId);
      target?.setAttribute('aria-expanded','false');
      if(returnFocus) target?.focus();
    }
    this.activeId = null;
    this.pinned = false;
    this.popover.hidden = true;
  }
  handleDocPointer(e) {
    if (this.activeId===null) return;
    if (this.popover.contains(e.target) || [...this.buttons.values()].some(b=>b.contains(e.target))) return;
    this.close();
  }
  handleKey(e) {if (e.key==='Escape' && this.activeId !== null) {e.stopPropagation(); this.close({returnFocus:true});}}
  handleMediaChange(){if(this.activeId !== null) this.handlePosition();}
  destroy() {
    this.close();
    document.removeEventListener('pointerdown', this.handleDocPointer,true);
    document.removeEventListener('keydown', this.handleKey,true);
    window.removeEventListener('scroll', this.handlePosition,true);
    window.removeEventListener('resize', this.handlePosition);
    this.finePointer.removeEventListener?.('change', this.handleMediaChange);
    for (const button of this.buttons.values()) button.remove();
    this.buttons.clear(); this.popover.remove();
  }
}

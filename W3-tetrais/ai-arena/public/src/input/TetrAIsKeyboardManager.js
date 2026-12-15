/**
 * TetrAIs Controls v3 — keyboard preferences and 104-key original SVG presentation.
 * Use one instance shared across GameManager replacements and 1v1 modes.
 * KeyboardEvent.code is the source of truth; the visible key legend is separate.
 */
export const TETRAIS_DEFAULT_BINDINGS = Object.freeze({
  moveUp: ['ArrowUp', 'KeyW'],     // AZERTY Z / QWERTY W
  moveLeft: ['ArrowLeft', 'KeyA'], // AZERTY Q / QWERTY A
  moveRight: ['ArrowRight', 'KeyD'],
  moveDown: ['ArrowDown', 'KeyS'],
  rotateX: ['KeyV'],
  rotateY: ['KeyC'],
  rotateZ: ['KeyX'],
  hardDrop: ['Space', 'KeyZ'],
  softDrop: ['ShiftLeft', 'ShiftRight'],
  togglePause: ['KeyP'],
  restart: ['KeyR'],
  toggleMusic: ['KeyM'],
  toggleSettings: ['Escape'],
});

export const TETRAIS_ACTION_LABELS = Object.freeze({
  moveUp: ['Move up', 'UP'], moveLeft: ['Move left', 'LEFT'],
  moveRight: ['Move right', 'RIGHT'], moveDown: ['Move down', 'DOWN'],
  rotateX: ['Rotate X', 'X'], rotateY: ['Rotate Y', 'Y'], rotateZ: ['Rotate Z', 'Z'],
  hardDrop: ['Hard drop', 'DROP'], softDrop: ['Soft drop', 'SOFT'],
  togglePause: ['Pause / resume', 'PAUSE'], restart: ['Restart', 'RESET'],
  toggleMusic: ['Music on / off', 'MUSIC'], toggleSettings: ['Game settings', 'MENU'],
});

// Physical positions in the new original 104-key ANSI-style SVG.
const SVG_CODES = new Set(`Escape Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal F5 F6 F7 F8 NumLock NumpadDivide NumpadMultiply Insert Home PageUp Delete End PageDown ArrowLeft ArrowDown ArrowRight NumpadSubtract F9 F10 F11 F12 PrintScreen ScrollLock Pause Numpad7 Numpad8 Numpad9 NumpadAdd Numpad4 Numpad5 Numpad6 Numpad1 Numpad2 Numpad3 NumpadEnter NumpadDecimal Numpad0 ArrowUp MetaRight F1 F2 F3 F4 Backspace Tab ControlLeft AltLeft KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash ContextMenu ControlRight AltRight Space CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter ShiftLeft KeyZ KeyX KeyC MetaLeft KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight`.split(' '));
const BLOCKED_REMAP = new Set([
  'Tab', 'CapsLock', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight',
  'AltLeft', 'AltRight', 'ContextMenu', 'NumLock', 'PrintScreen', 'ScrollLock',
  'ShiftLeft', 'ShiftRight', 'Escape', 'Backspace',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
]);
const LAYOUTS = new Set(['auto', 'azerty', 'qwerty']);
const STORAGE = 'tetrais.keyboard.v2';
const OLD_STORAGE = 'tetrais.keyboard.v1';
const MOVE_ACTIONS = new Set(['moveUp', 'moveLeft', 'moveRight', 'moveDown']);
const ROTATE_ACTIONS = new Set(['rotateX', 'rotateY', 'rotateZ']);
const DROP_ACTIONS = new Set(['hardDrop', 'softDrop']);
const ACTION_CAPTIONS = {
  moveUp: 'UP', moveLeft: 'LEFT', moveRight: 'RIGHT', moveDown: 'DOWN',
  rotateX: 'X', rotateY: 'Y', rotateZ: 'Z',
  hardDrop: 'HARD', softDrop: 'SOFT',
  togglePause: 'PAUSE', restart: 'RESET', toggleMusic: 'MUSIC', toggleSettings: 'MENU',
};
const FIXED = {
  Escape: 'Esc', Backquote: '`', Backspace: 'Bksp', Tab: 'Tab',
  CapsLock: 'Caps', Enter: 'Enter', Space: 'Space',
  ShiftLeft: 'Shift', ShiftRight: 'Shift',
  ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'AltGr',
  MetaLeft: 'Win', MetaRight: 'Win', ContextMenu: 'Menu',
  PrintScreen: 'PrtSc', ScrollLock: 'ScrLk', Pause: 'Pause',
  Insert: 'Ins', Home: 'Home', PageUp: 'PgUp', Delete: 'Del', End: 'End', PageDown: 'PgDn',
  ArrowUp: '\u2191', ArrowLeft: '\u2190', ArrowRight: '\u2192', ArrowDown: '\u2193',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  NumLock: 'Num', NumpadDivide: '/', NumpadMultiply: '*', NumpadSubtract: '-',
  NumpadAdd: '+', NumpadEnter: 'Enter', NumpadDecimal: '.',
};
const AZERTY = {
  KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',',
  Semicolon: 'M', Quote: '\u00f9', Comma: ';', Period: ':', Slash: '!',
};
// Upgrade only the complete former default map; preserve deliberate custom bindings.
const formerDefaults={...TETRAIS_DEFAULT_BINDINGS,moveDown:['ArrowDown','KeyZ'],rotateX:['KeyL'],rotateY:['KeyK'],rotateZ:['KeyJ'],hardDrop:['Space','Enter']};
const cloneDefaults = () => Object.fromEntries(
  Object.entries(TETRAIS_DEFAULT_BINDINGS).map(([name, codes]) => [name, [...codes]])
);

export class TetrAIsKeyboardManager {
  constructor(svg = null, { storageKey = STORAGE } = {}) {
    this.svg = null;
    this.keyElements = [];
    this.storageKey = storageKey;
    this.bindings = cloneDefaults();
    this.layoutMode = 'auto';
    this.layoutName = 'QWERTY';
    this.layoutSource = 'browser language fallback';
    this.layoutMap = null;
    this.load();
    if (svg) this.attachSVG(svg);
  }

  // The GameManager can use the bindings before the Controls tab opens.
  attachSVG(svg) {
    if (!svg || svg.namespaceURI !== 'http://www.w3.org/2000/svg') {
      throw new TypeError('Expected an inline <svg> element');
    }
    const elements = [...svg.querySelectorAll('[data-code]')];
    if (elements.length < 50 || elements.some(node => !SVG_CODES.has(node.dataset.code))) {
      throw new Error('This is not the expected interactive keyboard SVG');
    }
    this.svg = svg;
    this.keyElements = elements;
    this.render();
    return this;
  }

  detachSVG() { this.svg = null; this.keyElements = []; }

  async initialize() {
    await this.refreshLayout();
    return this;
  }

  load() {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(this.storageKey) ||
        localStorage.getItem(OLD_STORAGE) || 'null');
    } catch { return; }
    if (!saved || typeof saved !== 'object') return;
    if (LAYOUTS.has(saved.layoutMode)) this.layoutMode = saved.layoutMode;
    if (!saved.bindings || typeof saved.bindings !== 'object') return;
    const candidate = cloneDefaults();
    for (const [action, defaults] of Object.entries(candidate)) {
      const codes = saved.bindings[action];
      if (Array.isArray(codes) && codes.length === defaults.length &&
        codes.every(code => typeof code === 'string' && SVG_CODES.has(code))) {
        candidate[action] = [...codes];
      }
    }
    const all = Object.values(candidate).flat();
    if (new Set(all).size === all.length) {
      if (candidate.rotateX[0] === 'KeyJ' && candidate.rotateY[0] === 'KeyK' && candidate.rotateZ[0] === 'KeyL') {
        candidate.rotateX[0] = 'KeyL';
        candidate.rotateZ[0] = 'KeyJ';
      }
      this.bindings = Object.entries(formerDefaults).every(([action,codes])=>JSON.stringify(candidate[action])===JSON.stringify(codes))?cloneDefaults():candidate;
    }
  }

  persist() {
    try {
      localStorage.setItem(this.storageKey, this.exportConfig());
    } catch { /* Storage may be disabled in an embedded page. */ }
  }

  async setLayout(mode) {
    if (!LAYOUTS.has(mode)) throw new TypeError('Unsupported layout selection');
    this.layoutMode = mode;
    await this.refreshLayout();
    this.persist();
  }

  async refreshLayout() {
    this.layoutMap = null;
    if (this.layoutMode === 'auto') {
      try {
        if (navigator.keyboard?.getLayoutMap) {
          this.layoutMap = await navigator.keyboard.getLayoutMap();
        }
      } catch { this.layoutMap = null; }
    }
    if (this.layoutMode !== 'auto') {
      this.layoutName = this.layoutMode.toUpperCase();
      this.layoutSource = 'manual selection';
    } else if (this.layoutMap) {
      const q = this.layoutMap.get('KeyQ')?.toUpperCase();
      const w = this.layoutMap.get('KeyW')?.toUpperCase();
      this.layoutName = q === 'A' && w === 'Z' ? 'AZERTY' :
        q === 'Q' && w === 'W' ? 'QWERTY' : 'CUSTOM';
      this.layoutSource = 'physical keyboard map';
    } else {
      const locale = navigator.language || '';
      this.layoutName = /^fr(?:-|$)/i.test(locale) || /^(nl|de)-BE$/i.test(locale)
        ? 'AZERTY' : 'QWERTY';
      this.layoutSource = 'browser locale guess (not physical detection)';
    }
    this.render();
    return this.layoutName;
  }

  getLegend(code) {
    if (this.layoutMode === 'auto' && this.layoutMap &&
      (/^Key[A-Z]$/.test(code) || /^Digit[0-9]$/.test(code) ||
        ['Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'BracketLeft',
          'BracketRight', 'Backslash', 'Minus', 'Equal', 'Backquote'].includes(code))) {
      const value = this.layoutMap.get(code);
      if (typeof value === 'string' && value.length > 0 && value.length <= 3 &&
          !/[\u0000-\u001f]/.test(value)) return value.toLocaleUpperCase();
    }
    const mapped = this.layoutName === 'AZERTY' ? AZERTY : {};
    if (mapped[code]) return mapped[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return code.slice(-1);
    return FIXED[code] || code;
  }

  actionForCode(code) {
    for (const [action, codes] of Object.entries(this.bindings)) {
      if (codes.includes(code)) return action;
    }
    return null;
  }

  codesForAction(action) {
    return this.bindings[action] || [];
  }

  assign(action, slot, code) {
    if (!(action in this.bindings)) throw new Error('Unknown action');
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.bindings[action].length) {
      throw new Error('Unknown shortcut slot');
    }
    if (!SVG_CODES.has(code)) throw new Error('This key is not represented in the SVG');
    const old = this.bindings[action][slot];
    if (old === code) return code;
    if (BLOCKED_REMAP.has(code)) {
      throw new Error('Modifier/system keys cannot be newly assigned. Keep them at their existing defaults.');
    }
    const other = this.actionForCode(code);
    if (other) throw new Error(`${this.getLegend(code)} is assigned to ${TETRAIS_ACTION_LABELS[other][0]}. Clear the conflict first.`);
    this.bindings[action][slot] = code;
    this.persist();
    this.render();
    return code;
  }

  resetBindings() {
    this.bindings = cloneDefaults();
    this.persist();
    this.render();
  }

  setPressed(code, pressed) {
    if (!SVG_CODES.has(code) || !this.svg) return;
    this.svg.querySelector('#key-' + code)?.classList.toggle('is-active', !!pressed);
  }

  exportConfig() {
    return JSON.stringify({ version: 2, layoutMode: this.layoutMode, bindings: this.bindings }, null, 2);
  }

  render() {
    if (!this.svg) return;
    for (const node of this.keyElements) {
      const code = node.dataset.code;
      const legend = this.getLegend(code);
      const action = this.actionForCode(code);
      const modifier = code === 'ControlLeft' || code === 'ControlRight';
      node.classList.toggle('is-move', MOVE_ACTIONS.has(action));
      node.classList.toggle('is-rotate', ROTATE_ACTIONS.has(action));
      node.classList.toggle('is-drop', DROP_ACTIONS.has(action));
      node.classList.toggle('is-utility', !!action && !MOVE_ACTIONS.has(action) &&
        !ROTATE_ACTIONS.has(action) && !DROP_ACTIONS.has(action));
      node.classList.toggle('is-modifier', modifier);
      const desc = `${legend} (${code})${modifier ? ' - modifier: hold with a rotation key to reverse its axis' : action ? ' - ' + TETRAIS_ACTION_LABELS[action][0] : ''}`;
      node.setAttribute('aria-label', desc);
      const text = node.querySelector('.key-label');
      if (text) {
        text.textContent = legend;
        // V3 is a compact, newly drawn keyboard (standard face ~= 58 SVG units).
        const face = node.querySelector('.key-face');
        const width = face?.getBBox?.().width || 58;
        let size = legend.length <= 2 ? 22 : legend.length <= 4 ? 16 : 12;
        if (code.startsWith('Arrow')) size = 28;
        if (width < 85 && legend.length >= 5) size = 12;
        if (width < 70 && legend.length >= 6) size = 10;
        if (width > 150 && legend.length <= 5) size = 20;
        text.setAttribute('font-size', String(size));
      }
      const caption = node.querySelector('.key-action');
      if (caption) caption.textContent = action ? ACTION_CAPTIONS[action] : modifier ? 'INVERSE' : '';
      const tooltip = node.querySelector('title');
      if (tooltip) tooltip.textContent = desc;
    }
    const layoutTitle = this.svg.querySelector('#layout-name');
    if (layoutTitle) layoutTitle.textContent = this.layoutName;
    const footer = this.svg.querySelector('#footer-legend');
    if (footer) footer.textContent = 'MOVE: Arrows + ' + ['moveUp','moveLeft','moveRight','moveDown'].map(
      action => this.getLegend(this.bindings[action][1])).join('/') +
      '     ROTATE: ' + ['rotateX','rotateY','rotateZ'].map(action => this.getLegend(this.bindings[action][0])).join('/') + ' (+Ctrl inverse)     DROP: '+this.bindings.hardDrop.map(code=>this.getLegend(code)).join('/');
  }
}

// Shared across solo, local AI, turn-based AI and human 1v1 game instances.
export const tetraisKeyboard = new TetrAIsKeyboardManager();

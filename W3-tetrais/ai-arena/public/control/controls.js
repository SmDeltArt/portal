import { TetrAIsKeyboardManager, TETRAIS_ACTION_LABELS } from '../src/input/TetrAIsKeyboardManager.js';

const ASSET = {
  keyboard: new URL('../assets/controls/tetrais-keyboard-v3.svg', import.meta.url).href,
  mouse: new URL('../assets/controls/tetrais-mouse-controls.svg', import.meta.url).href,
  touch: new URL('../assets/controls/tetrais-touch-controls.svg', import.meta.url).href,
};
const STEPS = {
  mouse: [
    ['grab','Hold left to grab','Left-click on the falling piece or its projected landing ghost. Keep holding LEFT and drag to move relative to the camera. Release to keep the position.'],
    ['rotate','Direct right-click gestures','1 right-click = Z +90°; 2 rapid clicks = Y +90°; 3 = X +90°. Each gesture rotates only once, without preliminary rotations. Single/double clicks wait for the interval (250 ms default; Settings: 180–400 ms). Keep LEFT held to continue dragging. Optional Legacy mode cycles Z → Y → X immediately.'],
    ['orbit','Middle press + drag','Press down the middle mouse button (wheel click), then drag to orbit the camera. Not active while a piece is grabbed.'],
    ['zoom','Scroll the wheel','Scroll to zoom the camera in or out. Zoom is intentionally disabled during piece dragging.'],
  ],
  touch: [
    ['touch-grab','Touch, hold + drag','Touch and hold the active piece or projected ghost, then move your finger past the configured drag threshold. Release to position; do not just tap empty screen.'],
    ['dpad','Direction pad','Tap a direction arrow, hold for repeats with optional acceleration, or drag between the direction buttons.'],
    ['rotate','Rotate X / Y / Z','Use the three rotation buttons. In Settings, Rotation drag enables continuous rotational sweeps over the buttons.'],
    ['orbit','Camera orbit','Use the floating orbit control to change the camera angle without moving the piece.'],
    ['zoom','Camera zoom','Use the floating zoom control to get closer to or further from the grid.'],
  ],
};

export class TetrAIsControlsDemoManager {
  constructor() {
    this.tab = 'keyboard';
    this.diagramZoom = { keyboard: 1, mouse: 1, touch: 1 };
    this.keyboard = new TetrAIsKeyboardManager();
    this.armed = null;
    this.svg = null;
    this.selectedControl = null;
    this.view = document.querySelector('#diagram-view');
    this.status = document.querySelector('#status');
    this.source = document.querySelector('#layout-source');
    this.list = document.querySelector('#action-list');
    this.layout = document.querySelector('#layout-select');
    this.cards = document.querySelector('#pointer-cards');
    this.pointerDetail = document.querySelector('#pointer-detail');
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleBridgeMessage = this.handleBridgeMessage.bind(this);
    window.addEventListener('message', this.handleBridgeMessage);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    window.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', () => this.keyboard.svg?.querySelectorAll('.key.is-active').forEach(el => el.classList.remove('is-active')));
    this.setupEvents();
    this.reportHeight = this.reportHeight.bind(this);
    this.resizeObserver = new ResizeObserver(() => this.reportHeight());
    this.resizeObserver.observe(document.querySelector('main'));
    window.addEventListener('resize', this.reportHeight);
    requestAnimationFrame(() => this.reportHeight());
  }

  setDiagramZoom(value) {
    const zoom = this.diagramZoom[this.tab] = Math.max(1, Math.min(2, Math.round(value * 4) / 4));
    document.getElementById('keyboard-zoom-level').textContent = zoom.toFixed(2) + '×';
    document.getElementById('keyboard-zoom-out').disabled = zoom === 1;
    document.getElementById('keyboard-zoom-in').disabled = zoom === 2;
    if (this.svg) this.svg.style.width = (zoom * 100) + '%';
    requestAnimationFrame(() => this.reportHeight());
  }

  setupEvents() {
    document.getElementById('keyboard-zoom-out').addEventListener('click', () => this.setDiagramZoom(this.diagramZoom[this.tab] - .25));
    document.getElementById('keyboard-zoom-in').addEventListener('click', () => this.setDiagramZoom(this.diagramZoom[this.tab] + .25));
    document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => this.showTab(btn.dataset.tab)));
    this.list.addEventListener('click',e => {
      const btn=e.target.closest('[data-action][data-slot]');
      if (btn) this.arm(btn.dataset.action, Number(btn.dataset.slot));
    });
    this.layout.addEventListener('change',async e => {
      await this.keyboard.setLayout(e.target.value);
      this.postToParent('layout', { mode: e.target.value });
      this.armed=null;
      this.refreshBindings();
      this.showStatus('Displayed key legends changed. Your physical key bindings did not move.');
    });
    document.querySelector('#refresh-layout').addEventListener('click',async () => {
      await this.keyboard.refreshLayout();this.refreshBindings();
      this.showStatus('Layout detected: '+this.keyboard.layoutName+' ('+this.keyboard.layoutSource+').');
    });
    document.querySelector('#reset').addEventListener('click',() => {
      this.keyboard.resetBindings();this.postToParent('reset');this.armed=null;this.refreshBindings();
      this.showStatus('Bindings reset to the requested defaults.');
    });
    document.querySelector('#copy').addEventListener('click',async () => {
      const json=this.keyboard.exportConfig();
      try{await navigator.clipboard.writeText(json);this.showStatus('Keyboard configuration copied.');}
      catch{
        const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='tetrais-keyboard-config.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),1500);this.showStatus('Clipboard unavailable: JSON was downloaded.');
      }
    });
    this.cards.addEventListener('click',e => {
      const card=e.target.closest('[data-control]');
      if(card)this.selectPointerControl(card.dataset.control);
    });
  }

  async showTab(tab) {
    if (!ASSET[tab]) return;
    const request = this.svgRequest = (this.svgRequest || 0) + 1;
    this.view.removeAttribute('data-diagram');
    this.tab=tab;this.armed=null;this.selectedControl=null;
    document.getElementById('keyboard-zoom').setAttribute('aria-label', tab + ' visualization zoom');
    document.getElementById('keyboard-zoom-out').setAttribute('aria-label', 'Zoom ' + tab + ' out');
    document.getElementById('keyboard-zoom-in').setAttribute('aria-label', 'Zoom ' + tab + ' in');
    document.querySelectorAll('[data-tab]').forEach(btn=>{
      const active=btn.dataset.tab===tab;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));
    });
    document.querySelector('#keyboard-panel').classList.toggle('hidden',tab!=='keyboard');
    document.querySelector('#pointer-panel').classList.toggle('hidden',tab==='keyboard');
    document.querySelector('#figure').classList.toggle('keyboard-view',tab==='keyboard');
    document.querySelector('#visual-tip').textContent=tab==='keyboard'
      ? 'Keyboard: choose a binding then press a key or click a keycap. The diagram scales to fit this panel.'
      : tab==='mouse'
      ? 'Mouse: select the colored buttons or middle-press hotspot on the diagram for a quick explanation.'
      : 'Touch: select the hand, direction pad, rotation buttons, or floating camera controls.';
    if (tab!=='keyboard') this.keyboard.detachSVG();
    try {
      const res=await fetch(ASSET[tab]);
      if (!res.ok) throw new Error('HTTP '+res.status);
      const parsed=new DOMParser().parseFromString(await res.text(),'image/svg+xml');
      if (request !== this.svgRequest) return;
      if (parsed.querySelector('parsererror'))throw new Error('Invalid SVG');
      this.svg=document.importNode(parsed.documentElement,true);
      this.view.replaceChildren(this.svg);
      this.setDiagramZoom(this.diagramZoom[tab]);
      this.svg.addEventListener('click',e=>{
        if(this.tab==='keyboard'){
          const key=e.target.closest('[data-code]');if(key)this.applyBinding(key.dataset.code);
        }else{
          const hit=e.target.closest('[data-control]');if(hit)this.selectPointerControl(hit.dataset.control);
        }
      });
      this.svg.addEventListener('keydown',e=>{
        if(e.key!=='Enter'&&e.key!==' ')return;
        const hit=e.target.closest?.('[data-control], [data-code]');
        if (!hit) return;
        e.preventDefault(); e.stopPropagation();
        if(this.tab==='keyboard')this.applyBinding(hit.dataset.code);
        else this.selectPointerControl(hit.dataset.control);
      });
      if(tab==='keyboard'){
        this.svg.querySelectorAll('[data-code]').forEach(key => {
          key.setAttribute('tabindex', '0');
          key.setAttribute('role', 'button');
        });
        this.keyboard.attachSVG(this.svg);
        await this.keyboard.initialize();
        this.refreshBindings();this.showStatus('Keyboard ready. Choose a binding and press the replacement key. Escape cancels.');
      }else{
        this.source.textContent='Mouse + Touch · visual guide';
        document.querySelector('#pointer-title').textContent=tab==='mouse'?'Mouse controls':'Touch & mobile controls';
        const labels = new Map(STEPS[tab].map(([control, title, description]) => [control, title + ': ' + description]));
        this.svg.querySelectorAll('[data-control]').forEach(hit => {
          hit.setAttribute('tabindex', '0');
          hit.setAttribute('role', 'button');
          hit.setAttribute('aria-label', labels.get(hit.dataset.control) || hit.dataset.control);
        });
        this.cards.replaceChildren();
        for(const [control,title,description] of STEPS[tab]){
          const card=document.createElement('button');card.type='button';card.className='card';card.dataset.control=control;
          const strong=document.createElement('strong');strong.textContent=title;
          const body=document.createElement('span');body.textContent=description;
          card.append(strong,body);this.cards.append(card);
        }
        this.selectPointerControl(STEPS[tab][0][0]);
      }
      if (request === this.svgRequest) this.view.dataset.diagram = tab;
    } catch(error){
      this.view.textContent='Could not load SVG: '+error.message+'. Serve this folder over HTTP (VS Code Live Server).';
      this.showStatus('SVG failed to load.');
    }
  }

  reportHeight() {
    this.postToParent('resize', { height: Math.ceil(document.querySelector('main').getBoundingClientRect().height) });
  }

  postToParent(type, detail = {}) {
    if (window.parent !== window) {
      window.parent.postMessage({ channel: 'tetrais-controls-v3', type, ...detail }, '*');
    }
  }
  handleBridgeMessage(event) {
    if (event.source !== window.parent) return;
    if (event.data?.channel === 'tetrais-controls-v3' && event.data.type === 'parent-hello') {
      this.postToParent('ready');
      this.reportHeight();
    } else if (event.data?.channel === 'tetrais-controls-v3' && event.data.type === 'error') {
      this.showStatus(event.data.message || 'Could not sync the keyboard setting.', 'error');
    }
  }
  showStatus(msg,kind=''){this.status.textContent=msg;this.status.className=kind;}
  refreshBindings(){
    this.list.replaceChildren();
    for (const [action,[label,short]] of Object.entries(TETRAIS_ACTION_LABELS)){
      const row=document.createElement('div');row.className='row';row.dataset.kind=action.startsWith('move')?'move':action.startsWith('rotate')?'rotate':action.endsWith('Drop')?'drop':'utility';
      const left=document.createElement('span');left.className='row-label';left.textContent=short+' · '+label;
      const right=document.createElement('span');right.className='row-actions';
      this.keyboard.codesForAction(action).forEach((code,slot)=>{
        const btn=document.createElement('button');btn.type='button';btn.className='binding';btn.dataset.action=action;btn.dataset.slot=String(slot);
        btn.textContent=this.keyboard.getLegend(code);btn.title='Replace '+label+' ('+code+')';
        const active=this.armed?.action===action&&this.armed.slot===slot;
        btn.classList.toggle('armed',!!active);btn.setAttribute('aria-pressed',String(active));right.append(btn);
      });
      row.append(left,right);this.list.append(row);
    }
    this.layout.value=this.keyboard.layoutMode;
    this.source.textContent=this.keyboard.layoutName+' · '+this.keyboard.layoutSource;
    if(this.keyboard.svg){
      this.keyboard.svg.querySelectorAll('.key.is-selected').forEach(key=>key.classList.remove('is-selected'));
      if(this.armed){const code=this.keyboard.codesForAction(this.armed.action)[this.armed.slot];
        this.keyboard.svg.querySelector('#key-'+code)?.classList.add('is-selected');}
    }
  }
  arm(action,slot){
    if(this.armed?.action===action&&this.armed.slot===slot){this.armed=null;this.showStatus('Rebinding cancelled.');}
    else{this.armed={action,slot};this.showStatus('Remapping '+TETRAIS_ACTION_LABELS[action][0]+': press a physical key or click a keycap. Escape cancels.','armed');}
    this.refreshBindings();
  }
  rotationShortcutHelp() {
    const shortcuts = ['X', 'Y', 'Z'].map(axis =>
      'Ctrl + ' + this.keyboard.getLegend(this.keyboard.codesForAction('rotate' + axis)[0]) + ' = Rotate \u2212' + axis
    );
    return 'Hold either Ctrl key to reverse rotation: ' + shortcuts.join('; ') + '.';
  }

  applyBinding(code){
    if (!this.armed && (code === 'ControlLeft' || code === 'ControlRight')) {
      this.showStatus(this.rotationShortcutHelp());
      return;
    }
    if(!this.armed){const action=this.keyboard.actionForCode(code);
      this.showStatus(this.keyboard.getLegend(code)+' ('+code+') → '+(action?TETRAIS_ACTION_LABELS[action][0]:'not assigned')+'. Select a binding to change it.');return;}
    try{
      const {action,slot}=this.armed;
      this.keyboard.assign(action,slot,code);this.postToParent('assign',{action,slot,code});this.armed=null;this.refreshBindings();
      this.showStatus(TETRAIS_ACTION_LABELS[action][0]+' is now '+this.keyboard.getLegend(code)+' ('+code+'). Saved locally.');
    }catch(error){this.showStatus(error.message,'error');}
  }
  selectPointerControl(control){
    const step=STEPS[this.tab]?.find(([key])=>key===control);
    if(!step)return;
    this.selectedControl=control;
    this.pointerDetail.textContent=step[1]+': '+step[2];
    this.cards.querySelectorAll('.card').forEach(card=>card.classList.toggle('active',card.dataset.control===control));
    this.svg?.querySelectorAll('[data-control]').forEach(el=>el.classList.toggle('is-selected',el.dataset.control===control));
  }
  handleKeyDown(event){
    if(this.tab!=='keyboard'||!this.keyboard.svg)return;
    const modifier = event.code === 'ControlLeft' || event.code === 'ControlRight';
    if (modifier) this.keyboard.setPressed(event.code, true);
    if(this.armed){
      if(event.code==='Escape'){
        event.preventDefault();event.stopImmediatePropagation();this.armed=null;this.refreshBindings();this.showStatus('Remapping cancelled.');return;
      }
      if(event.ctrlKey||event.altKey||event.metaKey){event.preventDefault();event.stopImmediatePropagation();this.showStatus('Use one physical key, without Ctrl/Alt/Meta.','error');return;}
      event.preventDefault();event.stopImmediatePropagation();this.applyBinding(event.code);return;
    }
    if (modifier) {
      this.showStatus(this.rotationShortcutHelp());
      return;
    }
    if(event.target.closest?.('button, input, textarea, select, [contenteditable]')||event.altKey||event.metaKey)return;
    const action=this.keyboard.actionForCode(event.code);
    const inverse = event.ctrlKey && action?.startsWith('rotate');
    if (event.ctrlKey && !inverse) return;
    this.keyboard.setPressed(event.code,true);
    if(action){
      event.preventDefault();
      const label = inverse ? 'Rotate \u2212' + action.slice(-1) : TETRAIS_ACTION_LABELS[action][0];
      this.showStatus((inverse ? 'Ctrl + ' : '') + this.keyboard.getLegend(event.code)+' → '+label+' (preview only)');
    }
  }
  handleKeyUp(event){if(this.tab==='keyboard')this.keyboard.setPressed(event.code,false);}
}

const demo = new TetrAIsControlsDemoManager();
demo.showTab('keyboard').then(() => demo.postToParent('ready'));

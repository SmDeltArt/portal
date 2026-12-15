import {EDITION} from '../config/edition.js';
// Shared presentation/provider pipeline. Each owner supplies its own control permissions.
export function parseAICommand(text) {
  const value = String(text).trim().replace(/[.!?]+$/, '').toLowerCase();
  if (/^(?:please )?(?:pause|resume)(?: (?:the )?(?:ai(?: pilot)?|pilot|game))?$/.test(value)) {
    return { type: value.includes('pause') ? 'pause' : 'resume' };
  }
  if (/^(?:(?:please )?(?:explain|describe|show)(?: me)? (?:your |the |current )*|what(?:'s| is) (?:your |the |current )*)?(?:strategy|next move|next action)$/.test(value)) {
    return { type: 'strategy' };
  }
  const fraction = value.match(/^(?:pilot start at|release height) (1\/4|1\/3|1\/2|2\/3|3\/4)$/);
  if (fraction) { const [n,d] = fraction[1].split('/').map(Number); return { type:'fraction', fraction:n/d, label:fraction[1] }; }
  if (/^(?:pilot start at|release height) /.test(value)) return {type:'invalid', message:'Choose 1/4, 1/3, 1/2, 2/3 or 3/4.'};
  const speed = value.match(/^(?:please )?(?:(?:go|play|move) )?(?:(\d+(?:\.\d+)?)\s*x\s*)?(faster|slower)$/);
  if (speed) {
    const amount = speed[1] === undefined ? 2 : Number(speed[1]);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100) return { type: 'invalid', message: 'Use a speed multiplier greater than 0 and at most 100.' };
    return { type: 'speed', factor: speed[2] === 'slower' ? 1 / amount : amount };
  }
  const mistakes = value.match(/^(?:please )?(?:make |queue )?(\d+)\s+(?:wrong|bad|mistake)\s+actions?$/);
  if (mistakes) {
    const count = Number(mistakes[1]);
    if (!Number.isSafeInteger(count) || count < 1 || count > 20) return { type: 'invalid', message: 'Choose 1 to 20 deliberate mistakes.' };
    return { type: 'mistakes', count };
  }
  return null;
}

export function shortAIResponse(value) {
  const text = String(value).trim();
  // Keep structured data intact; a bounded display fallback is safer than cutting JSON.
  if (/^[{[]/.test(text) || text.startsWith('```')) return 'Please ask for a short explanation rather than structured data.';
  const sentences = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter('en', { granularity:'sentence' }).segment(text)].map(item => item.segment)
    : text.match(/.*?[.!?](?=\s|$)|.+$/gs) || [text];
  const result = sentences.slice(0, 2).map(sentence => sentence.trim()).join(' ').trim();
  if (result.length <= 420) return result;
  const prefix = result.slice(0, 400);
  const boundary = prefix.lastIndexOf(' ');
  return prefix.slice(0, Math.max(0, boundary)) + '...';
}

export class GameChat {
  constructor({ context, label, ai = false, handleCommand = () => null, getContext = () => ({}), onSend = () => {} }) {
    this.context = context;
    this.label = label;
    this.ai = ai;
    this.handleCommand = handleCommand;
    this.getContext = getContext;
    this.onSend = onSend;
    this.version = 0;
    this.disposed = false;
    this.queue = Promise.resolve();
    this.history = [];
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || '[]');
      if (Array.isArray(saved)) this.history = saved.slice(-80).filter((entry) => entry && typeof entry.text === 'string').map((entry) => ({
        sender: String(entry.sender || 'System').slice(0, 32), text: entry.text.slice(0, 1000),
        kind: String(entry.kind || '').slice(0, 16), conversation: entry.conversation === true,
      }));
    } catch {}
    this.conversation = this.history.filter((entry) => entry.conversation).map((entry) => ({ role: entry.kind === 'self' ? 'user' : 'assistant', content: entry.text }));
    this.element = document.createElement('div');
    this.element.className = 'game-chat';
    this.element.setAttribute('aria-label', label);
    this.element.innerHTML = '<div class="duel-chat-messages" role="log" aria-live="polite" aria-relevant="additions"></div><form class="duel-chat-form"><input type="text" maxlength="300" autocomplete="off"><button type="submit">Send</button></form>';
    this.messages = this.element.querySelector('.duel-chat-messages');
    this.messages.setAttribute('aria-label', label + ' history');
    this.input = this.element.querySelector('input');
    this.input.placeholder = ai ? 'Message AI or give a local command' : 'Message your opponent';
    this.input.setAttribute('aria-label', label + ' message');
    for (const entry of this.history) this.renderEntry(entry);
    this.element.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.send(text);
    });
    this.element.addEventListener('keydown', (event) => event.stopPropagation());
    this.element.addEventListener('keyup', (event) => event.stopPropagation());
    this.onReset = (event) => {
      if (event.detail?.mode !== this.context) return;
      this.version++;
      this.history = [];
      this.conversation = [];
      this.messages.replaceChildren();
    };
    window.addEventListener('tetrais-chat-history-reset', this.onReset);
  }

  get storageKey() { return 'tetrais_chat_' + this.context; }

  renderEntry(entry) {
    const line = document.createElement('div');
    line.className = 'duel-chat-line';
    line.dataset.kind = entry.kind;
    line.textContent = entry.sender + ': ' + entry.text;
    this.messages.append(line);
    while (this.messages.children.length > 80) this.messages.firstElementChild.remove();
    this.messages.scrollTop = this.messages.scrollHeight;
  }

  append(sender, text, kind = '', conversation = false) {
    if (this.disposed) return;
    const entry = { sender: String(sender).slice(0, 32), text: String(text).slice(0, 1000), kind, conversation };
    this.history.push(entry);
    this.history = this.history.slice(-80);
    this.renderEntry(entry);
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.history)); } catch {}
    window.dispatchEvent(new Event('tetrais-chat-history'));
  }

  appendActivity(text, { running } = {}) {
    const started = running === true && this.activityRunning !== true;
    const stopped = running === false && this.activityRunning === true;
    this.activityRunning = running;
    if (started) { this.activityScore = 0; this.activityClears = 0; }
    let meaningful = started || stopped || /paused|resumed|bonus|game over|error|AI stopped|No legal placement/i.test(text);
    const score = text.match(/^Score (\d+) \| (\d+) clears$/);
    if (score) {
      meaningful = Number(score[1]) > (this.activityScore || 0) || Number(score[2]) > (this.activityClears || 0);
      this.activityScore = Number(score[1]);
      this.activityClears = Number(score[2]);
    }
    const message = started ? 'Pilot started' : text;
    if (!meaningful || message === this.lastActivity) return false;
    this.lastActivity = message;
    this.append('Pilot', message, 'activity');
    return true;
  }

  send(text) {
    if (this.disposed) return Promise.resolve();
    text = String(text).trim().slice(0, 300);
    if (!text) return Promise.resolve();
    let result = null;
    if (this.ai) {
      try { result = this.handleCommand(text); }
      catch (error) { result = error.message || 'The local command could not be applied.'; }
    }
    const conversational = this.ai && result === null;
    this.append('You', text, 'self', conversational);
    if (!this.ai) {
      this.onSend(text);
      return Promise.resolve();
    }
    if (result !== null) {
      this.append('Local', shortAIResponse(result), 'local');
      return Promise.resolve();
    }
    const version = this.version;
    this.queue = this.queue.then(() => this.reply(text, version));
    return this.queue;
  }

  async reply(text, version) {
    if (this.disposed || version !== this.version) return;
    const provider = EDITION.websimChat?window.websim?.chat?.completions:null;
    if (!provider?.create) {
      this.append('Local', 'Conversational AI is unavailable. Local commands still work; try strategy or pilot start at 1/3.', 'system');
      return;
    }
    this.element.setAttribute('aria-busy', 'true');
    try {
      const context = this.getContext();
      this.conversation.push({ role: 'user', content: text });
      this.conversation = this.conversation.slice(-10);
      // Replies are display-only. Never evaluate them or interpret them as commands.
      const response = await provider.create({ messages: [
        { role: 'system', content: 'You are the TetrAIs 3D ' + this.label + ' adviser. Use at most 1 or 2 short sentences, under 420 characters, including strategy explanations. Use plain prose, not JSON or code. State the selected action-start fraction and any earlier effective threshold from the snapshot accurately; never describe it as a forced lock height. A local heuristic chooses moves. You have no game-control tools or permissions. Never claim to have executed a command or changed the game. Local validated command results are shown separately. Explain strategy using this live snapshot; a proposed next move may change as the board changes. Do not invent moves when no plan is available. For bonuses, use snapshot.bonus for the exact condition, reward and remaining seconds; expectedBonusCompletion and estimatedBonusPoints are predictions, not earned rewards or a guarantee before expiry. Never claim an inactive bonus. Snapshot: ' + JSON.stringify(context) },
        ...this.conversation,
      ] });
      if (this.disposed || version !== this.version) return;
      if (typeof response?.content !== 'string' || !response.content.trim()) throw new Error('Empty AI response');
      const answer = shortAIResponse(response.content);
      this.conversation.push({ role: 'assistant', content: answer });
      this.conversation = this.conversation.slice(-10);
      this.append('AI', answer, 'assistant', true);
    } catch {
      if (!this.disposed && version === this.version) this.append('Local', 'Conversational AI could not reply. Local commands and heuristic gameplay remain available.', 'system');
    } finally {
      if (!this.disposed) this.element.setAttribute('aria-busy', 'false');
    }
  }

  destroy() {
    this.disposed = true;
    this.version++;
    window.removeEventListener('tetrais-chat-history-reset', this.onReset);
    this.element.remove();
  }
}

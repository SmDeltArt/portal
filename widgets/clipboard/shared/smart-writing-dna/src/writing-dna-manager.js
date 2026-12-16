import { WRITING_DNA, WRITING_PURPOSES } from './writing-dna-core.js';
import { resolveConsumerDNA } from './writing-dna-adapter.js';

export class WritingDNAManager {
  constructor(container, { getState, onChange, onError, documentScope = false }) {
    this.container = container;
    this.getState = getState;
    this.onChange = onChange;
    this.onError = onError;
    this.documentScope = documentScope;
    this.controls = new Map();
    this._boundChange = (event) => {
      const field = event.target.dataset.writingDna;
      if (!this.controls.has(field)) return;
      try {
        this.onChange(field, event.target.value || null);
        this.refresh();
      } catch (error) {
        this.onError(error);
      }
    };
  }

  init() {
    this.root = this.container.ownerDocument.createElement('details');
    this.root.className = 'writing-dna-settings';
    const summary = this.container.ownerDocument.createElement('summary');
    summary.className = 'writing-dna-summary';
    const title = this.container.ownerDocument.createElement('span');
    title.className = 'writing-dna-title';
    title.textContent = 'BenDes Writing DNA';
    const chevron = this.container.ownerDocument.createElement('span');
    chevron.className = 'writing-dna-chevron';
    chevron.textContent = '\u25b6';
    chevron.setAttribute('aria-hidden', 'true');
    summary.append(title, chevron);
    this.root.append(summary);
    this.body = this.container.ownerDocument.createElement('div');
    this.body.className = 'writing-dna-body';
    this.root.append(this.body);
    const modes = [['', 'Inherit'], ...Object.entries(WRITING_DNA).map(([key, name]) => [key, `${key} ${name}`])];
    this._addSelect('appMode', 'Application default', modes);
    if (this.documentScope) this._addSelect('documentMode', 'Document override', modes);
    this._addSelect('selectionOverride', this.documentScope ? 'Selection override' : 'Request override', modes);
    this._addSelect('purpose', 'Purpose suggestion', [
      ['', 'Default suggestion'],
      ...Object.entries(WRITING_PURPOSES).map(([key, [name]]) => [key, name]),
    ]);
    this.output = this.container.ownerDocument.createElement('output');
    this.output.className = 'writing-dna-status';
    this.body.append(this.output);
    this.root.addEventListener('change', this._boundChange);
    this.container.append(this.root);
    this.refresh();
    return this;
  }

  _addSelect(field, title, values) {
    const doc = this.container.ownerDocument;
    const label = doc.createElement('label');
    label.className = 'writing-dna-row';
    const caption = doc.createElement('span');
    caption.className = 'writing-dna-label';
    caption.textContent = title;
    label.append(caption);
    const select = doc.createElement('select');
    select.className = 'writing-dna-select';
    select.dataset.writingDna = field;
    select.setAttribute('aria-label', `Writing DNA ${title.toLowerCase()}`);
    for (const [value, text] of values) {
      const option = doc.createElement('option');
      option.value = value;
      option.textContent = text;
      select.append(option);
    }
    label.append(select);
    this.body.append(label);
    this.controls.set(field, select);
  }

  refresh() {
    const state = this.getState();
    for (const [field, control] of this.controls) {
      control.value = state[field] || '';
      control.disabled = (field === 'documentMode' && state.documentEnabled === false)
        || (field === 'selectionOverride' && state.selectionEnabled === false);
    }
    const resolution = resolveConsumerDNA(state);
    this.output.textContent = `${resolution.mode} ${WRITING_DNA[resolution.mode]} (${resolution.source}). Changes do not send AI requests.`;
  }

  cleanup() {
    this.root?.removeEventListener('change', this._boundChange);
    this.root?.remove();
    this.controls.clear();
  }
}

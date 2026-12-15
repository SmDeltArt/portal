// Presentation consumes validated engine cues. Media never drives match time.
export class StreamPreviewManager {
  constructor(options) { this.init(options); }
  init({ startPractice } = {}) {
    this._boundHandlers = [];
    this.urls = new Map(); this.enabled = true; this.muted = true; this.gestured = false;
    this.lastIndex = -1;
    const panel = document.createElement('section');
    panel.className = 'stream-controls';
    panel.innerHTML = `<h2>Presenter desk</h2>
      <p>Optional local clips. Playback remains independent of the match.</p>
      <details><summary>Optional local presenter clips</summary>
      <p>No avatar required. Choose prerecorded videos from this device; clips stay local.</p>
      <label>Intro video<input type="file" data-clip="intro" accept="video/*"></label>
      <label>Scoring video<input type="file" data-clip="scoring" accept="video/*"></label>
      <label>Result video<input type="file" data-clip="result" accept="video/*"></label>
      <label>Corner<select id="presenterCorner"><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option><option value="top-right">Top right</option><option value="top-left">Top left</option></select></label>
      <label><input id="presenterCircle" type="checkbox"> Circular crop</label>
      <label><input id="presenterMute" type="checkbox" checked> Mute presenter</label>
      <label><input id="presenterEnabled" type="checkbox" checked> Enable presenter</label>
      <button type="button" id="presenterPlay">Play intro / enable media</button>
      <p id="presenterStatus" role="status">Presenter off until a user gesture. No soundtrack loaded.</p></details>`;
    this.panel = panel;
    const stage = document.createElement('aside'); stage.className = 'presenter bottom-right'; stage.hidden = true;
    this.video = document.createElement('video'); this.video.playsInline = true; this.video.muted = true;
    this.video.controls = true; this.video.preload = 'metadata';
    stage.append(this.video); this.stage = stage;
    document.querySelector('header').after(panel);
    document.body.append(stage);
    this.caption = document.createElement('p'); this.caption.className = 'stream-caption'; this.caption.setAttribute('aria-live','polite');
    this.caption.textContent = 'Race to 1,000 · Ready for offline practice';
    // Keep the broadcast stage above the optional desk/replay controls.
    const boards = document.querySelector('.boards');
    document.querySelector('header').after(this.caption);
    this.caption.after(boards);
    for (const input of panel.querySelectorAll('[data-clip]')) this.listen(input, 'change', () => {
      const key = input.dataset.clip, old = this.urls.get(key); if (old) URL.revokeObjectURL(old);
      this.urls.delete(key);
      const file = input.files[0];
      if (file && file.type.startsWith('video/')) this.urls.set(key, URL.createObjectURL(file));
    });
    this.listen(panel.querySelector('#presenterPlay'), 'click', () => { this.gestured = true; this.play('intro'); });
    this.listen(panel.querySelector('#presenterCorner'), 'change', e => { stage.className = 'presenter '+e.target.value; stage.classList.toggle('circle',panel.querySelector('#presenterCircle').checked); });
    this.listen(panel.querySelector('#presenterCircle'), 'change', e => stage.classList.toggle('circle',e.target.checked));
    this.listen(panel.querySelector('#presenterMute'), 'change', e => { this.muted = e.target.checked; this.video.muted = this.muted; });
    this.listen(panel.querySelector('#presenterEnabled'), 'change', e => { this.enabled = e.target.checked; if (!this.enabled) { this.video.pause(); stage.hidden = true; } });
    this.status = panel.querySelector('#presenterStatus');
    this.listen(window, 'pagehide', () => this.cleanup());
  }
  listen(target, type, handler) {
    target.addEventListener(type, handler);
    this._boundHandlers.push({ target, type, handler });
  }
  cleanup() {
    this.video.pause();
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    for (const { target, type, handler } of this._boundHandlers) target.removeEventListener(type, handler);
    this._boundHandlers = [];
    this.panel.remove(); this.stage.remove(); this.caption.remove();
  }
  play(track) {
    if (!this.gestured || !this.enabled || !this.urls.has(track)) return;
    this.video.src = this.urls.get(track); this.video.muted = this.muted; this.stage.hidden = false;
    this.video.play().catch(() => { this.status.textContent = 'Use the video Play control to start the local clip.'; });
    this.status.textContent = 'Local presenter · '+track;
  }
  cues(events, { effects = true } = {}) {
    const latest = events.at(-1)?.index ?? -1;
    if (latest < this.lastIndex || !events.length) {
      this.lastIndex = -1; // Replay scrub/restart.
      this.caption.textContent = 'Race to 1,000 · Ready for the next clear';
    }
    for (const e of events.filter(e => e.index > this.lastIndex)) {
      if (e.type === 'clear') {
        const c = e.detail.cleared;
        const combo = [['X',c.linesClearedX],['Y layers',c.layersClearedY],['Z',c.linesClearedZ]].filter(([,count])=>count).map(([axis,count])=>count+' '+axis).join(' + ');
        this.caption.textContent = e.player+' +'+e.detail.points+' · '+combo+(c.perpendicularCleared ? ' · perpendicular combo' : '')+' · score '+e.detail.score;
      }
      if (e.type === 'bonus') this.caption.textContent = e.player+' · '+e.multiplier+'× bonus · '+e.points+' points';
      if (e.type === 'finish') this.caption.textContent = 'Finish · '+e.reason+' · '+(e.winner === 'draw' ? 'Draw' : e.winner ? e.winner+' wins' : 'No winner')+' · '+e.scores.join(' / ');
      if (effects && ['clear','bonus'].includes(e.type)) this.play('scoring');
      if (effects && e.type === 'finish') this.play('result');
    }
    this.lastIndex = latest;
  }
}

// TetrAIs 3D Web Audio Sound & Speech Manager
import { FX_PRESETS } from './presets.js';
import { FX_EVENTS, PULSE_STYLES, BPM_CHOICES, bpmForGameSpeed } from './fx-config.js';

// AudioBuffers are reusable across contexts. Keep only the known short event FX,
// bounded independently of each manager's four-entry pulse cache.
const sharedDecodedFX = new Map();
const sharedFXLoads = new Map();
const eventSources = new Set(FX_EVENTS.map(event => event.src));
const cacheKey = (context, src) => (context.sampleRate || 48000) + ':' + src;

export class ChordGenerator {
  constructor(audioContext, soundManager) {
    this.audioContext = audioContext;
    this.soundManager = soundManager;
    this.isPlaying = false;
    this.currentChordIndex = 0;
    this.chords = [
      { name: 'TM', frequencies: [261.63, 329.63, 392.0], duration: 0.6 },
      { name: 'TMM', frequencies: [293.66, 349.23, 440.0], duration: 0.6 },
      { name: 'TU', frequencies: [220.0, 261.63, 329.63], duration: 0.6 },
      { name: 'LU', frequencies: [174.61, 220.0, 261.63], duration: 0.6 },
      { name: 'LU', frequencies: [196.0, 246.94, 293.66], duration: 0.6 },
      { name: 'LU', frequencies: [196.0, 246.94, 293.66], duration: 0.6 },
      { name: 'TMM', frequencies: [293.66, 349.23, 440.0], duration: 0.6 },
    ];
    this.tempo = 1;
    this.chordVolume = 0.075;
    this.timer = null;
    this.oscillators = new Set();
  }

  start() {
    if (this.isPlaying || this.soundManager?.pulse) return;
    this.isPlaying = true;
    this.playNextChord();
  }

  stop() {
    this.isPlaying = false;
    for (const osc of this.oscillators) { try { osc.stop(); } catch {} }
    this.oscillators.clear();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setTempo(multiplier) {
    this.tempo = Math.max(0.2, multiplier);
  }

  playChord(chord) {
    if (!this.audioContext || this.soundManager?.fxMuted) return;
    try {
      const now = this.audioContext.currentTime;
      const gainNode = this.audioContext.createGain();
      const effectiveVolume = this.chordVolume;

      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.linearRampToValueAtTime(effectiveVolume, now + 0.1);
      gainNode.connect(this.soundManager.pulseGain);

      chord.frequencies.forEach((freq) => {
        const osc = this.audioContext.createOscillator();
        this.oscillators.add(osc);
        osc.onended = () => { osc.disconnect(); this.oscillators.delete(osc); };
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.connect(gainNode);
        osc.start(now);
        gainNode.gain.linearRampToValueAtTime(
          0.001,
          now + chord.duration / this.tempo - 0.1
        );
        osc.stop(now + chord.duration / this.tempo);
      });
    } catch (e) {
      // Audio context might not be running yet
    }
  }

  playNextChord() {
    if (!this.isPlaying) return;
    const chord = this.chords[this.currentChordIndex];
    this.playChord(chord);
    this.currentChordIndex =
      (this.currentChordIndex + 1) % this.chords.length;
    this.timer = setTimeout(
      () => this.playNextChord(),
      (chord.duration * 1000) / this.tempo
    );
  }
}

export class SoundManager {
  constructor() {
    this.audioContext = null;
    this.fxVolume = 0.4;
    this.gameFXVolume = 0.4;
    this.fxMuted = false;
    this.lastMoveSoundTime = 0;
    this.moveSoundDelay = 150;
    this.sampleBuffers = new Map();
    this.sampleFailures = new Map();
    this.preloadPromise = null;
    this.activeFXSources = new Set();
    this.sampleGain = null;
    this.gameFXGain = null;
    this.pulseGain = null;
    this.destroyed = false;
    this.audioUnlocked = false;
    this.gameActive = false;
    this.gameSpeed = 600;
    this.fxEpoch = 0;
    this.fxEnabled = Object.fromEntries([...FX_EVENTS.map(event => [event.id, true]), ['movement', true]]);
    this.gameFXEnabled = true;
    this.pulseEnabled = true;
    this.pulseStyle = 'classic';
    this.tempoMode = 'game-speed';
    this.bpm = 120;
    this.pulseVersion = 0;
    this.pulseNodes = new Set();
    this.pulseOffset = 0;
    this.unlockAudio = (event) => {
      if (!event.isTrusted || this.destroyed) return;
      this.audioUnlocked = true;
      this.initContext();
      this.syncPulse();
    };
    globalThis.document?.addEventListener?.('pointerdown', this.unlockAudio, true);
    globalThis.document?.addEventListener?.('keydown', this.unlockAudio, true);
    this.setFXPreset(FX_PRESETS[0].id);
    try {
      const saved = JSON.parse(localStorage.getItem('tetrais_fx') || 'null');
      if (saved) {
        if (Number.isFinite(saved.volume)) this.fxVolume = Math.max(0, Math.min(1, saved.volume));
        this.gameFXVolume = Number.isFinite(saved.gameFXVolume) ? saved.gameFXVolume : this.fxVolume;
        this.fxMuted = saved.muted === true;
        this.gameFXEnabled = saved.gameFXEnabled !== false;
        this.pulseEnabled = saved.pulseEnabled !== false;
        if (PULSE_STYLES.some(style => style.id === saved.pulseStyle)) this.pulseStyle = saved.pulseStyle;
        // Manual tempo/BPM and per-event exclusions were removed from this UI.
        // Older keys are tolerated, but must not silently override visible Auto/all-FX controls.
      }
    } catch {}
    this.moveSoundIndex = 0;
    this.lastVoiceMessage = '';
    this.lastVoiceTime = 0;
    this.chordGenerator = null;
  }

  get fxVolume() { return this._fxVolume; }
  set fxVolume(value) {
    this._fxVolume = Math.max(0, Math.min(1, Number(value) || 0));
    this.pulseGain?.gain.setValueAtTime(this._fxVolume, this.audioContext.currentTime);
  }

  get gameFXVolume() { return this._gameFXVolume; }
  set gameFXVolume(value) {
    this._gameFXVolume = Math.max(0, Math.min(1, Number(value) || 0));
    this.gameFXGain?.gain.setValueAtTime(this.gameFXEnabled ? this._gameFXVolume : 0, this.audioContext.currentTime);
  }

  get fxMuted() { return this._fxMuted; }
  set fxMuted(value) {
    this._fxMuted = value === true;
    this.sampleGain?.gain.setValueAtTime(this._fxMuted ? 0 : 1, this.audioContext.currentTime);
  }

  setFXPreset(id) {
    const preset = FX_PRESETS.find(preset => preset.id === id);
    if (!preset) return false;
    this.fxPreset = preset;
    this.moveSoundPattern = preset.synthesis.move;
    this.moveSoundIndex = 0;
    return true;
  }

  savePreferences() {
    try {
      localStorage.setItem('tetrais_fx', JSON.stringify({ preset: this.fxPreset.id, volume: this.fxVolume, gameFXVolume: this.gameFXVolume, muted: this.fxMuted, gameFXEnabled: this.gameFXEnabled, pulseEnabled: this.pulseEnabled, pulseStyle: this.pulseStyle }));
    } catch {}
  }

  initContext() {
    if (this.destroyed) return;
    // Restored games can start before a gesture. Do not unlock audio on their behalf.
    if (typeof document !== 'undefined' && !this.audioUnlocked) {
      if (!globalThis.navigator?.userActivation?.isActive) return;
      this.audioUnlocked = true;
    }
    if (!this.audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.audioContext = new AudioCtx({ latencyHint: 'interactive' });
        this.sampleGain = this.audioContext.createGain();
        this.sampleGain.gain.setValueAtTime(this.fxMuted ? 0 : 1, this.audioContext.currentTime);
        this.sampleGain.connect(this.audioContext.destination);
        this.gameFXGain = this.audioContext.createGain();
        this.gameFXGain.gain.setValueAtTime(this.gameFXEnabled ? this.gameFXVolume : 0, this.audioContext.currentTime);
        // Game FX bypass the pulse mute bus and remain audible alongside Music.
        this.gameFXGain.connect(this.audioContext.destination);
        this.pulseGain = this.audioContext.createGain();
        this.pulseGain.gain.setValueAtTime(this.fxVolume, this.audioContext.currentTime);
        this.pulseGain.connect(this.sampleGain);
        this.chordGenerator = new ChordGenerator(this.audioContext, this);
        this.chordGenerator.setTempo(this.pulseBpm / 120);
      }
    }
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().then(() => { void this.preloadFX(); this.syncPulse(); }).catch(() => {});
    }
    if (this.audioContext?.state === 'running') void this.preloadFX();
  }

  async preloadFX() {
    if (this.preloadPromise || !this.audioContext || this.destroyed) return this.preloadPromise;
    this.preloadPromise = (async () => {
      for (let index = 0; index < FX_EVENTS.length && !this.destroyed; index += 3) {
        await Promise.all(FX_EVENTS.slice(index, index + 3).map(event => this.loadSample(event.src)));
      }
    })();
    return this.preloadPromise;
  }

  loadSample(src) {
    if (!this.sampleBuffers.has(src)) {
      const context = this.audioContext;
      const key = cacheKey(context, src);
      const shared = eventSources.has(src);
      const cached = shared && sharedDecodedFX.get(key);
      const pending = shared && sharedFXLoads.get(key);
      let request = cached ? Promise.resolve(cached) : pending;
      if (!request) {
        request = fetch(src)
          .then(response => {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.arrayBuffer();
          })
          .then(data => context.decodeAudioData(data))
          .then(buffer => {
            if (shared) {
              sharedDecodedFX.set(key, buffer);
              while (sharedDecodedFX.size > FX_EVENTS.length) sharedDecodedFX.delete(sharedDecodedFX.keys().next().value);
            }
            return buffer;
          });
        if (shared) sharedFXLoads.set(key, request);
      }
      const load = request.then(buffer => { this.sampleFailures.delete(src); return buffer; }).catch(error => {
        this.sampleBuffers.delete(src);
        this.sampleFailures.set(src, String(error.message || 'Load failed'));
        console.warn('Could not load Sound FX sample:', src, error);
        return null;
      }).finally(() => { if (sharedFXLoads.get(key) === request) sharedFXLoads.delete(key); });
      this.sampleBuffers.set(src, load);
    }
    const cached = this.sampleBuffers.get(src);
    if (src.includes('/audio/tempo/')) {
      this.sampleBuffers.delete(src);
      this.sampleBuffers.set(src, cached);
    }
    return cached;
  }

  playSample(src, enabled = () => true, startOffset = 0) {
    if (this.destroyed || !this.gameFXEnabled || this.gameFXVolume === 0) return;
    this.initContext();
    const context = this.audioContext;
    if (!context || context.state !== 'running') return false;
    const epoch = this.fxEpoch;
    const preset = this.fxPreset;
    const start = buffer => {
      // A previous game or preset must not start a delayed sound after loading.
      if (!buffer) return false;
      if (!enabled() || epoch !== this.fxEpoch || this.destroyed || context !== this.audioContext || context.state === 'closed' ||
          !this.gameFXEnabled || this.gameFXVolume === 0 || preset !== this.fxPreset) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const now = context.currentTime;
      const envelope = startOffset > 0 ? context.createGain() : null;
      if (envelope) {
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(1, now + .005);
        envelope.connect(this.gameFXGain);
      }
      source.connect(envelope || this.gameFXGain);
      this.activeFXSources.add(source);
      source.onended = () => { source.disconnect(); envelope?.disconnect(); this.activeFXSources.delete(source); };
      source.start(now, Math.max(0, Math.min(startOffset, (buffer.duration || Infinity) - .01)));
      return true;
    };
    const cached = sharedDecodedFX.get(cacheKey(context, src));
    // No await/microtask on the warmed event path: schedule immediately.
    try { return cached ? start(cached) : this.loadSample(src).then(start).catch(() => false); }
    catch (error) { console.warn('Could not play Sound FX sample:', error); return false; }
  }

  playOscillatorSound({ type, frequency, duration, volume }) {
    if (!this.gameFXEnabled || this.gameFXVolume === 0) return;
    this.initContext();
    if (!this.audioContext || this.audioContext.state !== 'running') return;

    try {
      const osc = this.audioContext.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, this.audioContext.currentTime);

      const gainNode = this.audioContext.createGain();
      gainNode.gain.setValueAtTime(
        volume,
        this.audioContext.currentTime
      );
      gainNode.connect(this.gameFXGain);

      this.activeFXSources.add(osc);
      osc.onended = () => { osc.disconnect(); gainNode.disconnect(); this.activeFXSources.delete(osc); };
      osc.connect(gainNode);
      osc.start();
      osc.stop(this.audioContext.currentTime + duration);
    } catch (e) {}
  }

  playMoveSound(isAutoDrop = false) {
    const now = Date.now();
    if (!this.gameFXEnabled || !this.fxEnabled.movement || now - this.lastMoveSoundTime < this.moveSoundDelay) return;
    this.lastMoveSoundTime = now;

    const volume = isAutoDrop ? 0.2 : 0.1;
    const pattern = this.moveSoundPattern[this.moveSoundIndex];
    this.moveSoundIndex =
      (this.moveSoundIndex + 1) % this.moveSoundPattern.length;

    this.playOscillatorSound({
      type: pattern.type,
      frequency: pattern.freq,
      duration: pattern.duration,
      volume: volume,
    });
  }

  playRotateSound(axis) {
    const cleanAxis = axis.replace('-', '');
    return this.playFX('rotate-' + cleanAxis);
  }

  playLineClearSound(linesCleared) {
    const count = Math.trunc(linesCleared);
    if (!(count > 0)) return;
    return this.playFX('line-clear-' + (count >= 4 ? '4plus' : count));
  }

  speak(utterance) {
    if (!this.gameFXEnabled || this.gameFXVolume === 0 || !('speechSynthesis' in window)) return;
    const now = Date.now();
    const synthesis = window.speechSynthesis;
    if (
      synthesis.speaking ||
      synthesis.pending ||
      now - this.lastVoiceTime < 2000 ||
      (utterance.text === this.lastVoiceMessage && now - this.lastVoiceTime < 10000)
    ) return;
    this.lastVoiceTime = now;
    this.lastVoiceMessage = utterance.text;
    synthesis.speak(utterance);
  }

  playBonusReward() {
    return this.playFX('bonus-achieved');
  }

  playHighScoreMessage(stillWanted = () => true) {
    return this.playFX('high-score', stillWanted);
  }

  playVoiceMessage(message) {
    if (!('speechSynthesis' in window)) return;
    try {
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.volume = this.gameFXVolume;
      utterance.lang = 'en-US';
      this.speak(utterance);
    } catch (e) {}
  }

  async playFX(id, stillWanted = () => true) {
    if (this.destroyed || !this.gameFXEnabled || !this.fxEnabled[id] || this.gameFXVolume === 0) return;
    const event = FX_EVENTS.find(event => event.id === id);
    if (!event) return;
    const epoch = this.fxEpoch;
    const enabled = () => stillWanted() && this.gameFXEnabled && this.fxEnabled[id] && this.gameFXVolume > 0 && !this.destroyed && epoch === this.fxEpoch;
    // Supplied WAVs are authoritative. Missing files log through loadSample, never substitute synth FX.
    return this.playSample(event.src, enabled, event.startOffsetSeconds);
  }

  setGameFXEnabled(enabled) {
    this.gameFXEnabled = enabled === true;
    this.gameFXGain?.gain.setValueAtTime(this.gameFXEnabled ? this.gameFXVolume : 0, this.audioContext.currentTime);
    if (!this.gameFXEnabled) {
      for (const source of this.activeFXSources) {
        try { source.stop?.(); } catch {}
        source.disconnect();
      }
      this.activeFXSources.clear();
    }
    this.fxEpoch++;
    this.savePreferences();
  }

  setFXEnabled(id, enabled) {
    if (!(id in this.fxEnabled)) return;
    this.fxEnabled[id] = enabled === true;
    this.savePreferences();
  }

  previewFX(id) {
    return this.playFX(id);
  }

  get pulseBpm() {
    return this.tempoMode === 'game-speed' ? bpmForGameSpeed(this.gameSpeed) : this.bpm;
  }

  setPulsePreferences({ enabled = this.pulseEnabled, style = this.pulseStyle, mode = this.tempoMode, bpm = this.bpm } = {}) {
    this.pulseEnabled = enabled === true;
    if (PULSE_STYLES.some(entry => entry.id === style)) this.pulseStyle = style;
    if (['manual', 'game-speed'].includes(mode)) this.tempoMode = mode;
    if (BPM_CHOICES.includes(Number(bpm))) this.bpm = Number(bpm);
    this.chordGenerator?.setTempo(this.pulseBpm / 120);
    this.savePreferences();
    return this.syncPulse();
  }

  updateTempoForSpeed(gameSpeed) {
    this.gameSpeed = gameSpeed;
    this.chordGenerator?.setTempo(this.pulseBpm / 120);
    if (this.tempoMode === 'game-speed') return this.syncPulse();
  }

  setGameActive(active) {
    this.gameActive = active;
    if (!active) {
      this.fxEpoch++;
      this.stopPulse();
    } else {
      this.initContext();
      return this.syncPulse();
    }
  }

  stopPulse() {
    this.pulseVersion++;
    clearTimeout(this.pulseTimer);
    this.chordGenerator?.stop();
    const now = this.audioContext?.currentTime || 0;
    if (this.pulse) this.pulseOffset = (now - this.pulse.startedAt + this.pulse.offset) % this.pulse.source.buffer.duration;
    for (const entry of this.pulseNodes) {
      try { entry.source.stop(); } catch {}
      entry.source.disconnect();
      entry.gain.disconnect();
    }
    this.pulseNodes.clear();
    this.pulse = null;
    this.pulseRequested = null;
  }

  async syncPulse() {
    const context = this.audioContext;
    if (this.destroyed || !this.gameActive || !this.pulseEnabled) {
      this.stopPulse();
      // Explicit legacy opt-in only; disabled pulse means silence by default.
      if (this.legacyPulseEnabled && this.gameActive && !this.destroyed && context?.state === 'running') this.chordGenerator?.start();
      return;
    }
    if (!context || context.state !== 'running') return;
    const style = PULSE_STYLES.find(style => style.id === this.pulseStyle);
    const bpm = this.pulseBpm;
    const src = new URL('../../' + style.pathTemplate.replaceAll('{format}', 'ogg').replace('{bpm3}', String(bpm).padStart(3, '0')), import.meta.url).href;
    if (this.pulseRequested === src) return;
    this.pulseRequested = src;
    const version = ++this.pulseVersion;
    clearTimeout(this.pulseTimer);
    const buffer = await this.loadSample(src);
    // Keep at most four recently selected pulse buffers; event FX stay cached.
    const pulses = [...this.sampleBuffers.keys()].filter(key => key.includes('/audio/tempo/'));
    while (pulses.length > 4) this.sampleBuffers.delete(pulses.shift());
    if (version !== this.pulseVersion || !this.gameActive || this.destroyed) return;
    if (!buffer) {
      this.pulseRequested = null;
      // A current loop can continue if its replacement fails. Never layer the legacy rhythm.
      if (!this.pulse) this.chordGenerator?.start();
      return;
    }
    const switchLoop = () => {
      if (version !== this.pulseVersion || !this.gameActive || this.destroyed) return;
      this.chordGenerator?.stop();
      const now = context.currentTime;
      const old = this.pulse;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(this.pulseGain);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + .05);
      const offset = !old && this.pulseLastSrc === src ? this.pulseOffset : 0;
      const entry = { source, gain, startedAt: now, offset, bpm };
      this.pulseNodes.add(entry);
      source.onended = () => { source.disconnect(); gain.disconnect(); this.pulseNodes.delete(entry); };
      source.start(now, offset);
      if (old) {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(old.gain.gain.value, now);
        old.gain.gain.linearRampToValueAtTime(0, now + .05);
        old.source.stop(now + .05);
      }
      this.pulse = entry;
      this.pulseLastSrc = src;
    };
    if (!this.pulse) switchLoop();
    else {
      // Switch at the next bar of the playing loop, then crossfade for 50 ms.
      const bar = 4 * 60 / this.pulse.bpm;
      const phase = (context.currentTime - this.pulse.startedAt + this.pulse.offset) % bar;
      this.pulseTimer = setTimeout(switchLoop, (bar - phase) * 1000);
    }
  }

  destroy() {
    this.destroyed = true;
    this.fxEpoch++;
    this.stopPulse();
    globalThis.document?.removeEventListener?.('pointerdown', this.unlockAudio, true);
    globalThis.document?.removeEventListener?.('keydown', this.unlockAudio, true);
    this.gameFXGain?.disconnect();
    this.pulseGain?.disconnect();
    this.gameFXGain = null;
    this.pulseGain = null;
    this.sampleGain?.disconnect();
    this.sampleGain = null;
    this.sampleBuffers.clear();
    for (const source of this.activeFXSources) { try { source.stop?.(); } catch {} source.disconnect(); }
    this.activeFXSources.clear();
    if (this.chordGenerator) {
      this.chordGenerator.stop();
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close().catch(() => {});
      } catch (err) {}
      this.audioContext = null;
    }
  }
}

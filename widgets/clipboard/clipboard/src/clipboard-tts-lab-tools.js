const STORAGE_KEY = "smdeltartClipboardTtsToolsV2";
const DEFAULTS = { speed: 1, volume: 1, pitch: 1, effect: "none", echo: false, reverb: false, clarity: false, elevenlabsModelId: "eleven_v3" };
const ELEVENLABS_MODELS = new Set(["eleven_v3", "eleven_multilingual_v2"]);
const ELEVENLABS_TAG_GROUPS = [
  ["Voice / emotion", ["[laughs]", "[laughs harder]", "[starts laughing]", "[wheezing]", "[whispers]", "[sighs]", "[exhales]", "[sarcastic]", "[curious]", "[excited]", "[crying]", "[snorts]", "[mischievously]"]],
  ["Accent / special", ["[strong French accent]", "[strong Belgian French accent]", "[strong English accent]", "[sings]", "[woo]"]],
  ["Safe sound / reaction", ["[applause]", "[clapping]", "[swallows]", "[gulps]"]],
];
const state = {
  settings: loadSettings(),
  captureUntil: 0,
  provider: "browser",
  voice: "default",
  blob: null,
  objectUrl: "",
  extension: "",
  mime: "",
  recorder: null,
  stream: null,
  chunks: [],
  timerId: 0,
  timerStart: 0,
};

const nativeCreateObjectURL = URL.createObjectURL.bind(URL);
const nativeRevokeObjectURL = URL.revokeObjectURL.bind(URL);
const nativePlay = HTMLMediaElement.prototype.play;
let audioContext = null;
const audioGraphs = new WeakMap();

function byId(id) { return document.getElementById(id); }
function globalElevenlabsModel() {
  for (const key of ["smdeltartApiSettings", "smdeltartPreferences", "smartApiSettings"]) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      const model = value?.elevenlabsTtsModelId || value?.normalized?.tts?.model || value?.elevenlabsModel;
      if (ELEVENLABS_MODELS.has(model)) return model;
    } catch {}
  }
  return "";
}
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const model = Object.hasOwn(saved, "elevenlabsModelId")
      ? saved.elevenlabsModelId
      : globalElevenlabsModel();
    return { ...DEFAULTS, ...saved, elevenlabsModelId: ELEVENLABS_MODELS.has(model) ? model : DEFAULTS.elevenlabsModelId };
  }
  catch { return { ...DEFAULTS }; }
}
function saveSettings() {
  if (!ELEVENLABS_MODELS.has(state.settings.elevenlabsModelId)) state.settings.elevenlabsModelId = DEFAULTS.elevenlabsModelId;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
}
function setStatus(message, isError = false) {
  const el = byId("ttsStatus");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("error", isError);
}
function formatTime(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
function startTimer(active) {
  clearInterval(state.timerId);
  state.timerId = 0;
  if (!active) return;
  state.timerStart = performance.now();
  const timer = byId("ttsToolsTimer");
  if (timer) timer.textContent = "00:00";
  state.timerId = window.setInterval(() => {
    if (timer) timer.textContent = formatTime((performance.now() - state.timerStart) / 1000);
  }, 250);
}
function currentProvider() {
  for (const key of ["smdeltartApiSettings", "smdeltartPreferences", "smartApiSettings"]) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      if (!value) continue;
      if (value.browserTtsRadio && !value.externalTtsApiRadio) return "browser";
      return value.externalTtsApi || value.activeTtsProvider || "browser";
    } catch {}
  }
  return "browser";
}
function currentVoice() {
  const select = byId("ttsVoice");
  return select?.selectedOptions?.[0]?.textContent?.trim() || select?.value || "default";
}
function slug(value) {
  return String(value || "audio").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "audio";
}
function extensionFromMime(mime) {
  const value = String(mime || "").toLowerCase();
  if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
  if (value.includes("wav")) return "wav";
  if (value.includes("ogg")) return "ogg";
  return "webm";
}
function retainAudio(blob, provider = state.provider, voice = state.voice) {
  if (!(blob instanceof Blob) || !blob.size) return;
  state.blob = blob;
  state.mime = blob.type || "audio/mpeg";
  state.extension = extensionFromMime(state.mime);
  state.provider = provider;
  state.voice = voice;
  if (state.objectUrl) nativeRevokeObjectURL(state.objectUrl);
  state.objectUrl = nativeCreateObjectURL(blob);
  const audio = byId("generatedSpeech");
  if (audio) {
    audio.src = state.objectUrl;
    audio.classList.remove("hidden");
    audio.style.display = "block";
    audio.playbackRate = state.settings.speed;
    audio.volume = state.settings.volume;
    audio.load();
  }
  const save = byId("ttsSaveAudioBtn");
  if (save) save.disabled = false;
  setStatus(`Audio ready: ${state.extension.toUpperCase()} · ${(blob.size / 1024).toFixed(1)} KB`);
}
function armReturnedAudioCapture() {
  state.captureUntil = Date.now() + 60000;
  state.provider = currentProvider();
  state.voice = currentVoice();
  if (state.provider === "browser") {
    setStatus("Browser TTS cannot return MP3 directly. Use Record and share this tab with tab audio enabled.");
  }
}
function patchObjectUrls() {
  if (URL.createObjectURL.__smartTtsPatched) return;
  const patched = (value) => {
    const url = nativeCreateObjectURL(value);
    if (value instanceof Blob && /^audio\//i.test(value.type || "") && Date.now() < state.captureUntil) {
      retainAudio(value);
      state.captureUntil = 0;
    }
    return url;
  };
  patched.__smartTtsPatched = true;
  URL.createObjectURL = patched;
}
function getAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioContext = new AudioContextClass();
  }
  return audioContext;
}
function makeImpulse(context) {
  const buffer = context.createBuffer(2, context.sampleRate * 1.2, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.3);
  }
  return buffer;
}
function applyAudioGraph(audio) {
  const context = getAudioContext();
  if (!context) return;
  let graph = audioGraphs.get(audio);
  if (!graph) {
    try { graph = { source: context.createMediaElementSource(audio), nodes: [] }; audioGraphs.set(audio, graph); }
    catch { return; }
  }
  try { graph.source.disconnect(); } catch {}
  graph.nodes.forEach((node) => { try { node.disconnect(); } catch {} });
  graph.nodes = [];
  let head = graph.source;
  const add = (node) => { head.connect(node); head = node; graph.nodes.push(node); return node; };
  const filter = (type, frequency, gain = 0, Q = 0.7) => {
    const node = context.createBiquadFilter();
    node.type = type; node.frequency.value = frequency; node.gain.value = gain; node.Q.value = Q;
    return add(node);
  };
  const effect = state.settings.effect;
  if (effect === "warm") { filter("lowshelf", 180, 3); filter("highshelf", 4200, -1.5); }
  else if (effect === "radio") { filter("highpass", 280); filter("lowpass", 3400); filter("peaking", 1600, 3, 1.1); }
  else if (effect === "deep") { filter("lowshelf", 220, 5); filter("highshelf", 3600, -3); }
  else if (effect === "bright") { filter("highpass", 75); filter("highshelf", 3200, 4); }
  else if (effect === "robot") {
    filter("bandpass", 1250, 0, 0.8);
    const shaper = context.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(4 * (i * 2 / curve.length - 1));
    shaper.curve = curve; add(shaper);
  }
  if (state.settings.clarity) {
    filter("highpass", 70); filter("peaking", 2800, 2.5, 0.9);
    const compressor = context.createDynamicsCompressor(); compressor.threshold.value = -22; compressor.ratio.value = 3; add(compressor);
  }
  const dry = context.createGain(); head.connect(dry); dry.connect(context.destination); graph.nodes.push(dry);
  if (state.settings.echo) {
    const delay = context.createDelay(1); const feedback = context.createGain(); const wet = context.createGain();
    delay.delayTime.value = 0.18; feedback.gain.value = 0.24; wet.gain.value = 0.18;
    head.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(wet); wet.connect(context.destination);
    graph.nodes.push(delay, feedback, wet);
  }
  if (state.settings.reverb) {
    const reverb = context.createConvolver(); const wet = context.createGain();
    reverb.buffer = makeImpulse(context); wet.gain.value = 0.22;
    head.connect(reverb); reverb.connect(wet); wet.connect(context.destination); graph.nodes.push(reverb, wet);
  }
}
function patchAudioPlayback() {
  if (HTMLMediaElement.prototype.play.__smartTtsPatched) return;
  const patched = function (...args) {
    if (this instanceof HTMLAudioElement && this.id === "generatedSpeech") {
      this.playbackRate = state.settings.speed;
      this.volume = state.settings.volume;
      if (state.settings.effect !== "none" || state.settings.echo || state.settings.reverb || state.settings.clarity) {
        applyAudioGraph(this); getAudioContext()?.resume?.();
      }
    }
    return nativePlay.apply(this, args);
  };
  patched.__smartTtsPatched = true;
  HTMLMediaElement.prototype.play = patched;
}
function patchBrowserSpeech() {
  const synthesis = window.speechSynthesis;
  if (!synthesis || synthesis.speak.__smartTtsPatched) return;
  const nativeSpeak = synthesis.speak.bind(synthesis);
  const patched = (utterance) => {
    if (utterance) {
      utterance.rate = state.settings.speed;
      utterance.volume = state.settings.volume;
      utterance.pitch = state.settings.pitch;
      const onStart = utterance.onstart; const onEnd = utterance.onend; const onError = utterance.onerror;
      utterance.onstart = (event) => { startTimer(true); onStart?.call(utterance, event); };
      utterance.onend = (event) => { startTimer(false); onEnd?.call(utterance, event); };
      utterance.onerror = (event) => { startTimer(false); onError?.call(utterance, event); };
    }
    return nativeSpeak(utterance);
  };
  patched.__smartTtsPatched = true;
  try { synthesis.speak = patched; } catch {}
}
async function saveAudio() {
  if (!state.blob) return setStatus("No downloadable audio yet. Generate OpenAI/ElevenLabs audio or record Browser TTS.", true);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  const filename = `tts-${slug(state.provider)}-${slug(state.voice)}-${stamp}.${state.extension}`;
  try {
    if (window.showSaveFilePicker) {
      const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: "TTS audio", accept: { [state.mime]: [`.${state.extension}`] } }] });
      const writer = await handle.createWritable(); await writer.write(state.blob); await writer.close();
    } else {
      const link = document.createElement("a"); link.href = state.objectUrl; link.download = filename; link.click();
    }
    setStatus(`Saved ${filename}`);
  } catch (error) { if (error.name !== "AbortError") setStatus(`Save failed: ${error.message}`, true); }
}
function recorderMime() {
  return ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type)) || "";
}
function setRecordButton(recording) {
  const button = byId("ttsRecordAudioBtn");
  if (!button) return;
  button.textContent = recording ? "⏹️" : "⏺️";
  button.title = recording ? "Stop TTS recording" : "Record Browser TTS / shared tab audio";
}
async function toggleRecording() {
  if (state.recorder?.state === "recording") return state.recorder.stop();
  try {
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (!stream.getAudioTracks().length) { stream.getTracks().forEach((track) => track.stop()); stream = null; }
    } catch (error) { if (error.name === "NotAllowedError") throw error; }
    if (!stream) {
      setStatus("No shared-tab audio selected; recording microphone instead.");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    state.stream = stream; state.chunks = [];
    const mimeType = recorderMime();
    const audioOnly = new MediaStream(stream.getAudioTracks());
    state.recorder = mimeType ? new MediaRecorder(audioOnly, { mimeType }) : new MediaRecorder(audioOnly);
    state.recorder.ondataavailable = (event) => { if (event.data.size) state.chunks.push(event.data); };
    state.recorder.onstop = () => {
      const blob = new Blob(state.chunks, { type: state.recorder?.mimeType || mimeType || "audio/webm" });
      state.stream?.getTracks().forEach((track) => track.stop());
      state.stream = null; state.recorder = null;
      retainAudio(blob, "browser-recording", currentVoice()); startTimer(false); setRecordButton(false);
    };
    state.recorder.start(250); startTimer(true); setRecordButton(true);
    setStatus("Recording… choose this tab and enable Share tab audio to capture Browser TTS.");
  } catch (error) {
    setRecordButton(false);
    if (error.name !== "NotAllowedError") setStatus(`Recording failed: ${error.message}`, true);
  }
}
function addRange(grid, id, label, min, max, step, key) {
  const row = document.createElement("label"); row.className = "tts-tools-range-row";
  row.innerHTML = `<span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${state.settings[key]}"><output>${Number(state.settings[key]).toFixed(2)}</output>`;
  const input = row.querySelector("input"); const output = row.querySelector("output");
  input.oninput = () => {
    state.settings[key] = Number(input.value); output.textContent = Number(input.value).toFixed(2); saveSettings();
    const audio = byId("generatedSpeech"); if (audio) { audio.playbackRate = state.settings.speed; audio.volume = state.settings.volume; }
  };
  grid.append(row);
}
function insertElevenlabsTag(tag) {
  const input = byId("ttsInput");
  if (!input || !tag) return;
  if (document.activeElement === input) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.setRangeText(`${tag} `, start, end, "end");
  } else {
    input.setRangeText(`${tag} `, 0, 0, "end");
  }
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: `${tag} ` }));
  input.focus();
}
function refreshElevenlabsTagUi() {
  const isV3 = state.settings.elevenlabsModelId === "eleven_v3";
  const preset = byId("ttsToolsAudioTag");
  const insert = byId("ttsToolsInsertTag");
  const note = byId("ttsToolsTagNote");
  if (preset) preset.disabled = !isV3;
  if (insert) insert.disabled = !isV3;
  if (note) note.textContent = isV3
    ? "Audio tags work best with Eleven v3. Use punctuation like … and CAPITALS for timing/emphasis."
    : "Audio tags are intended for Eleven v3. Switch to Eleven v3 to use presets.";
}
function injectStyles() {
  const style = document.createElement("style"); style.id = "clipboardTtsToolsStyles";
  style.textContent = `
    .tts-tools-button[disabled]{opacity:.35} #ttsToolsTimer{min-width:44px;text-align:center;font:600 10px ui-monospace;color:var(--primary-color);padding:3px;border:1px solid var(--border-color);border-radius:4px}
    #ttsToolsSettings{display:none;margin-top:7px;padding:8px;border:1px solid rgba(99,102,241,.35);border-radius:6px;background:rgba(79,70,229,.08)} #ttsToolsSettings.open{display:block}
    .tts-tools-grid{display:grid;gap:6px}.tts-tools-range-row{display:grid;grid-template-columns:92px 1fr 38px;gap:6px;align-items:center;font-size:11px}.tts-tools-range-row input{width:100%}.tts-tools-range-row output{text-align:right;font:10px ui-monospace;color:var(--primary-color)}
    .tts-tools-select-row{display:grid;grid-template-columns:92px 1fr;gap:6px;font-size:11px}.tts-tools-select-row select{width:100%;padding:4px;background:var(--background-color);color:var(--text-color);border:1px solid var(--border-color)}
    .tts-tools-inline-action{display:grid;grid-template-columns:92px minmax(0,1fr) auto;gap:6px;align-items:center;font-size:11px}.tts-tools-inline-action select,.tts-tools-inline-action button{padding:4px;background:var(--background-color);color:var(--text-color);border:1px solid var(--border-color);border-radius:3px}.tts-tools-inline-action select{min-width:0;width:100%}.tts-tools-inline-action button:disabled,.tts-tools-inline-action select:disabled{opacity:.45}
    .tts-tools-checks{display:flex;flex-wrap:wrap;gap:8px;font-size:10px}.tts-tools-note{margin-top:6px;font-size:9px;color:#888}
  `;
  document.head.append(style);
}
function injectUi() {
  const controls = document.querySelector("#ttsInput + .tts-controls") || byId("ttsInput")?.parentElement?.querySelector(".tts-controls");
  if (!controls || byId("ttsSaveAudioBtn")) return false;
  const makeButton = (id, text, title) => {
    const button = document.createElement("button"); button.id = id; button.type = "button";
    button.className = "small-icon-btn tss-lab-btn tts-tools-button"; button.textContent = text; button.title = title; return button;
  };
  const save = makeButton("ttsSaveAudioBtn", "💾", "Save last generated TTS audio");
  const record = makeButton("ttsRecordAudioBtn", "⏺️", "Record Browser TTS / shared tab audio");
  const config = makeButton("ttsToolsConfigBtn", "⚙️", "Speech and voice-effects settings");
  const timer = document.createElement("span"); timer.id = "ttsToolsTimer"; timer.textContent = "00:00"; save.disabled = true;
  controls.append(save, record, timer, config);

  const panel = document.createElement("div"); panel.id = "ttsToolsSettings"; panel.innerHTML = '<div class="tts-tools-grid"></div>';
  controls.after(panel);
  const grid = panel.firstElementChild;
  addRange(grid, "ttsToolsSpeed", "Speech Speed", 0.5, 2, 0.05, "speed");
  addRange(grid, "ttsToolsVolume", "Speech Volume", 0, 1, 0.05, "volume");
  addRange(grid, "ttsToolsPitch", "Voice Pitch", 0.5, 2, 0.05, "pitch");
  const effect = document.createElement("label"); effect.className = "tts-tools-select-row";
  effect.innerHTML = '<span>Voice Effects</span><select><option value="none">None</option><option value="warm">Warm</option><option value="radio">Radio</option><option value="robot">Robot</option><option value="deep">Deep</option><option value="bright">Bright</option></select>';
  effect.querySelector("select").value = state.settings.effect;
  effect.querySelector("select").onchange = (event) => { state.settings.effect = event.target.value; saveSettings(); };
  grid.append(effect);
  const model = document.createElement("label"); model.className = "tts-tools-select-row";
  model.innerHTML = '<span>ElevenLabs Model</span><select id="ttsToolsElevenlabsModel"><option value="eleven_v3">Eleven v3</option><option value="eleven_multilingual_v2">Multilingual v2</option></select>';
  model.querySelector("select").value = state.settings.elevenlabsModelId;
  model.querySelector("select").onchange = (event) => {
    state.settings.elevenlabsModelId = ELEVENLABS_MODELS.has(event.target.value) ? event.target.value : DEFAULTS.elevenlabsModelId;
    saveSettings();
    refreshElevenlabsTagUi();
  };
  grid.append(model);
  const tags = document.createElement("label"); tags.className = "tts-tools-inline-action";
  tags.innerHTML = '<span>Audio Tag</span><select id="ttsToolsAudioTag"></select><button id="ttsToolsInsertTag" type="button">Insert Tag</button>';
  const preset = tags.querySelector("select");
  ELEVENLABS_TAG_GROUPS.forEach(([label, values]) => {
    const group = document.createElement("optgroup"); group.label = label;
    values.forEach((tag) => group.append(new Option(tag, tag)));
    preset.append(group);
  });
  tags.querySelector("button").onclick = () => insertElevenlabsTag(preset.value);
  grid.append(tags);
  const tagNote = document.createElement("div"); tagNote.id = "ttsToolsTagNote"; tagNote.className = "tts-tools-note";
  grid.append(tagNote);
  refreshElevenlabsTagUi();
  const checks = document.createElement("div"); checks.className = "tts-tools-checks";
  checks.innerHTML = '<label><input data-key="echo" type="checkbox"> Add Echo Effect</label><label><input data-key="reverb" type="checkbox"> Add Reverb</label><label><input data-key="clarity" type="checkbox"> Enhance Clarity</label>';
  grid.append(checks);
  checks.querySelectorAll("input").forEach((input) => {
    input.checked = Boolean(state.settings[input.dataset.key]);
    input.onchange = () => { state.settings[input.dataset.key] = input.checked; saveSettings(); };
  });
  const note = document.createElement("div"); note.className = "tts-tools-note";
  note.textContent = "OpenAI and ElevenLabs retain their returned MP3. Browser TTS must be recorded as WebM/Opus. Effects alter playback; pitch applies directly to Browser TTS.";
  panel.append(note);
  save.onclick = saveAudio; record.onclick = toggleRecording; config.onclick = () => panel.classList.toggle("open");
  byId("generateSpeechBtn")?.addEventListener("click", armReturnedAudioCapture, true);
  byId("ttsInput")?.addEventListener("keydown", (event) => { if (event.ctrlKey && event.key === "Enter") armReturnedAudioCapture(); }, true);
  const audio = byId("generatedSpeech");
  if (audio) {
    audio.addEventListener("timeupdate", () => {
      const timerEl = byId("ttsToolsTimer");
      if (timerEl) timerEl.textContent = Number.isFinite(audio.duration) ? `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}` : formatTime(audio.currentTime);
    });
    audio.addEventListener("loadedmetadata", () => { if (Number.isFinite(audio.duration) && byId("ttsToolsTimer")) byId("ttsToolsTimer").textContent = `00:00 / ${formatTime(audio.duration)}`; });
  }
  return true;
}
function init() {
  injectStyles();
  if (!injectUi()) {
    const observer = new MutationObserver(() => { if (injectUi()) observer.disconnect(); });
    if (document.documentElement) observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  patchObjectUrls(); patchAudioPlayback(); patchBrowserSpeech();
  window.SmartClipboardTtsTools = { save: saveAudio, record: toggleRecording, getLastAudio: () => state.blob, getSettings: () => ({ ...state.settings }), getElevenlabsModel: () => state.settings.elevenlabsModelId || "eleven_v3" };
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
else init();

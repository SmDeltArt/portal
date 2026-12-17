import {
  DEFAULT_ELEVENLABS_TTS_MODEL_ID,
  ELEVENLABS_TTS_MODELS,
  ELEVENLABS_TTS_TAG_GROUPS,
  insertTextAtSelection,
  normalizeElevenLabsTtsModelId,
  resolveElevenLabsCapabilities,
} from "./elevenlabs-tts-tags.js";

const STYLE_ID = "smrt-elevenlabs-tts-controls-style";

function ensureStyles(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .smrt-elevenlabs-tts-controls {
      display: grid;
      gap: 7px;
      padding: 8px;
      margin: 6px 0;
      border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
      border-radius: 7px;
      background: color-mix(in srgb, currentColor 5%, transparent);
      font: inherit;
    }
    .smrt-elevenlabs-tts-row {
      display: grid;
      grid-template-columns: minmax(92px, auto) minmax(0, 1fr) auto;
      gap: 6px;
      align-items: center;
    }
    .smrt-elevenlabs-tts-row label { font-size: .78em; opacity: .82; }
    .smrt-elevenlabs-tts-row select,
    .smrt-elevenlabs-tts-row button {
      min-width: 0;
      font: inherit;
    }
    .smrt-elevenlabs-tts-tag-area[aria-disabled="true"] {
      opacity: .5;
      filter: grayscale(.35);
    }
    .smrt-elevenlabs-tts-help,
    .smrt-elevenlabs-tts-warning {
      margin: 0;
      font-size: .72em;
      line-height: 1.35;
      opacity: .76;
    }
    .smrt-elevenlabs-tts-warning { color: #f59e0b; opacity: 1; }
    .smrt-elevenlabs-tts-provider {
      font-size: .76em;
      font-weight: 650;
      opacity: .88;
    }
    @media (max-width: 520px) {
      .smrt-elevenlabs-tts-row { grid-template-columns: 1fr; }
    }
  `;
  doc.head.appendChild(style);
}

function getFocusedTextControl(doc) {
  const active = doc.activeElement;
  if (!active || !("value" in active)) return null;
  if (active instanceof doc.defaultView.HTMLTextAreaElement) return active;
  if (
    active instanceof doc.defaultView.HTMLInputElement &&
    /^(text|search|url|email|tel)$/i.test(active.type || "text")
  ) {
    return active;
  }
  return null;
}

function insertText({ doc, value, getText, setText, preferredControl }) {
  const active =
    getFocusedTextControl(doc) ||
    (preferredControl?.isConnected ? preferredControl : null);
  if (active) {
    const start = Number.isInteger(active.selectionStart)
      ? active.selectionStart
      : active.value.length;
    const end = Number.isInteger(active.selectionEnd)
      ? active.selectionEnd
      : start;
    const insertion = insertTextAtSelection(active.value, value, start, end);
    const next = insertion.value;
    active.value = next;
    const caret = insertion.selectionStart;
    active.setSelectionRange?.(
      insertion.selectionStart,
      insertion.selectionEnd,
    );
    active.dispatchEvent(new Event("input", { bubbles: true }));
    setText?.(next, { target: active, selectionStart: caret, selectionEnd: caret });
    return next;
  }

  const current = String(getText?.() || "");
  const next = current ? `${value} ${current}` : `${value} `;
  setText?.(next, { target: null, selectionStart: value.length + 1 });
  return next;
}

export function mountElevenLabsTtsControls({
  root,
  getText = () => "",
  setText = () => {},
  getSettings = () => ({}),
  getCapabilities,
  saveSettings = () => {},
  onGenerate,
  onInsertText,
} = {}) {
  if (!root) throw new Error("ElevenLabs TTS controls require a root element");
  const doc = root.ownerDocument || document;
  ensureStyles(doc);

  const saved = getSettings?.() || {};
  let modelId = normalizeElevenLabsTtsModelId(
    saved.elevenlabsTtsModelId || saved.modelId,
  );
  let capabilities = resolveElevenLabsCapabilities(
    getCapabilities?.() || {
      provider: saved.provider || "elevenlabs",
      model: modelId,
      proxyTtsProvider: saved.proxyTtsProvider,
      proxyToken: saved.proxyToken,
      proxyBaseUrl: saved.proxyBaseUrl,
    },
  );

  root.replaceChildren();
  root.classList.add("smrt-elevenlabs-tts-controls");
  root.innerHTML = `
    <div class="smrt-elevenlabs-tts-provider" data-elevenlabs-provider></div>
    <div class="smrt-elevenlabs-tts-row">
      <label>ElevenLabs model:</label>
      <select data-elevenlabs-model aria-label="ElevenLabs TTS model"></select>
      <span></span>
    </div>
    <div class="smrt-elevenlabs-tts-tag-area">
      <div class="smrt-elevenlabs-tts-row">
        <label>Audio tag:</label>
        <select data-elevenlabs-tag aria-label="Eleven v3 audio tag"></select>
        <button type="button" data-elevenlabs-insert>Insert tag</button>
      </div>
    </div>
    <p class="smrt-elevenlabs-tts-help">Eleven v3: use audio tags, punctuation like …, and CAPITALS for timing and emphasis.</p>
    <p class="smrt-elevenlabs-tts-warning" data-elevenlabs-ssml-warning>Eleven v3 does not support SSML &lt;break&gt; tags; remove them instead of converting them silently.</p>
    <p class="smrt-elevenlabs-tts-warning" data-elevenlabs-warning hidden></p>
  `;

  const modelSelect = root.querySelector("[data-elevenlabs-model]");
  const tagSelect = root.querySelector("[data-elevenlabs-tag]");
  const insertButton = root.querySelector("[data-elevenlabs-insert]");
  const tagArea = root.querySelector(".smrt-elevenlabs-tts-tag-area");
  const warning = root.querySelector("[data-elevenlabs-warning]");
  const provider = root.querySelector("[data-elevenlabs-provider]");
  const help = root.querySelector(".smrt-elevenlabs-tts-help");
  const ssmlWarning = root.querySelector("[data-elevenlabs-ssml-warning]");
  let lastTextControl = null;
  let lastSelection = null;

  const rememberTextCursor = () => {
    const active = getFocusedTextControl(doc);
    if (!active) return;
    lastTextControl = active;
    lastSelection = {
      start: Number.isInteger(active.selectionStart)
        ? active.selectionStart
        : active.value.length,
      end: Number.isInteger(active.selectionEnd)
        ? active.selectionEnd
        : active.value.length,
    };
  };
  root.addEventListener("pointerdown", rememberTextCursor, true);
  doc.addEventListener("selectionchange", rememberTextCursor);
  doc.addEventListener("focusin", rememberTextCursor, true);

  ELEVENLABS_TTS_MODELS.forEach((model) => {
    const option = doc.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    option.title = model.note;
    modelSelect.appendChild(option);
  });
  ELEVENLABS_TTS_TAG_GROUPS.forEach((group) => {
    const optgroup = doc.createElement("optgroup");
    optgroup.label = group.label;
    group.tags.forEach((tag) => {
      const option = doc.createElement("option");
      option.value = tag;
      option.textContent = tag;
      optgroup.appendChild(option);
    });
    tagSelect.appendChild(optgroup);
  });

  function applyModel(
    nextModelId,
    { persist = false, capabilitySettings = null } = {},
  ) {
    modelId = normalizeElevenLabsTtsModelId(nextModelId);
    const latestCapabilities =
      capabilitySettings || getCapabilities?.() || capabilities;
    const activeProvider =
      latestCapabilities.provider ||
      (latestCapabilities.isElevenLabsTts ? "elevenlabs" : "browser");
    capabilities = resolveElevenLabsCapabilities({
      ...latestCapabilities,
      provider: activeProvider,
      model: modelId,
      modelId,
    });
    modelSelect.value = modelId;
    const supportsTags =
      capabilities.isElevenLabsTts && modelId === "eleven_v3";
    root.hidden = !capabilities.isElevenLabsTts;
    provider.textContent = capabilities.providerLabel;
    tagSelect.disabled = !supportsTags;
    insertButton.disabled = !supportsTags;
    tagArea.setAttribute("aria-disabled", String(!supportsTags));
    help.hidden = !supportsTags;
    warning.hidden = supportsTags;
    warning.textContent = supportsTags
      ? ""
      : capabilities.disabledReason || "Audio tags are available only with Eleven v3.";
    ssmlWarning.hidden = !supportsTags;
    if (persist) {
      saveSettings?.({ elevenlabsTtsModelId: modelId });
      root.dispatchEvent(
        new CustomEvent("elevenlabs-tts-model-change", {
          bubbles: true,
          detail: { modelId },
        }),
      );
    }
  }

  modelSelect.addEventListener("change", () =>
    applyModel(modelSelect.value, { persist: true }),
  );
  insertButton.addEventListener("click", () => {
    if (insertButton.disabled) return;
    if (typeof onInsertText === "function") {
      onInsertText(tagSelect.value);
      return;
    }
    if (lastTextControl && lastSelection) {
      lastTextControl.setSelectionRange?.(
        lastSelection.start,
        lastSelection.end,
      );
    }
    insertText({
      doc,
      value: tagSelect.value,
      getText,
      setText,
      preferredControl: lastTextControl,
    });
    rememberTextCursor();
  });

  if (typeof onGenerate === "function") {
    root.addEventListener("elevenlabs-tts-generate", () =>
      onGenerate({ modelId, text: String(getText?.() || "") }),
    );
  }

  applyModel(modelId);
  return Object.freeze({
    getModelId: () => modelId || DEFAULT_ELEVENLABS_TTS_MODEL_ID,
    setModelId: (nextModelId, options) =>
      applyModel(nextModelId, options || {}),
    setCapabilities: (nextCapabilities = {}) => {
      capabilities = resolveElevenLabsCapabilities(nextCapabilities);
      modelId = capabilities.selectedModelId;
      applyModel(modelId, { capabilitySettings: nextCapabilities });
      return capabilities;
    },
    getCapabilities: () => capabilities,
    insertTag: (tag) =>
      typeof onInsertText === "function"
        ? onInsertText(tag)
        : insertText({
            doc,
            value: tag,
            getText,
            setText,
            preferredControl: lastTextControl,
          }),
    destroy: () => {
      doc.removeEventListener("selectionchange", rememberTextCursor);
      doc.removeEventListener("focusin", rememberTextCursor, true);
      root.replaceChildren();
    },
  });
}

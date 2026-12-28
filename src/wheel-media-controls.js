import { ACTION_PANELS, panelSeconds, readWheelAction, wheelForMesh } from "./wheel-actions.js";
import { previewSource } from "./wheel-thumbs.js";

export function appendWheelMediaControls(container, panel, onRun) {
  const section = document.createElement("fieldset");
  section.className = "wheel-editor";
  section.innerHTML = `
    <legend>Selected wheel</legend>
    <label>Wheel <select></select></label>
    <label>GLB button <input type="text" data-action-mesh list="portal-wheel-button-names" autocomplete="off"></label>
    <datalist id="portal-wheel-button-names"></datalist>
    <label>Action
      <select data-action-mode>
        <option value="presentation">Video in panel</option>
        <option value="panel">URL in panel</option>
        <option value="new-tab">Open URL in new tab</option>
      </select>
    </label>
    <label data-panel-field>Panel <select data-action-panel></select></label>
    <label>Action URL <input type="text" data-action-url placeholder="/assets/… or https://…"></label>
    <label>Panel time (seconds) <input type="number" data-action-seconds min="0" max="3600" step=".1" placeholder="Video length / manual"></label>
    <label>Still wheel hold (seconds) <input type="number" data-focus-seconds min="0" max="3600" step=".1" placeholder="Portal default"></label>
    <label>512 <input type="text" data-size="512" placeholder="WebM, MP4 or WebP"></label>
    <label>1024 <input type="text" data-size="1024" placeholder="Narrated WebM or MP4"></label>
    <label><input type="checkbox" data-key> Remove green screen in tutorial</label>
    <label>Tolerance <input type="number" data-chroma="tolerance" min="0" max="1" step=".01"></label>
    <label>Softness <input type="number" data-chroma="softness" min=".01" max="1" step=".01"></label>
    <label>Spill suppression <input type="number" data-chroma="spill" min="0" max="1" step=".01"></label>
    <p data-status></p>
    <p data-feedback role="status"></p>
    <div class="wheel-editor-actions">
      <button type="button" data-apply>Apply</button>
      <button type="button" data-test-action>Test action</button>
      <button type="button" data-export>Export registry JSON</button>
    </div>
  `;
  const select = section.querySelector("select");
  const meshInput = section.querySelector("[data-action-mesh]");
  const meshNames = section.querySelector("datalist");
  const mode = section.querySelector("[data-action-mode]");
  const actionPanel = section.querySelector("[data-action-panel]");
  const panelField = section.querySelector("[data-panel-field]");
  for (const name of ACTION_PANELS) actionPanel.add(new Option(name, name));
  const refreshPanelVisibility = () => {
    panelField.hidden = mode.value === "new-tab";
    actionPanel.disabled = panelField.hidden;
  };
  mode.addEventListener("change", refreshPanelVisibility);
  const actionUrl = section.querySelector("[data-action-url]");
  const duration = section.querySelector("[data-action-seconds]");
  const focusDuration = section.querySelector("[data-focus-seconds]");
  const feedback = section.querySelector("[data-feedback]");
  const status = section.querySelector("[data-status]");
  const sizes = [...section.querySelectorAll("[data-size]")];
  const chroma = [...section.querySelectorAll("[data-chroma]")];
  const key = section.querySelector("[data-key]");
  const defaults = { tolerance: 0.18, softness: 0.12, spill: 0.6 };
  const selected = () => window.wheelThumbs?.wheels.find(wheel => wheel.key === select.value);
  function refreshAction() {
    const wheel = selected();
    const action = wheel?.item["button-actions"]?.[meshInput.value];
    const primary = wheel && meshInput.value === `${wheel.key}_btn1`;
    const item = wheel?.item;
    mode.value = (action?.mode === "left-panel" ? "panel" : action?.mode) || (primary && item.tutorial?.src ? "presentation" :
      item?.["websim-open-new-tab"] ? "new-tab" : "panel");
    actionPanel.value = action?.panel || item?.["widget-panel"] || ACTION_PANELS[0];
    refreshPanelVisibility();
    actionUrl.value = action?.url || (primary ? (mode.value === "presentation" ? item.tutorial.src : item.websim || "") : "");
    duration.value = action?.seconds ?? "";
  }

  const updateWheels = () => {
    if (select.options.length) return;
    for (const wheel of window.wheelThumbs?.wheels ?? []) select.add(new Option(wheel.key, wheel.key));
    if (select.options.length) refresh();
  };

  const refresh = (meshName) => {
    const wheel = selected();
    if (!wheel) return;
    const names = new Set([`${wheel.key}_btn1`, ...Object.keys(wheel.item["button-actions"] || {})]);
    window.panelModel?.traverse(mesh => {
      if (mesh.name && mesh.name !== wheel.key && wheelForMesh(mesh.name) === wheel.key) names.add(mesh.name);
    });
    meshNames.replaceChildren(...[...names].map(name => new Option(name, name)));
    meshInput.value = meshName && names.has(meshName) ? meshName : `${wheel.key}_btn1`;
    focusDuration.value = wheel.item["focus-hold-seconds"] ?? "";
    refreshAction();
    feedback.textContent = "";
    for (const field of sizes) field.value = previewSource(wheel.item, field.dataset.size);
    for (const field of chroma) field.value = wheel.item.tutorial?.chroma?.[field.dataset.chroma] ?? defaults[field.dataset.chroma];
    key.checked = Boolean(wheel.item.tutorial?.chroma?.enabled);
    key.disabled = !wheel.item.tutorial?.src;
    for (const field of chroma) field.disabled = key.disabled;
  };
  select.addEventListener("change", () => refresh());
  meshInput.addEventListener("change", refreshAction);

  function apply() {
    const wheel = selected();
    if (!wheel) { feedback.textContent = "Select a wheel first."; return false; }
    const sources = sizes.map(field => field.value.trim());
    try {
      if (sources[1] && !/\.(webm|mp4)$/i.test(new URL(sources[1],location.origin).pathname)) throw Error();
      for (const src of sources.filter(Boolean)) {
        const url = new URL(src, location.origin);
        if (url.origin !== location.origin || !/\.(webm|mp4|webp)$/i.test(url.pathname)) throw new Error();
      }
    } catch {
      feedback.textContent = "Use local WebM or MP4 for 1024. The 512 slot also accepts WebP.";
      return false;
    }
    const meshName = meshInput.value.trim();
    const url = actionUrl.value.trim();
    if (wheelForMesh(meshName) !== wheel.key || meshName === wheel.key) {
      feedback.textContent = "Use an exact button name belonging to the selected wheel.";
      return false;
    }
    const action = { mode: mode.value, url };
    const seconds = panelSeconds(duration.value);
    const holdSeconds = panelSeconds(focusDuration.value);
    if (!duration.checkValidity() || !focusDuration.checkValidity()) {
      feedback.textContent = "Enter a duration between 0 and 3600 seconds.";
      return false;
    }
    if (mode.value !== "new-tab") {
      action.panel = actionPanel.value;
      if (seconds !== null) action.seconds = seconds;
    }
    if (url && !readWheelAction({ "button-actions": { [meshName]: action } }, meshName, location.href)) {
      feedback.textContent = mode.value === "presentation"
        ? "Video actions need a local MP4 or WebM URL."
        : "Enter an HTTP or HTTPS action URL.";
      return false;
    }
    if (url) (wheel.item["button-actions"] ??= {})[meshName] = action;
    else if (wheel.item["button-actions"]) delete wheel.item["button-actions"][meshName];
    if (holdSeconds === null) delete wheel.item["focus-hold-seconds"];
    else wheel.item["focus-hold-seconds"] = holdSeconds;
    sizes.forEach((field, index) => {
      if (previewSource(wheel.item, field.dataset.size) !== sources[index]) {
        window.wheelThumbs.setSource(wheel, Number(field.dataset.size), sources[index]);
      }
    });
    if (!key.disabled) {
      wheel.item.tutorial.chroma = { enabled: key.checked };
      for (const field of chroma) {
        const name = field.dataset.chroma;
        const value = Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : defaults[name];
        wheel.item.tutorial.chroma[name] = Math.min(1, Math.max(Number(field.min), value));
      }
    }
    feedback.textContent = "Applied. Export registry JSON to keep these settings.";
    return true;
  }

  section.querySelector("[data-apply]").addEventListener("click", apply);
  section.querySelector("[data-test-action]").addEventListener("click", () => {
    if (apply() && window.testPortalWheelAction?.(select.value, meshInput.value.trim())) onRun?.();
    else if (!feedback.textContent || feedback.textContent.startsWith("Applied")) {
      feedback.textContent = "Set an action URL for this button first.";
    }
  });

  section.querySelector("[data-export]").addEventListener("click", () => {
    if (!Array.isArray(window.linkData)) return;
    const controller = window.wheelThumbs;
    const data = structuredClone(window.linkData);
    const settings = controller?.settings();
    const policy = data.find(row => row._wheel_thumbs)?._wheel_thumbs;
    if (settings && policy) {
      policy.enabled = settings.enabled;
      Object.assign(policy.swap, { trigger: "focus-complete", release: "auto", "max-concurrent": 1 });
      Object.assign(policy.animation, { pattern: settings.pattern, "offset-step": settings.offsetStep, "playback-rate": settings.rate });
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
    const anchor = Object.assign(document.createElement("a"), { href: url, download: "smart-collection-linked-data.json" });
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  container.append(section);
  setInterval(() => {
    if (panel.style.display === "none") return;
    updateWheels();
    const wheel = selected();
    if (!wheel) return;
    const state = (handle, url) => {
      if (!url) return "GLB fallback";
      if (!handle) return "standby";
      if (handle.failed) return "failed";
      if (!handle.ready) return "loading";
      return handle.video ? (handle.video.paused ? "paused" : "playing") : "image";
    };
    status.textContent = `512 ${state(wheel.lo, wheel.loUrl)} · 1024 ${state(wheel.hi, wheel.hiUrl)}`;
  }, 350);

  return (wheelName, meshName) => {
    updateWheels();
    if (![...select.options].some(option => option.value === wheelName)) return;
    select.value = wheelName;
    refresh(meshName);
    section.scrollIntoView({ block: "nearest" });
  };
}

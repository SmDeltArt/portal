import { attachChromaKey } from "./chroma-key.js";

export function openTutorial(item, { onPlay, onClose, onDismiss, limitSeconds } = {}) {
  if (document.querySelector("dialog.portal-tutorial[open]")) return;
  const tutorial = item.tutorial;
  const dialog = document.createElement("dialog");
  dialog.className = "portal-tutorial";
  dialog.setAttribute("aria-label", item.title);
  dialog.innerHTML = `
    <header><strong></strong><form method="dialog"><button>Close</button></form></header>
    <div class="tutorial-picture"><video controls playsinline preload="metadata"></video><canvas hidden></canvas></div>
    <div class="tutorial-controls" hidden>
      <button type="button" data-play>Play</button>
      <label>Position <input type="range" min="0" max="0" step=".1" value="0"></label>
    </div>
    <p role="status" hidden></p>
  `;
  dialog.querySelector("strong").textContent = item.title;
  const video = dialog.querySelector("video");
  const status = dialog.querySelector("[role=status]");
  const src = new URL(tutorial.src, location.origin);
  const wasFocused = document.activeElement;
  let played = false;
  const controls = dialog.querySelector(".tutorial-controls");
  const play = controls.querySelector("button");
  const position = controls.querySelector("input");
  play.addEventListener("click", () => {
    if (video.paused) video.play().catch(() => {
      status.hidden = false;
      status.textContent = "Playback could not start.";
    });
    else video.pause();
  });
  position.addEventListener("input", () => { video.currentTime = position.valueAsNumber; });
  video.addEventListener("durationchange", () => {
    position.max = Number.isFinite(video.duration) ? video.duration : 0;
  });
  video.addEventListener("timeupdate", () => {
    position.value = video.currentTime;
    if (limitSeconds > 0 && video.currentTime >= limitSeconds && dialog.open) dialog.close();
  });
  video.addEventListener("play", () => { play.textContent = "Pause"; });
  video.addEventListener("pause", () => { play.textContent = "Play"; });
  const stopKey = tutorial.chroma?.enabled
    ? attachChromaKey(video, dialog.querySelector("canvas"), tutorial.chroma, (keyed) => {
        video.controls = !keyed;
        controls.hidden = !keyed;
      })
    : () => {};
  video.addEventListener("playing", () => {
    played = true;
    onPlay?.();
  });
  video.addEventListener("ended", () => dialog.close());
  video.addEventListener("error", () => {
    status.hidden = false;
    status.textContent = "This tutorial could not be loaded.";
  });
  dialog.addEventListener("close", () => {
    stopKey();
    video.pause();
    video.removeAttribute("src");
    video.load();
    dialog.remove();
    if (played) onClose?.();
    onDismiss?.();
    wasFocused?.focus();
  }, { once: true });
  if (src.origin === location.origin && [".mp4", ".webm"].some(ext => src.pathname.toLowerCase().endsWith(ext))) {
    video.src = src.href;
  } else {
    status.hidden = false;
    status.textContent = "This tutorial source is unavailable.";
  }
  document.body.append(dialog);
  dialog.showModal();
}

export async function renderTutorialCatalogue(container) {
  try {
    const response = await fetch("/config/smart-collection-linked-data.json");
    if (!response.ok) throw new Error("Tutorial registry unavailable");
    const items = await response.json();
    const statusLabels = { "coming-next": "Coming next", "coming-soon": "Coming soon" };
    for (const item of items.filter(row => row.tutorial)) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.title;
      button.disabled = !item.tutorial.src;
      button.addEventListener("click", () => openTutorial(item));
      row.append(button);
      if (statusLabels[item.tutorial.status]) row.append(` ${statusLabels[item.tutorial.status]}`);
      container.append(row);
    }
  } catch {
    const row = document.createElement("li");
    row.textContent = "The tutorial library could not be loaded.";
    container.append(row);
  }
}

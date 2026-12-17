/**
 * SmΔrt Info Bubble — reusable help / tooltip / info-bubble component.
 *
 * A single floating bubble shared by all widgets. Auto-positions relative
 * to the trigger, supports click-to-pin, keyboard access (Esc closes), and
 * picks up translations from SmartI18n when a key is used.
 *
 * Usage A — HTML markup:
 *   <button data-info="scp.info.pickerHelp">?</button>
 *
 *   <script src="shared/smart-i18n.js"></script>
 *   <script src="shared/smart-info-bubble.js"></script>
 *   <script> SmartInfoBubble.install(); </script>
 *
 * Usage B — programmatic:
 *   SmartInfoBubble.show(targetEl, 'Some text', { placement: 'top' });
 *   SmartInfoBubble.hide();
 *
 * Attributes on trigger elements:
 *   data-info            → translation key OR raw text (if key not found)
 *   data-info-html       → raw HTML (sanitize on your side; no auto-escape)
 *   data-info-placement  → "top" | "bottom" | "left" | "right" (default auto)
 *   data-info-trigger    → "hover" (default) | "click" | "focus"
 *   data-info-variant    → "default" | "primary" | "warn" | "danger" (css accent)
 *   data-info-max-width  → number of pixels (default 280)
 */
(function (global) {
  "use strict";

  if (global.SmartInfoBubble) return;

  const CSS = `
    .smart-info-bubble {
      position: fixed;
      z-index: 99999;
      max-width: 280px;
      padding: 8px 10px;
      font: 11px/1.4 "Segoe UI", system-ui, sans-serif;
      color: var(--sib-fg, #e8eaf2);
      background: var(--sib-bg, rgba(24, 26, 42, 0.96));
      border: 1px solid var(--sib-border, rgba(99,102,241,0.4));
      border-radius: 6px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.35);
      backdrop-filter: blur(8px);
      pointer-events: none;
      opacity: 0;
      transform: translateY(2px);
      transition: opacity 0.12s ease, transform 0.12s ease;
      word-wrap: break-word;
    }
    .smart-info-bubble.open {
      opacity: 1;
      transform: translateY(0);
    }
    .smart-info-bubble.pinned {
      pointer-events: auto;
    }
    .smart-info-bubble::after {
      content: "";
      position: absolute;
      width: 8px;
      height: 8px;
      background: inherit;
      border: inherit;
      transform: rotate(45deg);
      pointer-events: none;
    }
    .smart-info-bubble[data-placement="top"]::after {
      bottom: -5px; left: 50%; margin-left: -4px;
      border-top: 0; border-left: 0;
    }
    .smart-info-bubble[data-placement="bottom"]::after {
      top: -5px; left: 50%; margin-left: -4px;
      border-bottom: 0; border-right: 0;
    }
    .smart-info-bubble[data-placement="left"]::after {
      right: -5px; top: 50%; margin-top: -4px;
      border-left: 0; border-bottom: 0;
    }
    .smart-info-bubble[data-placement="right"]::after {
      left: -5px; top: 50%; margin-top: -4px;
      border-right: 0; border-top: 0;
    }
    .smart-info-bubble[data-variant="primary"] { border-color: #6366f1; }
    .smart-info-bubble[data-variant="warn"]    { border-color: #f59e0b; }
    .smart-info-bubble[data-variant="danger"]  { border-color: #ef4444; }
    .smart-info-bubble .sib-close {
      position: absolute; top: 2px; right: 4px;
      background: transparent; border: 0; color: inherit; opacity: 0.55;
      cursor: pointer; font-size: 12px; line-height: 1;
    }
    .smart-info-bubble .sib-close:hover { opacity: 1; }
    body[data-theme="light"] .smart-info-bubble {
      --sib-fg: #1a1d2e;
      --sib-bg: rgba(255,255,255,0.98);
      --sib-border: rgba(99,102,241,0.45);
      box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    }
  `;

  let bubble = null;
  let currentTarget = null;
  let hideTimer = null;
  let pinned = false;
  let docListenersAttached = false;

  function ensureStyles() {
    if (document.getElementById("smart-info-bubble-styles")) return;
    const s = document.createElement("style");
    s.id = "smart-info-bubble-styles";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function ensureBubble() {
    if (bubble) return bubble;
    ensureStyles();
    bubble = document.createElement("div");
    bubble.className = "smart-info-bubble";
    bubble.setAttribute("role", "tooltip");
    bubble.innerHTML =
      '<span class="sib-content"></span><button class="sib-close" aria-label="Close" style="display:none">×</button>';
    document.body.appendChild(bubble);
    bubble.querySelector(".sib-close").addEventListener("click", hide);
    bubble.addEventListener("mouseenter", cancelHide);
    bubble.addEventListener("mouseleave", scheduleHide);
    return bubble;
  }

  function resolveText(trigger) {
    if (!trigger) return "";
    const html = trigger.getAttribute("data-info-html");
    const key = trigger.getAttribute("data-info");
    if (html) return { html };
    if (!key) return { text: trigger.getAttribute("title") || "" };
    const t =
      global.SmartI18n && global.SmartI18n.t ? global.SmartI18n.t(key) : null;
    // if i18n returns the key unchanged, treat the key as raw text
    return { text: t && t !== key ? t : key };
  }

  function position(el, target, placement) {
    const r = target.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // auto: pick side with most room
    if (!placement || placement === "auto") {
      const above = r.top;
      const below = vh - r.bottom;
      const right = vw - r.right;
      const left = r.left;
      placement = [
        ["top", above],
        ["bottom", below],
        ["right", right],
        ["left", left],
      ].sort((a, z) => z[1] - a[1])[0][0];
    }
    el.setAttribute("data-placement", placement);

    let top, left;
    switch (placement) {
      case "top":
        top = r.top - b.height - gap;
        left = r.left + (r.width - b.width) / 2;
        break;
      case "bottom":
        top = r.bottom + gap;
        left = r.left + (r.width - b.width) / 2;
        break;
      case "left":
        top = r.top + (r.height - b.height) / 2;
        left = r.left - b.width - gap;
        break;
      case "right":
        top = r.top + (r.height - b.height) / 2;
        left = r.right + gap;
        break;
    }
    // clamp to viewport
    left = Math.max(4, Math.min(left, vw - b.width - 4));
    top = Math.max(4, Math.min(top, vh - b.height - 4));
    el.style.top = `${top}px`;
    el.style.left = `${left}px`;
  }

  function show(target, override) {
    if (!target) return;
    const el = ensureBubble();
    currentTarget = target;

    let content;
    if (typeof override === "string") content = { text: override };
    else if (override && typeof override === "object") content = override;
    else content = resolveText(target);

    const span = el.querySelector(".sib-content");
    if (content.html) span.innerHTML = content.html;
    else span.textContent = content.text || "";

    const variant =
      target.getAttribute && target.getAttribute("data-info-variant");
    el.setAttribute("data-variant", variant || "default");

    const mw =
      target.getAttribute && target.getAttribute("data-info-max-width");
    el.style.maxWidth = mw ? `${parseInt(mw, 10)}px` : "280px";

    el.classList.add("open");
    // must be visible for getBoundingClientRect
    el.style.opacity = "0";
    const placement =
      target.getAttribute && target.getAttribute("data-info-placement");
    requestAnimationFrame(() => {
      position(el, target, placement);
      el.style.opacity = "";
    });
  }

  function hide() {
    if (!bubble) return;
    bubble.classList.remove("open", "pinned");
    bubble.querySelector(".sib-close").style.display = "none";
    pinned = false;
    currentTarget = null;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    if (pinned) return;
    hideTimer = setTimeout(hide, 120);
  }

  function cancelHide() {
    clearTimeout(hideTimer);
  }

  function pin(target) {
    show(target);
    pinned = true;
    ensureBubble().classList.add("pinned");
    bubble.querySelector(".sib-close").style.display = "";
  }

  /* ─────────────────────── delegated listeners ─────────────────────── */

  function onMouseOver(e) {
    const t = e.target.closest("[data-info], [data-info-html]");
    if (!t) return;
    const trig = t.getAttribute("data-info-trigger") || "hover";
    if (trig !== "hover" && trig !== "focus") return;
    cancelHide();
    show(t);
  }
  function onMouseOut(e) {
    const t = e.target.closest("[data-info], [data-info-html]");
    if (!t) return;
    scheduleHide();
  }
  function onFocusIn(e) {
    const t = e.target.closest("[data-info], [data-info-html]");
    if (!t) return;
    const trig = t.getAttribute("data-info-trigger") || "hover";
    if (trig === "focus" || trig === "hover") show(t);
  }
  function onFocusOut(e) {
    const t = e.target.closest("[data-info], [data-info-html]");
    if (!t) return;
    scheduleHide();
  }
  function onClick(e) {
    const t = e.target.closest("[data-info], [data-info-html]");
    if (!t) return;
    const trig = t.getAttribute("data-info-trigger") || "hover";
    if (trig !== "click") return;
    e.preventDefault();
    if (currentTarget === t && pinned) hide();
    else pin(t);
  }
  function onKey(e) {
    if (e.key === "Escape") hide();
  }
  function onScroll() {
    if (!pinned && bubble && bubble.classList.contains("open")) hide();
    else if (pinned && currentTarget)
      position(
        bubble,
        currentTarget,
        currentTarget.getAttribute("data-info-placement"),
      );
  }

  function install(root) {
    ensureBubble();
    if (docListenersAttached) return;
    const r = root || document;
    r.addEventListener("mouseover", onMouseOver);
    r.addEventListener("mouseout", onMouseOut);
    r.addEventListener("focusin", onFocusIn);
    r.addEventListener("focusout", onFocusOut);
    r.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    docListenersAttached = true;
    // re-apply i18n on locale change
    if (global.SmartI18n && typeof global.SmartI18n.onChange === "function") {
      global.SmartI18n.onChange(() => {
        if (currentTarget) show(currentTarget);
      });
    }
  }

  global.SmartInfoBubble = { install, show, hide, pin };
})(typeof window !== "undefined" ? window : globalThis);

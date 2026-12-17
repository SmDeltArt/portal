/*!
 * smart-icons.js — SmΔrt shared icon system
 *
 * ONE sprite, ONE loader, ONE custom element.
 * Ships with `<smart-icon name="...">` custom element that renders
 * `<svg><use href="#icon-<name>"/></svg>`. Icons inherit `color` so they
 * pick up the surrounding theme automatically, and they plug into
 * SmartInfoBubble + SmartI18n through the usual `data-info*` / `data-i18n*`
 * attributes (they're just elements, no extra wiring needed).
 *
 * Public API (window.SmartIcons):
 *   init({ spriteUrl, preload })    Load sprite (default: auto-resolved to
 *                                   the shared/icons/ sibling of this script).
 *   has(name) -> boolean            Check whether an icon id is registered.
 *   list() -> string[]              List available icon names.
 *   register(name, svgMarkup)       Inject a `<symbol>` at runtime.
 *   whenReady() -> Promise<void>    Resolves once the sprite is in the DOM.
 *
 * Usage:
 *   <script src="shared/smart-icons.js" defer></script>
 *   ...
 *   <smart-icon name="random" size="16"
 *               data-info="scp.tooltip.randomColor"></smart-icon>
 */
(() => {
  "use strict";

  const STATE = {
    ready: false,
    readyPromise: null,
    readyResolve: null,
    icons: new Set(),
    spriteUrl: null,
    container: null,
  };

  STATE.readyPromise = new Promise((res) => (STATE.readyResolve = res));

  function resolveDefaultSpriteUrl() {
    // Find the `<script>` that loaded us, then compute a sibling path.
    const here =
      document.currentScript ||
      [...document.scripts].find((s) =>
        (s.src || "").endsWith("smart-icons.js"),
      );
    if (!here || !here.src) return "icons/smart-icons.svg";
    const base = here.src.replace(/[^/]+$/, "");
    return base + "icons/smart-icons.svg";
  }

  function ensureContainer() {
    if (STATE.container && document.body.contains(STATE.container)) {
      return STATE.container;
    }
    const wrap = document.createElement("div");
    wrap.id = "smart-icons-sprite";
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.cssText =
      "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
    document.body.appendChild(wrap);
    STATE.container = wrap;
    return wrap;
  }

  function indexSymbols(root) {
    root.querySelectorAll("symbol[id]").forEach((sym) => {
      const id = sym.id.replace(/^icon-/, "");
      STATE.icons.add(id);
    });
  }

  async function loadSprite(url) {
    try {
      const res = await fetch(url, { credentials: "omit" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const container = ensureContainer();
      container.innerHTML = text;
      indexSymbols(container);
      STATE.ready = true;
      STATE.readyResolve();
      // Re-evaluate any <smart-icon> already in the DOM so they can render.
      document.querySelectorAll("smart-icon").forEach((el) => el._render?.());
    } catch (err) {
      console.warn("[smart-icons] Failed to load sprite:", url, err);
      // Still resolve so callers don't hang forever; icons will just be empty.
      STATE.ready = true;
      STATE.readyResolve();
    }
  }

  /* ═══ <smart-icon> custom element ═══ */
  class SmartIcon extends HTMLElement {
    static get observedAttributes() {
      return ["name", "size"];
    }
    constructor() {
      super();
    }
    connectedCallback() {
      // Set role=img + accessible name (if title attr present) once.
      if (!this.hasAttribute("role")) this.setAttribute("role", "img");
      this._render();
    }
    attributeChangedCallback() {
      if (this.isConnected) this._render();
    }
    _render() {
      const name = this.getAttribute("name") || "";
      const size = this.getAttribute("size");
      const svgNS = "http://www.w3.org/2000/svg";
      const xlinkNS = "http://www.w3.org/1999/xlink";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      if (size) {
        svg.setAttribute("width", size);
        svg.setAttribute("height", size);
      }
      const use = document.createElementNS(svgNS, "use");
      // `href` is modern; also set xlink:href for older UAs.
      use.setAttribute("href", "#icon-" + name);
      use.setAttributeNS(xlinkNS, "xlink:href", "#icon-" + name);
      svg.appendChild(use);
      this.replaceChildren(svg);
    }
  }
  if (!customElements.get("smart-icon")) {
    customElements.define("smart-icon", SmartIcon);
  }

  /* ═══ Public API ═══ */
  const SmartIcons = {
    init(opts = {}) {
      const url = opts.spriteUrl || resolveDefaultSpriteUrl();
      STATE.spriteUrl = url;
      // Defer until DOM is ready so we have <body> to append the sprite to.
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => loadSprite(url), {
          once: true,
        });
      } else {
        loadSprite(url);
      }
      return STATE.readyPromise;
    },
    has(name) {
      return STATE.icons.has(name);
    },
    list() {
      return [...STATE.icons].sort();
    },
    register(name, svgMarkup) {
      const container = ensureContainer();
      const tmp = document.createElement("div");
      tmp.innerHTML = svgMarkup.trim();
      const symbol = tmp.querySelector("symbol");
      if (!symbol) return false;
      if (!symbol.id) symbol.id = "icon-" + name;
      container.querySelector("svg")?.appendChild(symbol) ||
        container.appendChild(symbol);
      STATE.icons.add(symbol.id.replace(/^icon-/, ""));
      return true;
    },
    whenReady() {
      return STATE.readyPromise;
    },
  };

  // Auto-init on load unless `data-no-autoinit` is set on the script tag.
  const script =
    document.currentScript ||
    [...document.scripts].find((s) => (s.src || "").endsWith("smart-icons.js"));
  if (!script || !script.hasAttribute("data-no-autoinit")) {
    SmartIcons.init();
  }

  window.SmartIcons = SmartIcons;
})();

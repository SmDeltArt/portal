/**
 * SmΔrt Controls — shared UI-tools library
 * =========================================
 *
 * Home of reusable, widget-agnostic UI primitives. Each control is
 * registered as a custom element so any widget can drop it in with
 * zero wiring. Styles live in `smart-controls.css` (or inline theme
 * via CSS custom properties — see each control's docblock).
 *
 * Registry (so far):
 *   <smart-angle-dial>   — compact circular angle picker with 8 snap
 *                          presets (4 cardinals + 4 diagonals) and a
 *                          free-drag balloon thumb. Emits `change`.
 *
 * Conventions
 *   - All controls listen for both mouse and touch.
 *   - All controls respect `prefers-reduced-motion` where relevant.
 *   - All controls expose value through both a `value` property and a
 *     `data-value` attribute + fire a `CustomEvent('change')` whose
 *     `detail` is `{ value, committed }`. `committed=false` during drag,
 *     `true` on release / click-snap.
 *   - Theming is done via CSS custom properties prefixed
 *     `--sc-<control>-<token>`, all falling back to sensible defaults.
 *
 * @module shared/smart-controls
 */
(function () {
  "use strict";
  if (window.SmartControls) return; // idempotent

  // ══════════════════════════════════════════════════════════════════
  // <smart-angle-dial>
  // ══════════════════════════════════════════════════════════════════
  // Usage:
  //   <smart-angle-dial value="90" size="30" snap="6"></smart-angle-dial>
  //
  //   el.value            → current angle (0-359, normalised)
  //   el.addEventListener('change', e => console.log(e.detail.value));
  //
  // Attributes / properties:
  //   value    number  — current angle in degrees (default 90)
  //   size     number  — diameter in px (default 30)
  //   snap     number  — magnetic pull zone in ° around each preset
  //                      (default 6; set 0 to disable snap entirely)
  //   presets  string  — CSV of degrees to snap to & draw ticks at
  //                      (default "0,45,90,135,180,225,270,315")
  //   disabled boolean — greys out the dial and ignores pointer input
  //
  // Convention for the angle number:
  //   0° = up ("to top"), 90° = right, 180° = down, 270° = left.
  //   Matches CSS `linear-gradient(<angle>deg, …)` exactly.

  const DEFAULT_PRESETS = [0, 45, 90, 135, 180, 225, 270, 315];

  class SmartAngleDial extends HTMLElement {
    static get observedAttributes() {
      return ["value", "size", "snap", "presets", "disabled"];
    }

    constructor() {
      super();
      this._value = 90;
      this._snap = 6;
      this._size = 30;
      this._presets = DEFAULT_PRESETS.slice();
      this._dragging = false;
      this._onPointerMove = this._onPointerMove.bind(this);
      this._onPointerUp = this._onPointerUp.bind(this);
    }

    connectedCallback() {
      if (this._built) return;
      this._built = true;
      this.classList.add("smart-angle-dial");
      this.setAttribute("role", "slider");
      this.setAttribute("aria-valuemin", "0");
      this.setAttribute("aria-valuemax", "360");
      this.tabIndex = this.tabIndex === -1 ? 0 : this.tabIndex;

      // Read initial attribute values (defaults are applied in constructor).
      if (this.hasAttribute("value"))
        this._value = this._normAngle(this.getAttribute("value"));
      if (this.hasAttribute("size"))
        this._size = parseInt(this.getAttribute("size"), 10) || 30;
      if (this.hasAttribute("snap"))
        this._snap = parseFloat(this.getAttribute("snap"));
      if (this.hasAttribute("presets"))
        this._presets = this._parsePresets(this.getAttribute("presets"));

      this.style.width = this._size + "px";
      this.style.height = this._size + "px";

      this._render();
      this._bind();
      this._update();
    }

    disconnectedCallback() {
      this._unbind();
    }

    attributeChangedCallback(name, _old, val) {
      if (!this._built) return;
      switch (name) {
        case "value":
          this._value = this._normAngle(val);
          this._update();
          break;
        case "size":
          this._size = parseInt(val, 10) || 30;
          this.style.width = this._size + "px";
          this.style.height = this._size + "px";
          break;
        case "snap":
          this._snap = parseFloat(val);
          break;
        case "presets":
          this._presets = this._parsePresets(val);
          this._render();
          this._update();
          break;
        case "disabled":
          // CSS handles the visual; pointer-events:none is set via selector.
          break;
      }
    }

    // ── Public API ───────────────────────────────────────────────────
    get value() {
      return this._value;
    }
    set value(v) {
      const n = this._normAngle(v);
      if (n === this._value) return;
      this._value = n;
      this.setAttribute("value", n);
      this._update();
    }

    // ── Internals ────────────────────────────────────────────────────
    _normAngle(v) {
      const n = parseFloat(v);
      if (!Number.isFinite(n)) return 0;
      return ((Math.round(n) % 360) + 360) % 360;
    }

    _parsePresets(str) {
      if (!str) return DEFAULT_PRESETS.slice();
      return str
        .split(/[,\s]+/)
        .map((s) => parseFloat(s))
        .filter((n) => Number.isFinite(n))
        .map((n) => ((Math.round(n) % 360) + 360) % 360);
    }

    _render() {
      // Internal SVG coord space is always 0..30 regardless of actual size,
      // so the same numbers work for any rendered dimension via viewBox.
      const ticks = this._presets
        .map((p) => {
          const isCardinal = p % 90 === 0;
          const outer = isCardinal ? 2 : 6.5;
          const inner = isCardinal ? 6 : 8.3;
          const outerX = 15 + 13 * Math.sin((p * Math.PI) / 180);
          const outerY = 15 - 13 * Math.cos((p * Math.PI) / 180);
          const innerX = 15 + 7 * Math.sin((p * Math.PI) / 180);
          const innerY = 15 - 7 * Math.cos((p * Math.PI) / 180);
          const cls = isCardinal ? "sc-tick" : "sc-tick sc-tick-sm";
          return `<line class="${cls}" x1="${outerX.toFixed(2)}" y1="${outerY.toFixed(2)}" x2="${innerX.toFixed(2)}" y2="${innerY.toFixed(2)}"/>
                  <line class="sc-tick-hit" data-angle="${p}" x1="${outerX.toFixed(2)}" y1="${outerY.toFixed(2)}" x2="${innerX.toFixed(2)}" y2="${innerY.toFixed(2)}"/>`;
        })
        .join("");
      this.innerHTML = `<svg viewBox="0 0 30 30" aria-hidden="true">${ticks}</svg><span class="sc-angle-thumb"></span>`;
      this._thumb = this.querySelector(".sc-angle-thumb");
    }

    _update() {
      const rad = (this._value * Math.PI) / 180;
      // Thumb sits on a circle of radius 11 (in the 30×30 coord space)
      // around centre (15,15). 0° is up; angle increases clockwise.
      const cx = 15 + 11 * Math.sin(rad);
      const cy = 15 - 11 * Math.cos(rad);
      if (this._thumb) {
        this._thumb.style.left = (cx / 30) * 100 + "%";
        this._thumb.style.top = (cy / 30) * 100 + "%";
      }
      this.setAttribute("aria-valuenow", this._value);
      this.dataset.value = this._value;
    }

    _bind() {
      this.addEventListener("mousedown", this._onPointerDown);
      this.addEventListener("touchstart", this._onPointerDown, {
        passive: false,
      });
      this.addEventListener("keydown", this._onKeyDown);
    }
    _unbind() {
      this.removeEventListener("mousedown", this._onPointerDown);
      this.removeEventListener("touchstart", this._onPointerDown);
      this.removeEventListener("keydown", this._onKeyDown);
      document.removeEventListener("mousemove", this._onPointerMove);
      document.removeEventListener("mouseup", this._onPointerUp);
      document.removeEventListener("touchmove", this._onPointerMove);
      document.removeEventListener("touchend", this._onPointerUp);
    }

    _onPointerDown = (e) => {
      if (this.hasAttribute("disabled")) return;
      e.preventDefault();
      // Click directly on one of the invisible hit-target lines? Snap and
      // commit in one shot — no drag loop needed.
      const hit =
        e.target && e.target.closest ? e.target.closest(".sc-tick-hit") : null;
      if (hit && hit.dataset.angle != null) {
        this._commit(parseFloat(hit.dataset.angle), true);
        return;
      }
      this._dragging = true;
      this._applyFromPointer(e, /*committed*/ false);
      document.addEventListener("mousemove", this._onPointerMove);
      document.addEventListener("mouseup", this._onPointerUp);
      document.addEventListener("touchmove", this._onPointerMove, {
        passive: false,
      });
      document.addEventListener("touchend", this._onPointerUp);
    };
    _onPointerMove(e) {
      if (!this._dragging) return;
      if (e.cancelable) e.preventDefault();
      this._applyFromPointer(e, /*committed*/ false);
    }
    _onPointerUp() {
      if (!this._dragging) return;
      this._dragging = false;
      document.removeEventListener("mousemove", this._onPointerMove);
      document.removeEventListener("mouseup", this._onPointerUp);
      document.removeEventListener("touchmove", this._onPointerMove);
      document.removeEventListener("touchend", this._onPointerUp);
      // Fire one final committed event so consumers can persist.
      this._emit(true);
    }

    _onKeyDown = (e) => {
      if (this.hasAttribute("disabled")) return;
      const step = e.shiftKey ? 15 : 1;
      let next = this._value;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowUp":
          next += step;
          break;
        case "ArrowLeft":
        case "ArrowDown":
          next -= step;
          break;
        case "Home":
          next = 0;
          break;
        case "End":
          next = 270;
          break;
        case "PageUp":
          next = (Math.floor(next / 45) + 1) * 45;
          break;
        case "PageDown":
          next = (Math.ceil(next / 45) - 1) * 45;
          break;
        default:
          return;
      }
      e.preventDefault();
      this._commit(next, true);
    };

    _applyFromPointer(ev, committed) {
      const r = this.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - cx;
      const py = (ev.touches ? ev.touches[0].clientY : ev.clientY) - cy;
      // atan2(x, -y) → clockwise angle from "up" in radians.
      let deg = (Math.atan2(px, -py) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      if (this._snap > 0) {
        for (const p of this._presets) {
          if (Math.abs(deg - p) <= this._snap) {
            deg = p;
            break;
          }
        }
        // Wrap around 0° boundary.
        if (360 - deg <= this._snap) deg = 0;
      }
      this._commit(deg, committed);
    }

    _commit(angle, committed) {
      const n = this._normAngle(angle);
      const changed = n !== this._value;
      this._value = n;
      this.setAttribute("value", n);
      this._update();
      if (changed || committed) this._emit(committed);
    }

    _emit(committed) {
      this.dispatchEvent(
        new CustomEvent("change", {
          detail: { value: this._value, committed: !!committed },
          bubbles: true,
        }),
      );
    }
  }

  if (!customElements.get("smart-angle-dial")) {
    customElements.define("smart-angle-dial", SmartAngleDial);
  }

  // ══════════════════════════════════════════════════════════════════
  // Export
  // ══════════════════════════════════════════════════════════════════
  window.SmartControls = {
    version: "1.0.0",
    AngleDial: SmartAngleDial,
  };
})();

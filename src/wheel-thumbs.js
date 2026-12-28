// 🎞️ Wheel thumbnails: 512 video loops on the 3×3 wheel, swapped to 1024 video when zoomed in.
// Settings live in the first entry of config/smart-collection-linked-data.json (`_wheel_thumbs`),
// are mirrored on window.WHEEL_THUMB_* so the debug panel (Ctrl+Shift+D) can change them live,
// and every wheel without a configured video keeps its static GLB thumbnail.

export const PATTERNS = ["none", "row", "column", "diagonal", "ring", "snake", "index"];
export const RELEASE_MODES = ["click", "auto"];

const DRIFT_TOLERANCE_S = 0.25;
const SYNC_INTERVAL_MS = 1000;

export const DEFAULTS = Object.freeze({
  enabled: 1,
  hiresZoomZ: 2.2,
  releaseMode: 1,
  maxHires: 1,
  animPattern: 3,
  offsetStep: 0.25,
  playbackRate: 1,
});

const GLOBALS = {
  enabled: "WHEEL_THUMB_ENABLED",
  hiresZoomZ: "WHEEL_THUMB_HIRES_ZOOM_Z",
  releaseMode: "WHEEL_THUMB_RELEASE_MODE",
  maxHires: "WHEEL_THUMB_MAX_HIRES",
  animPattern: "WHEEL_THUMB_ANIM_PATTERN",
  offsetStep: "WHEEL_THUMB_OFFSET_STEP",
  playbackRate: "WHEEL_THUMB_PLAYBACK_RATE",
};

/** Wheel_<row>-<index> → grid cell (row 0-2, col 0-2, index 0-8) or null. */
export function wheelCell(meshName) {
  const match = /^Wheel_([1-3])-([1-9])$/.exec(meshName || "");
  if (!match) return null;
  const index = Number(match[2]) - 1;
  return { row: Number(match[1]) - 1, col: index % 3, index };
}

/** Unit offset (in steps) of a wheel for an animation pattern. */
export function patternUnits(pattern, cell) {
  const { row, col, index } = cell;
  switch (pattern) {
    case "row": return row;
    case "column": return col;
    case "diagonal": return row + col;
    case "ring": return Math.max(Math.abs(row - 1), Math.abs(col - 1));
    case "snake": return row * 3 + (row % 2 ? 2 - col : col);
    case "index": return index;
    default: return 0;
  }
}

/** Playback position (seconds) a looping video should have. */
export function targetTime(elapsedS, rate, offsetS, duration) {
  if (!(duration > 0)) return 0;
  const t = (elapsedS * rate + offsetS) % duration;
  return t < 0 ? t + duration : t;
}

export function circularDiff(a, b, duration) {
  const d = Math.abs(a - b);
  return duration > 0 ? Math.min(d, duration - d) : d;
}

/**
 * Legacy planner retained for older imports. Foreground playback now uses present/restore.
 * wheels: [{ key, qualifies, dist, hold, blocked }]
 * auto  : the closest qualifying wheels, re-evaluated every frame.
 * click : wheels already on 1024 stay (hold) until released by a click; new ones only fill free slots.
 */
export function planHires(wheels, mode, max) {
  const cap = Math.max(0, Math.floor(max));
  const byDist = (a, b) => a.dist - b.dist;
  const out = new Set();
  if (mode === "auto") {
    wheels.filter((w) => w.qualifies).sort(byDist).slice(0, cap).forEach((w) => out.add(w.key));
    return out;
  }
  wheels.filter((w) => w.hold).sort(byDist).slice(0, cap).forEach((w) => out.add(w.key));
  for (const w of wheels.filter((x) => !x.hold && x.qualifies && !x.blocked).sort(byDist)) {
    if (out.size < cap) out.add(w.key);
  }
  return out;
}

export function previewSource(item, size) {
  return item[`thumb-${size}`] ?? item[`thumb-webm-${size}`] ?? "";
}

function makeVideo(url, THREE_) {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  // These small local loops must be seekable even on a simple static server.
  const loading = new AbortController();
  const handle = { video, loading, ready:false, failed:false };
  fetch(url,{signal:loading.signal}).then(response=>{
    if(!response.ok)throw Error(response.statusText);
    return response.blob();
  }).then(blob=>{
    if(!loading.signal.aborted)video.src=handle.objectUrl=URL.createObjectURL(blob);
  }).catch(()=>{if(!loading.signal.aborted)video.src=url;});
  const texture = new THREE_.VideoTexture(video);
  texture.flipY = false; // glTF UV convention, same as the static GLB thumbnail
  texture.colorSpace = THREE_.SRGBColorSpace;
  texture.minFilter = THREE_.LinearFilter;
  texture.magFilter = THREE_.LinearFilter;
  texture.generateMipmaps = false;
  handle.texture=texture;
  return handle;
}

function disposeVideo(handle) {
  if (!handle) return;
  handle.loading?.abort();
  if(handle.objectUrl)URL.revokeObjectURL(handle.objectUrl);
  handle.video?.pause();
  handle.video?.removeAttribute("src");
  handle.video?.load();
  handle.texture.dispose();
}

export class WheelThumbs {
  constructor({ THREE, model, camera, linkData }) {
    this.THREE = THREE;
    this.camera = camera;
    this.policy = linkData.find((item) => item && item._wheel_thumbs)?._wheel_thumbs || {};
    this.epoch = performance.now();
    this.lastSync = 0;
    this.signature = "";
    this.wheels = [];
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.applyPolicyToGlobals();
    this.collect(model, linkData);
    document.addEventListener("visibilitychange", () => this.onVisibility());
  }

  applyPolicyToGlobals() {
    const swap = this.policy.swap || {};
    const anim = this.policy.animation || {};
    const jsonValue = {
      enabled: this.policy.enabled === false ? 0 : DEFAULTS.enabled,
      hiresZoomZ: swap["zoom-z-threshold"],
      releaseMode: RELEASE_MODES.indexOf(swap.release),
      maxHires: swap["max-concurrent"],
      animPattern: PATTERNS.indexOf(anim.pattern),
      offsetStep: anim["offset-step"],
      playbackRate: anim["playback-rate"],
    };
    for (const [key, name] of Object.entries(GLOBALS)) {
      if (typeof window[name] === "number") continue;
      const value = jsonValue[key];
      window[name] = typeof value === "number" && value >= 0 ? value : DEFAULTS[key];
    }
  }

  settings() {
    const read = (key) => (typeof window[GLOBALS[key]] === "number" ? window[GLOBALS[key]] : DEFAULTS[key]);
    return {
      enabled: read("enabled") >= 1,
      hiresZoomZ: read("hiresZoomZ"),
      release: RELEASE_MODES[Math.round(read("releaseMode"))] || "click",
      maxHires: read("maxHires"),
      pattern: PATTERNS[Math.round(read("animPattern"))] || "none",
      offsetStep: read("offsetStep"),
      rate: read("playbackRate"),
    };
  }

  collect(model, linkData) {
    const byName = new Map();
    model.traverse((mesh) => {
      if (mesh.isMesh && wheelCell(mesh.name)) byName.set(mesh.name, mesh);
    });
    for (const item of linkData) {
      const name = item?.["glb-object"];
      const mesh = byName.get(name);
      if (!mesh || !mesh.material?.map) continue;
      mesh.material = mesh.material.clone();
      this.wheels.push({
        key: name,
        item,
        mesh,
        cell: wheelCell(name),
        loUrl: previewSource(item, 512),
        hiUrl: previewSource(item, 1024),
        originalMap: mesh.material.map,
        lo: null,
        hi: null,
        wantHi: false,
        blocked: false,
        shown: "static",
      });
    }
    for (const wheel of this.wheels) this.ensureLo(wheel);
  }

  setSource(wheel, size, source) {
    if(wheel.wantHi)window.portalPlayer?.stop();
    const level = size === 512 ? "lo" : "hi";
    const field = `thumb-${size}`;
    if(size===512 && wheel.item[field]!==source)delete wheel.item["thumb-loop-range"];
    wheel.item[field] = source;
    wheel[`${level}Url`] = source;
    const previous = wheel[level];
    wheel[level] = null;
    this.show(wheel);
    disposeVideo(previous);
    if (level === "lo") this.ensureLo(wheel);
  }

  ensureLo(wheel) {
    if (wheel.lo || !wheel.loUrl) return;
    if (this.reducedMotion) return;
    if (this.loadWebp(wheel, "lo")) return;
    const handle = wheel.lo = makeVideo(wheel.loUrl, this.THREE);
    const range = wheel.item["thumb-loop-range"];
    if (range) handle.video.addEventListener("timeupdate",()=>{
      if (wheel.lo===handle && !wheel.wantHi && !handle.video.seeking && handle.video.currentTime>=range[1])
        this.seek(wheel,handle);
    });
    wheel.lo.video.addEventListener("loadeddata", () => {
      if (wheel.lo !== handle) return;
      const reveal=()=>{
        if(wheel.lo!==handle)return;
        handle.ready=true;
        if(!wheel.wantHi)this.play(handle);
        this.show(wheel);
      };
      this.seek(wheel,handle);
      if(handle.video.seeking)handle.video.addEventListener("seeked",reveal,{once:true});
      else reveal();
    });
    wheel.lo.video.addEventListener("error", () => {
      if (wheel.lo !== handle) return;
      wheel.lo.failed = true;
      console.warn("⚠️ Wheel thumb 512 failed, keeping static thumbnail:", wheel.loUrl);
      this.show(wheel);
    });
  }

  // The presentation player owns the 1024 texture and its independent clock.
  present(key,handle) {
    const wheel=this.wheels.find(w=>w.key===key);
    if(!wheel)return;
    wheel.hi=handle;
    wheel.wantHi=true;
    wheel.shown="hi";
    wheel.lo?.video?.pause();
    wheel.mesh.material.map=handle.texture;
    wheel.mesh.material.needsUpdate=true;
  }

  restore(key) {
    const wheel=this.wheels.find(w=>w.key===key);
    if(!wheel)return;
    wheel.hi=null;
    wheel.wantHi=false;
    wheel.shown="static";
    wheel.mesh.material.map=wheel.originalMap;
    wheel.mesh.material.needsUpdate=true;
    if(!this.disabled){
      this.show(wheel);
      if(wheel.lo?.ready){this.seek(wheel,wheel.lo);this.play(wheel.lo);}
    }
  }

  loadWebp(wheel, level) {
    const source = wheel[`${level}Url`];
    if (!/\.webp$/i.test(new URL(source, location.href).pathname)) return false;
    const loader = new this.THREE.TextureLoader();
    const handle = { video: null, texture: null, ready: false, failed: false };
    wheel[level] = handle;
    handle.texture = loader.load(source, (texture) => {
      if (wheel[level] !== handle) return;
      texture.flipY = false;
      texture.colorSpace = this.THREE.SRGBColorSpace;
      handle.ready = true;
      this.show(wheel);
    }, undefined, () => {
      if (wheel[level] !== handle) return;
      handle.failed = true;
      this.show(wheel);
    });
    return true;
  }

  offsetFor(wheel, settings) {
    const own = Number(wheel.item["thumb-offset"]);
    return patternUnits(settings.pattern, wheel.cell) * settings.offsetStep + (Number.isFinite(own) ? own : 0);
  }

  // Some authored loops fade completely to black. Keep their readable segment
  // on the board, preserving the original files and the common phase clock.
  idleTime(wheel, video, elapsed, settings) {
    const [start,end] = wheel.item["thumb-loop-range"] || [];
    const offset = this.offsetFor(wheel,settings);
    if(start>=0 && end>start && end<=video.duration)
      return start + targetTime(elapsed,settings.rate,offset,end-start);
    return targetTime(elapsed,settings.rate,offset,video.duration);
  }

  seek(wheel, handle) {
    const settings = this.settings();
    const video = handle.video;
    if (!video || !(Number.isFinite(video.duration) && video.duration > 0)) return;
    video.playbackRate = settings.rate;
    video.currentTime = this.idleTime(wheel,video,(performance.now()-this.epoch)/1000,settings);
  }

  play(handle) {
    if (this.suspended || this.disabled || this.reducedMotion || document.hidden) return;
    handle.video?.play().catch(() => {});
  }

  /** Put the right texture on the wheel according to what is wanted and ready. */
  show(wheel) {
    if (this.disabled || wheel.wantHi) return;
    const material = wheel.mesh.material;
    const next=wheel.lo?.ready && !wheel.lo.failed ? "lo" : "static";
    if (next === wheel.shown) return;
    wheel.shown=next;
    material.map=next==="lo"?wheel.lo.texture:wheel.originalMap;
    material.needsUpdate=true;
  }

  /** Call once per frame. */
  update(now = performance.now()) {
    if (!this.wheels.length) return;
    const settings = this.settings();
    if (!settings.enabled) {
      if (!this.disabled) this.disable();
      return;
    }
    if (this.disabled) this.enable();
    const signature = `${settings.pattern}|${settings.offsetStep}|${settings.rate}`;
    if (signature !== this.signature) {
      this.signature = signature;
      this.resync();
    }

    if (now - this.lastSync > SYNC_INTERVAL_MS) {
      this.lastSync = now;
      this.correctDrift(settings);
    }
  }

  resync() {
    this.epoch = performance.now();
    const settings = this.settings();
    for (const wheel of this.wheels) {
      for (const handle of [wheel.lo]) {
        if (handle?.ready && handle.video) {
          this.seek(wheel, handle);
          handle.video.playbackRate = settings.rate;
        }
      }
    }
  }

  correctDrift(settings) {
    if (this.suspended || this.disabled || this.reducedMotion || document.hidden) return;
    const elapsed = (performance.now() - this.epoch) / 1000;
    for (const wheel of this.wheels) {
      const handle = wheel.shown === "lo" ? wheel.lo : null;
      const video = handle?.video;
      if (!video || !(Number.isFinite(video.duration) && video.duration > 0) || video.paused) continue;
      const want = this.idleTime(wheel,video,elapsed,settings);
      if (circularDiff(video.currentTime, want, video.duration) > DRIFT_TOLERANCE_S) video.currentTime = want;
    }
  }

  onVisibility() {
    for (const wheel of this.wheels) {
      const handle = wheel.shown === "lo" ? wheel.lo : null;
      if (!handle?.ready) continue;
      if (document.hidden) handle.video?.pause();
      else this.play(handle);
    }
  }

  suspend() {
    this.suspended=true;
    for(const w of this.wheels)w.lo?.video?.pause();
  }

  resume() {
    this.suspended=false;
    for(const w of this.wheels)if(w.lo?.ready && !w.wantHi)this.play(w.lo);
  }

  enable() {
    this.disabled = false;
    this.signature = "";
    for (const wheel of this.wheels) {
      if (wheel.lo?.ready && !wheel.wantHi) this.play(wheel.lo);
      this.show(wheel);
    }
  }

  disable() {
    window.portalPlayer?.stopWheel();
    this.disabled = true;
    for (const wheel of this.wheels) {
      wheel.wantHi = false;
      if (wheel.lo?.ready) wheel.lo.video?.pause();
      if (wheel.shown !== "static") {
        wheel.mesh.material.map = wheel.originalMap;
        wheel.mesh.material.needsUpdate = true;
        wheel.shown = "static";
      }
    }
  }
}

let controller = null;

/** Initialise once the GLB model and the linked data are both available. */
export function initWheelThumbs({ THREE, model, camera, linkData }) {
  if (controller || !THREE || !model || !camera || !Array.isArray(linkData)) return controller;
  controller = new WheelThumbs({ THREE, model, camera, linkData });
  window.wheelThumbs = controller;
  return controller;
}

export const updateWheelThumbs = (now) => controller?.update(now);

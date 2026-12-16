export const SMART_LIBRARY_PROTOCOL = "smdeltart.library-hub";
export const SMART_LIBRARY_PROTOCOL_VERSION = 2;
export const LIBRARY_HUB_ORIGINS = Object.freeze({
  development: "http://localhost:4173",
  production: "https://widgets.smdeltart.com",
});

const LOCAL_CLIENT_ORIGINS = new Set([
  "http://localhost:3000", "http://localhost:3500", "http://localhost:4173",
  "http://localhost:5500", "http://localhost:5501", "http://localhost:5502",
  "http://localhost:5173", "http://localhost:8080", "http://localhost:8088", "http://localhost:8125",
  "http://localhost:3001", "http://localhost:3501", "http://localhost:5503", "http://localhost:5504",
  "http://localhost:5510", "http://localhost:5511",
  "http://localhost:8000", "http://localhost:8001", "http://localhost:8089",
  "http://127.0.0.1:3000", "http://127.0.0.1:3500", "http://127.0.0.1:4173",
  "http://127.0.0.1:5500", "http://127.0.0.1:5501", "http://127.0.0.1:5502",
  "http://127.0.0.1:5173", "http://127.0.0.1:8080", "http://127.0.0.1:8088", "http://127.0.0.1:8125",
  "http://127.0.0.1:3001", "http://127.0.0.1:3501", "http://127.0.0.1:5503", "http://127.0.0.1:5504",
  "http://127.0.0.1:5510", "http://127.0.0.1:5511",
  "http://127.0.0.1:8000", "http://127.0.0.1:8001", "http://127.0.0.1:8089",
]);
const PRODUCTION_CLIENT_ORIGINS = new Set([
  "https://widgets.smdeltart.com", "https://studio.smdeltart.com", "https://api.smdeltart.com",
  "https://smdeltart.com", "https://studio.caddeltai.com", "https://portal.smdeltart.com",
  "https://media.smdeltart.com", "https://color-picker.smdeltart.com", "https://topic.earth",
  "https://caddeltai.com", "https://caddeltart.com",
  "https://portal.smdeltart.com", "https://studio-caddeltai.vercel.app",
  "https://widgets-smdeltart-team.vercel.app", "https://smdeltart.vercel.app",
]);

export function isTrustedSmartLibraryOrigin(origin) {
  try {
    const url = new URL(origin);
    if (LOCAL_CLIENT_ORIGINS.has(url.origin)) return true;
    if (url.protocol !== "https:") return false;
    if (PRODUCTION_CLIENT_ORIGINS.has(url.origin)) return true;
    const vercelProjects = [
      "collection-widgets",
      "collection-studio",
      "studio-caddeltai",
      "widgets-smdeltart-team",
      "smdeltart",
    ];
    return url.hostname.endsWith(".vercel.app") && vercelProjects.some(
      (project) => url.hostname === `${project}.vercel.app` || url.hostname.startsWith(`${project}-`),
    );
  } catch {
    return false;
  }
}

function defaultHubUrl() {
  const local = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
  return `${local ? LIBRARY_HUB_ORIGINS.development : LIBRARY_HUB_ORIGINS.production}/library-hub.html`;
}

export class SmartLibraryClient extends EventTarget {
  constructor({ hubUrl = defaultHubUrl(), app = "shared", timeout = 15000 } = {}) {
    super();
    this.hubUrl = new URL(hubUrl, globalThis.location?.href || "http://localhost").href;
    this.hubOrigin = new URL(this.hubUrl).origin;
    this.app = app;
    this.timeout = timeout;
    this.popup = null;
    this.port = null;
    this.pending = new Map();
    this.connectPromise = null;
  }

  async connect({ interactive = false } = {}) {
    if (!interactive) return null;
    throw new Error("Library Hub is not included in Portal Clipboard. Use local import/export.");
    if (this.port) return this;
    if (!interactive) return null;
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = new Promise((resolve, reject) => {
      const popup = window.open(this.hubUrl, "smdeltart-library-hub", "popup,width=620,height=720,resizable=yes,scrollbars=yes");
      if (!popup) {
        reject(new Error("Allow the Library Hub popup to link the shared folder."));
        return;
      }
      this.popup = popup;
      let settled = false;
      const timer = setTimeout(() => {
        settled = true;
        clearInterval(retry);
        reject(new Error("The Library Hub did not respond."));
      }, this.timeout);
      const sendHandshake = () => {
        if (settled || popup.closed || this.port) return;
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
          const message = event.data || {};
          if (settled || message.type !== "connected") return;
          settled = true;
          clearTimeout(timer);
          clearInterval(retry);
          this.port = channel.port1;
          this.port.onmessage = (portEvent) => this.handleMessage(portEvent.data);
          this.port.start?.();
          resolve(this);
        };
        channel.port1.start?.();
        popup.postMessage({ protocol: SMART_LIBRARY_PROTOCOL, version: SMART_LIBRARY_PROTOCOL_VERSION, type: "connect", app: this.app }, this.hubOrigin, [channel.port2]);
      };
      const retry = setInterval(sendHandshake, 500);
      setTimeout(sendHandshake, 350);
    }).finally(() => { this.connectPromise = null; });
    return this.connectPromise;
  }

  async connectFrame(frame) {
    if (this.port) return this;
    if (!frame?.contentWindow) throw new Error("Library Hub iframe is unavailable.");
    const frameOrigin = new URL(frame.src, globalThis.location?.href).origin;
    if (frameOrigin !== this.hubOrigin) throw new Error("Library Hub iframe origin does not match the client origin.");
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => reject(new Error("The embedded Library Hub did not respond.")), this.timeout);
      channel.port1.onmessage = (event) => {
        const message = event.data || {};
        if (message.type !== "connected") return;
        clearTimeout(timer);
        this.port = channel.port1;
        this.port.onmessage = (portEvent) => this.handleMessage(portEvent.data);
        this.port.start?.();
        resolve(this);
      };
      channel.port1.start?.();
      frame.contentWindow.postMessage(
        { protocol: SMART_LIBRARY_PROTOCOL, version: SMART_LIBRARY_PROTOCOL_VERSION, type: "connect", app: this.app },
        frameOrigin,
        [channel.port2],
      );
    });
  }

  handleMessage(message) {
    if (message?.type === "event") {
      this.dispatchEvent(new CustomEvent(message.name, { detail: message.detail }));
      return;
    }
    const pending = this.pending.get(message?.requestId);
    if (!pending) return;
    this.pending.delete(message.requestId);
    clearTimeout(pending.timer);
    if (message.ok) pending.resolve(message.result);
    else {
      const error = new Error(message.error?.message || "Library Hub request failed.");
      Object.assign(error, message.error || {});
      pending.reject(error);
    }
  }

  async request(operation, payload = {}, { interactive = false } = {}) {
    if (!this.port) await this.connect({ interactive });
    if (!this.port) throw new Error("Open the Library Hub before using the shared folder.");
    const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`Library Hub request timed out: ${operation}`));
      }, this.timeout);
      this.pending.set(requestId, { resolve, reject, timer });
      this.port.postMessage({ requestId, operation, payload });
    });
  }

  openHub() {
    return this.connect({ interactive: true });
  }

  status(options) { return this.request("status", {}, options); }
  getManifest(options) { return this.request("getManifest", {}, options); }
  listItems(options) { return this.request("listItems", {}, options); }
  listCatalog(options) { return this.request("listCatalog", {}, options); }
  getAsset(assetId, options) { return this.request("getAsset", { assetId }, options); }
  getCatalogAsset(itemId, options) { return this.request("getCatalogAsset", { itemId }, options); }
  getPreview(assetId, options) { return this.request("getPreview", { assetId }, options); }
  saveItem(payload, options) { return this.request("saveItem", payload, options); }
  materializeAsset(payload, options) { return this.request("materializeAsset", payload, options); }
  generatePreview(payload, options) { return this.request("generatePreview", payload, options); }
  forget(options) { return this.request("forget", {}, options); }
}

export function createSmartLibraryClient(options) {
  return new SmartLibraryClient(options);
}

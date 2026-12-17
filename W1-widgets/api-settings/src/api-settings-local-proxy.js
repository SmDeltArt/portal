import {
  LOCAL_PROXY_ENV_VARS,
  clearLocalProxyEnv,
  isLoopbackLocation,
  isValidEnvName,
  localCloudinaryAccount,
  readLocalProxyEnv,
  sanitizeLocalProxyEnv,
  signingCandidates,
  verifyCloudinarySigner,
  writeLocalProxyEnv,
} from "../../shared/smart-cloudinary-signing.js?v=20261104-localproxy1";

const REVEAL_MS = 10_000;

export class ApiSettingsLocalProxyManager {
  constructor({ win = window, doc = document, fetchImpl = win.fetch?.bind(win) } = {}) {
    this.win = win;
    this.doc = doc;
    this.fetchImpl = fetchImpl;
    this._boundHandlers = {};
    this._revealTimers = new Set();
  }

  init() {
    if (this._boundHandlers.save) return this;
    const loopback = isLoopbackLocation(this.win.location);
    const label = this.doc.getElementById("modeLocalProxyLabel");
    const radio = this.doc.getElementById("modeLocalProxy");
    if (!loopback) {
      if (label) label.hidden = true;
      if (radio) radio.disabled = true;
      const panel = this.doc.getElementById("localProxyConfig");
      if (panel) panel.remove();
    }
    this._boundHandlers.save = () => this.save();
    this._boundHandlers.test = () => this.testLocal();
    this._boundHandlers.clear = () => this.clear();
    this._boundHandlers.add = () => this.addCustom();
    this._boundHandlers.addKey = (event) => {
      if (event.key === "Enter") { event.preventDefault(); this.addCustom(); }
    };
    this._boundHandlers.secureTest = () => this.testSecure();
    this._on("localProxySaveBtn", "click", this._boundHandlers.save);
    this._on("localProxyTestBtn", "click", this._boundHandlers.test);
    this._on("localProxyClearBtn", "click", this._boundHandlers.clear);
    this._on("localProxyAddBtn", "click", this._boundHandlers.add);
    this._on("localProxyNewName", "keydown", this._boundHandlers.addKey);
    this._on("testCloudinaryProxyBtn", "click", this._boundHandlers.secureTest);
    if (loopback) this.render();
    return this;
  }

  _on(id, type, handler) {
    this.doc.getElementById(id)?.addEventListener(type, handler);
  }

  _off(id, type, handler) {
    this.doc.getElementById(id)?.removeEventListener(type, handler);
  }

  status(text, kind = "") {
    const el = this.doc.getElementById("localProxyStatus");
    if (!el) return;
    el.textContent = text;
    el.style.color = kind === "ok" ? "#4ade80" : kind === "err" ? "#f87171" : "#9ca3af";
  }

  render() {
    const rows = this.doc.getElementById("localProxyEnvRows");
    if (!rows) return;
    let stored = Object.create(null);
    try {
      stored = readLocalProxyEnv(this.win.localStorage);
    } catch (error) {
      this.status(error.message, "err");
    }
    rows.replaceChildren();
    const names = [
      ...LOCAL_PROXY_ENV_VARS.map((v) => v.name),
      ...Object.keys(stored).filter((name) => !LOCAL_PROXY_ENV_VARS.some((v) => v.name === name)),
    ];
    names.forEach((name) => this._addRow(name, stored[name] || ""));
    this._summarize(stored, "Saved");
  }

  _addRow(name, value) {
    const rows = this.doc.getElementById("localProxyEnvRows");
    const builtIn = LOCAL_PROXY_ENV_VARS.some((v) => v.name === name);
    const row = this.doc.createElement("div");
    row.dataset.envRow = name;
    row.style.cssText = "margin-bottom:8px";
    const label = this.doc.createElement("label");
    label.htmlFor = `localProxyEnv_${name}`;
    label.textContent = name;
    label.style.cssText = "display:block;font:600 0.78em monospace;color:#e0e0e0;margin-bottom:3px";
    const line = this.doc.createElement("div");
    line.style.cssText = "display:flex;gap:6px;align-items:center";
    const input = this.doc.createElement("input");
    input.type = "password";
    input.id = `localProxyEnv_${name}`;
    input.className = "api-key-input";
    input.value = value;
    input.dataset.localProxyEnv = "";
    input.dataset.envName = name;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("data-lpignore", "true");
    input.setAttribute("data-1p-ignore", "true");
    input.setAttribute("data-bwignore", "true");
    input.setAttribute("data-form-type", "other");
    input.style.cssText = "flex:1;margin:0;font-family:monospace;font-size:0.8em";
    const reveal = this.doc.createElement("button");
    reveal.type = "button";
    reveal.className = "dashboard-btn";
    reveal.textContent = "👁 Reveal 10s";
    reveal.style.cssText = "font-size:0.72em;padding:4px 8px;white-space:nowrap";
    reveal.addEventListener("click", () => {
      input.type = "text";
      const timer = this.win.setTimeout(() => {
        input.type = "password";
        this._revealTimers.delete(timer);
      }, REVEAL_MS);
      this._revealTimers.add(timer);
    });
    line.append(input, reveal);
    if (!builtIn) {
      const remove = this.doc.createElement("button");
      remove.type = "button";
      remove.className = "dashboard-btn";
      remove.textContent = "✕";
      remove.title = `Remove ${name} (press Save to persist)`;
      remove.style.cssText = "font-size:0.72em;padding:4px 8px";
      remove.addEventListener("click", () => row.remove());
      line.append(remove);
    }
    row.append(label, line);
    rows.append(row);
    return input;
  }

  addCustom() {
    const input = this.doc.getElementById("localProxyNewName");
    const name = String(input?.value || "").trim().toUpperCase();
    if (!isValidEnvName(name)) {
      this.status("Use UPPER_SNAKE_CASE, e.g. OPENAI_API_KEY.", "err");
      return;
    }
    if (this.doc.querySelector(`[data-env-row="${name}"]`)) {
      this.status(`${name} already exists.`, "err");
      return;
    }
    this._addRow(name, "").focus();
    input.value = "";
    this.status(`${name} added — enter its value, then Save.`);
  }

  collect() {
    const values = Object.create(null);
    this.doc.querySelectorAll("#localProxyEnvRows input[data-env-name]").forEach((input) => {
      values[input.dataset.envName] = input.value;
    });
    return sanitizeLocalProxyEnv(values);
  }

  _summarize(env, prefix) {
    const account = localCloudinaryAccount(env);
    if (account.ready) {
      this.status(`${prefix} on this device · Cloudinary "${account.cloudName}" ready to sign.`, "ok");
    } else if (Object.keys(env).length) {
      this.status(`${prefix}. Cloudinary still needs ${account.missing.join(", ")}.`);
    } else {
      this.status("No local variables saved yet.");
    }
  }

  _notifyParent() {
    try {
      if (this.win.parent !== this.win && this.win.parent.location.origin === this.win.location.origin) {
        this.win.parent.postMessage(
          { type: "smart-widget", action: "cloudinary-signing-changed", data: { version: 1 } },
          this.win.location.origin,
        );
      }
    } catch (_) {}
  }

  save() {
    try {
      const env = writeLocalProxyEnv(this.collect(), this.win.localStorage);
      this._summarize(env, "✅ Saved");
      this._notifyParent();
    } catch (error) {
      this.status(error.message, "err");
    }
  }

  clear() {
    if (!this.win.confirm("Remove all Local Proxy variables from this device?")) return;
    clearLocalProxyEnv(this.win.localStorage);
    this.render();
    this.status("Local Proxy variables removed from this device.");
    this._notifyParent();
  }

  async testLocal() {
    const button = this.doc.getElementById("localProxyTestBtn");
    let env;
    try {
      env = this.collect();
    } catch (error) {
      this.status(error.message, "err");
      return;
    }
    const account = localCloudinaryAccount(env);
    if (!account.ready) {
      this.status(`Enter ${account.missing.join(", ")} first.`, "err");
      return;
    }
    if (button) button.disabled = true;
    this.status("⏳ Testing with Cloudinary (no asset is created or changed)…");
    try {
      const result = await verifyCloudinarySigner({ kind: "local-proxy", label: "Local Proxy" }, {
        env, fetchImpl: this.fetchImpl, cryptoApi: this.win.crypto,
      });
      let saved = Object.create(null);
      try { saved = readLocalProxyEnv(this.win.localStorage); } catch (_) {}
      const unsaved = JSON.stringify(saved) !== JSON.stringify(env) ? " — press Save to use it" : "";
      this.status(result.ok
        ? `✅ Cloudinary approved · ${result.cloudName} · Local Proxy${unsaved}`
        : `❌ ${result.message}`, result.ok ? "ok" : "err");
    } catch (error) {
      this.status(`❌ ${error.message}`, "err");
    } finally {
      if (button) button.disabled = false;
    }
  }

  async testSecure() {
    const out = this.doc.getElementById("proxyTestResult");
    const write = (text, ok) => {
      if (!out) return;
      out.textContent = text;
      out.style.color = ok === true ? "#4ade80" : ok === false ? "#f87171" : "#9ca3af";
    };
    const token = String(this.doc.getElementById("smrtProxyToken")?.value || "").trim();
    if (token.length < 16) {
      write("❌ Enter SMRT_PROXY_TOKEN first.", false);
      return;
    }
    const proxyBaseUrl = String(this.doc.getElementById("proxyBaseUrl")?.value || "").trim();
    const [candidate] = signingCandidates({
      location: this.win.location,
      settings: { providerMode: "proxy", proxyBaseUrl },
      token,
    }).filter((item) => item.kind === "secure-proxy");
    if (!candidate) {
      write("❌ Proxy base URL must be https:// (or http on localhost).", false);
      return;
    }
    write("⏳ Testing Cloudinary through the Secure Proxy…");
    try {
      const result = await verifyCloudinarySigner(candidate, {
        fetchImpl: this.fetchImpl, cryptoApi: this.win.crypto,
      });
      write(result.ok ? `✅ Cloudinary approved · ${result.cloudName} · Secure Proxy` : `❌ ${result.message}`, result.ok);
    } catch (error) {
      write(`❌ ${error.message}`, false);
    }
  }

  cleanup() {
    this._off("localProxySaveBtn", "click", this._boundHandlers.save);
    this._off("localProxyTestBtn", "click", this._boundHandlers.test);
    this._off("localProxyClearBtn", "click", this._boundHandlers.clear);
    this._off("localProxyAddBtn", "click", this._boundHandlers.add);
    this._off("localProxyNewName", "keydown", this._boundHandlers.addKey);
    this._off("testCloudinaryProxyBtn", "click", this._boundHandlers.secureTest);
    this._revealTimers.forEach((timer) => this.win.clearTimeout(timer));
    this._revealTimers.clear();
    this._boundHandlers = {};
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.SmartApiSettingsLocalProxy = new ApiSettingsLocalProxyManager().init();
}

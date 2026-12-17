/*! coi-serviceworker v0.1.7 — MIT — gzukov/coi-serviceworker
 * Enables `crossOriginIsolated` (required by ffmpeg.wasm SharedArrayBuffer)
 * on hosts that don't / can't send COOP+COEP headers (localhost, live-server,
 * GitHub Pages). On Vercel the real headers from vercel.json take precedence
 * and this SW is effectively a no-op fallback.
 *
 * Strategy: SW intercepts every navigation/fetch and injects
 *   Cross-Origin-Opener-Policy: same-origin
 *   Cross-Origin-Embedder-Policy: credentialless
 * on the response. Uses `credentialless` so cross-origin subresources
 * (unpkg, esm.sh, AI APIs) don't need CORP headers.
 */
/* eslint-disable */
if (typeof window === "undefined") {
  // —— Service-worker side ——
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

  self.addEventListener("message", (ev) => {
    if (!ev.data) return;
    if (ev.data.type === "deregister") {
      self.registration
        .unregister()
        .then(() => self.clients.matchAll())
        .then((clients) => clients.forEach((c) => c.navigate(c.url)));
    }
  });

  self.addEventListener("fetch", (event) => {
    const r = event.request;
    if (r.cache === "only-if-cached" && r.mode !== "same-origin") return;
    // Only inject COOP/COEP on same-origin responses.
    // Cross-origin iframes (e.g. color picker) must NOT receive COOP: same-origin
    // — Firefox blocks them and postMessage bridges break.
    const requestUrl = new URL(r.url);
    if (requestUrl.origin !== self.location.origin) return;
    event.respondWith(
      fetch(r)
        .then((response) => {
          if (response.status === 0) return response;
          const headers = new Headers(response.headers);
          headers.set("Cross-Origin-Opener-Policy", "same-origin");
          headers.set("Cross-Origin-Embedder-Policy", "credentialless");
          headers.set("Cross-Origin-Resource-Policy", "cross-origin");
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        })
        .catch((e) => console.error("[coi-sw]", e)),
    );
  });
} else {
  // —— Page side: auto-register ——
  (() => {
    const cfg = Object.assign(
      {
        doReload: true,
        quiet: false,
        shouldRegister: () => true,
        shouldDeregister: () => false,
        onCredentialless: () => true,
      },
      window.coi || {},
    );
    const n = window.navigator;
    const log = cfg.quiet ? () => {} : console.log.bind(console, "[coi-sw]");

    // CRITICAL: do NOT register / reload inside an iframe. Cross-origin
    // isolation is controlled by the top-level document's headers; a SW
    // injecting COOP on a framed subdocument cannot flip `crossOriginIsolated`
    // to true, so `doReload: true` would loop forever. The widget shell
    // already runs the editor in an iframe — in that case bail out and
    // let the host page (or the lazy on-demand call from loadFfmpegWasm)
    // decide whether ffmpeg can run.
    let inIframe = true;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }
    if (inIframe) {
      log(
        "inside iframe — SW registration skipped (top frame controls COOP/COEP)",
      );
      return;
    }

    if (window.crossOriginIsolated !== false) {
      log("already cross-origin isolated, SW not needed");
      return;
    }
    if (!n.serviceWorker || !n.serviceWorker.controller) {
      if (!n.serviceWorker) return log("serviceWorker unavailable");
      if (!cfg.shouldRegister()) return;
      // Reload-loop guard: only do the auto-reload once per page load,
      // tracked via sessionStorage. If the flag is already set we registered
      // on a prior load and the reload did NOT achieve isolation (likely
      // because a cross-origin subresource broke COEP) — stop instead of
      // looping forever.
      const FLAG = "coi-sw-reloaded-once";
      if (cfg.doReload && sessionStorage.getItem(FLAG)) {
        log("already reloaded once without achieving isolation — giving up");
        return;
      }
      n.serviceWorker.register(window.document.currentScript.src).then(
        (reg) => {
          log("registered, scope:", reg.scope);
          reg.addEventListener("updatefound", () => log("update found"));
          if (cfg.doReload) {
            sessionStorage.setItem(FLAG, "1");
            log("reloading to activate cross-origin isolation…");
            window.location.reload();
          }
        },
        (err) => log("registration failed:", err),
      );
    } else {
      if (cfg.shouldDeregister()) {
        n.serviceWorker.controller.postMessage({ type: "deregister" });
      }
    }
  })();
}

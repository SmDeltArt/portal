(() => {
  const overlay = document.querySelector("#loading-overlay");
  const fallback = document.querySelector("#portal-startup-status");
  const detail = document.querySelector("#portal-startup-message");
  const wheels = document.querySelector("#portal-fallback-wheels");
  const canvas = document.querySelector("#canvas-container");
  const header = document.querySelector(".portal-settings-header");
  document.documentElement.dataset.portalState = "loading";
  let appLinks;
  const bootTimer = setTimeout(() => {
    showFallback("The 3D view is taking longer than expected.");
  }, 15000);

  function link(label, target) {
    try {
      if (!target) return null;
      const url = new URL(target, location.href);
      if (!["http:", "https:"].includes(url.protocol)) return null;
      const anchor = document.createElement("a");
      anchor.textContent = label;
      anchor.href = url.href;
      return anchor;
    } catch {
      return null;
    }
  }

  async function renderAppLinks() {
    try {
      const result = await fetch("/config/smart-collection-linked-data.json");
      if (!result.ok) return;
      const registry = await result.json();
      const cards = registry.filter(item => /^Wheel_[1-3]-[1-9]$/.test(item["glb-object"])).map(item => {
        const card = document.createElement("article");
        const title = document.createElement("h2");
        title.textContent = item["short-title"] || item.title;
        card.append(title);
        const app = link("Open app", item["widget-path"] || item.websim || item.github);
        const tutorial = item.tutorial?.src && link(
          "Watch presentation",
          `/W2-player-widget/tutorials.html?wheel=${encodeURIComponent(item["glb-object"])}`,
        );
        if (app) card.append(app);
        if (tutorial) card.append(tutorial);
        if (!app && !tutorial) {
          const unavailable = document.createElement("p");
          unavailable.textContent = "Coming soon";
          card.append(unavailable);
        }
        return card;
      });
      wheels.replaceChildren(...cards);
    } catch (error) {
      console.error("Could not load the app registry:", error);
    }
  }

  function showFallback(message) {
    clearTimeout(bootTimer);
    overlay.hidden = true;
    canvas.hidden = true;
    header.hidden = true;
    document.documentElement.dataset.portalState = "app-list";
    detail.textContent = message;
    fallback.hidden = false;
    appLinks ??= renderAppLinks();
  }

  fallback.querySelector("button").addEventListener("click", () => location.reload());
  window.addEventListener("portal-model-ready", () => {
    clearTimeout(bootTimer);
    canvas.hidden = false;
    header.hidden = false;
    fallback.hidden = true;
  });
  window.addEventListener("portal-startup-error", event => {
    showFallback(/WebGL/i.test(event.detail || "")
      ? "3D is unavailable in this browser window. You can still open the Portal apps below."
      : "The 3D view could not start. You can still open the Portal apps below.");
  });
  import("./main.js?v=portal-player-101").catch(error => {
    console.error("Portal modules failed to load:", error);
    showFallback("The Portal could not load its 3D files. You can still open the apps below.");
  });
})();

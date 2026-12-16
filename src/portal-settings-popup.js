/** Accept Back/Close only from the actual same-origin Settings popup. */
export function bindApiSettingsPopupClose(popup, host = window) {
  const onMessage = (event) => {
    if (event.origin !== host.location.origin || event.data?.type !== "smart-widget" ||
        !["api-settings-back", "api-settings-close"].includes(event.data.action)) return;
    const frame = popup?.element?.querySelector("iframe");
    if (!frame || event.source !== frame.contentWindow) return;
    const url = new URL(frame.src, host.location.href);
    if (url.origin !== host.location.origin || url.pathname !== "/api-settings/") return;
    host.removeEventListener("message", onMessage);
    popup.close();
  };
  host.addEventListener("message", onMessage);
  return () => host.removeEventListener("message", onMessage);
}

/** Recognize Back/Close from the current same-origin API Settings iframe. */
export function isApiSettingsCloseMessage(frame, event, location) {
  if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow ||
      event.data?.type !== "smart-widget" ||
      !["api-settings-back", "api-settings-close"].includes(event.data.action)) return false;
  const url = new URL(frame.src, location.href);
  return url.origin === location.origin && url.pathname === "/00-api-settings/";
}

/** Bind Back/Close for a Settings host that manages its own dismissal. */
export function bindApiSettingsPopupClose(popup, host = window) {
  const onMessage = (event) => {
    if (!isApiSettingsCloseMessage(popup?.element?.querySelector("iframe"), event, host.location)) return;
    host.removeEventListener("message", onMessage);
    popup.close();
  };
  host.addEventListener("message", onMessage);
  return () => host.removeEventListener("message", onMessage);
}

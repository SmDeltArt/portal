export const ACTION_MODES = ["presentation", "panel", "left-panel", "new-tab"];

export const ACTION_PANELS = [
  "Left_info_panel1",
  "Left_Perpendicular_modal_panel1",
  "Bottom_info_panel1",
  "Right_info_panel1",
  "Right_Perpendicular_modal_panel1",
];

export function safeActionUrl(value, base = globalThis.location?.href) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function wheelForMesh(name) {
  return /^Wheel_[1-3]-[1-9](?=$|_(?:btn|bnt))/i.exec(name || "")?.[0] || "";
}

export function panelSeconds(value) {
  if (value === "" || value == null) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds, 3600) : null;
}

export function readWheelAction(item, meshName, base = globalThis.location?.href) {
  const entry = item?.["button-actions"]?.[meshName];
  if (!entry || !ACTION_MODES.includes(entry.mode)) return null;
  const url = safeActionUrl(entry.url, base);
  if (!url) return null;
  if (entry.mode === "presentation") {
    if (url.origin !== new URL(base).origin || !/\.(mp4|webm)$/i.test(url.pathname)) return null;
  }
  if (entry.mode !== "new-tab" && entry.panel != null && !ACTION_PANELS.includes(entry.panel)) return null;
  const panel = entry.mode === "new-tab" ? null : entry.panel ?? ACTION_PANELS[0];
  return { mode: entry.mode, url: url.href, seconds: panelSeconds(entry.seconds), panel };
}

// The registry is the authority for GLB button roles and visibility.
export function wheelButtonBindings(item) {
  return Object.entries(item || {}).flatMap(([key, name]) => {
    const match = /^glb-object-[1-3]-[1-9]-(btn.*)$/.exec(key);
    if (!match || typeof name !== "string" || !name) return [];
    const role = match[1];
    const flag = item["display-" + role];
    return [{ name, role, visible: flag === true || flag === "true" }];
  });
}

export function wheelButtonRole(item, meshName) {
  return wheelButtonBindings(item).find(binding => binding.name === meshName)?.role || null;
}

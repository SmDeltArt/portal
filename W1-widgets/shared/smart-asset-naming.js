export const SMART_ASSET_ROLES = [
  "og",
  "yt-thumb",
  "logo",
  "icon",
  "banner",
  "hero",
  "card",
  "thumb",
  "poster",
  "demo",
  "tutorial",
  "screenshot",
  "mask",
  "texture",
  "sprite",
  "avatar",
  "cover",
  "social-square",
  "social-vertical",
  "story",
  "reel-cover",
];

export function smartSlug(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildSmartAssetPath({
  brand = "smdeltart",
  domain = "widgets",
  project = "widgets",
  collection = "assets",
  year = new Date().getFullYear(),
  slug = "asset",
  role = "demo",
} = {}) {
  return [brand, domain, project, collection, year, smartSlug(slug), role]
    .filter(Boolean)
    .map(smartSlug)
    .join("/");
}

export function buildSmartAssetFilename({
  brand = "smd",
  project = "widgets",
  slug = "asset",
  role = "demo",
  variant = "fixed",
  size = "orig",
  lang = "en",
  version = "001",
  ext = "png",
} = {}) {
  const v = String(version || "001").replace(/^v/i, "").padStart(3, "0");
  return [brand, project, slug, role, variant, size, lang, `v${v}`]
    .map(smartSlug)
    .join("-") + `.${String(ext || "png").replace(/^\./, "")}`;
}

export function parseSmartPublicId(publicId) {
  const parts = String(publicId || "").split("/").filter(Boolean);
  const file = parts.pop() || "";
  const name = file.replace(/\.[^.]+$/, "");
  const meta = {
    brand: parts[0] || "",
    domain: parts[1] || "",
    project: parts[2] || "",
    collection: parts[3] || "",
    year: parts[4] || "",
    slug: parts[5] || "",
    asset_role: parts.find((part) => SMART_ASSET_ROLES.includes(part)) || "",
  };
  const rolePattern = SMART_ASSET_ROLES.map((role) => role.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const match = name.match(new RegExp(`^([^-]+)-([^-]+)-(.+)-(${rolePattern})-([a-z0-9-]+)-(\\d+x\\d+|orig)-([a-z]{2})-v(\\d+)$`, "i"));
  if (match) {
    meta.brand = meta.brand || match[1];
    meta.project = meta.project || match[2];
    meta.slug = match[3];
    meta.asset_role = meta.asset_role || match[4];
    meta.variant = match[5];
    meta.size = match[6];
    meta.language = match[7];
    meta.version = match[8];
  }
  if (meta.brand && meta.project && meta.slug) {
    meta.content_unit_id = `${meta.brand}-${meta.project}-${meta.slug}`;
  }
  return meta;
}

/**
 * SmΔrt API Settings — restricted edition host policy.
 * Portal host policy for the verified restricted edition.
 */
window.SMART_DOMAIN_GUARD_CONFIG = {
  enabled: true,
  allowedHosts: ["portal.smdeltart.com","portal.vercel.app","localhost","127.0.0.1"],
  allowedHostPatterns: [],
  allowSubdomains: false,
  allowFileProtocol: false,
  officialUrl: "https://portal.smdeltart.com/api-settings/",
};

window.SMART_CDN_POLICY = {
  enabled: true,
  allowedScriptHosts: [],
};

window.DOMAIN_CONFIG = window.SMART_DOMAIN_GUARD_CONFIG;

// The developer UI does not exist in this edition (no URL flag, no session flag).
window.DOMAIN_CONFIG.showDeveloperUI = function showDeveloperUI() {
  return false;
};

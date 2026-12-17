/* W1 public domain config: no developer/admin UI */
window.SMART_DOMAIN_GUARD_CONFIG = {enabled:true,allowedHosts:['widgets.smdeltart.com','localhost','127.0.0.1'],allowSubdomains:false,allowFileProtocol:false,officialUrl:'https://widgets.smdeltart.com/?app=api',showDeveloperUI:()=>false};
window.SMART_CDN_POLICY={enabled:true,allowedScriptHosts:['cdn.jsdelivr.net']};
window.DOMAIN_CONFIG=window.SMART_DOMAIN_GUARD_CONFIG;

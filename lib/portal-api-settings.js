/** Shared Portal navigation only. Settings and providers use the existing public adapter. */
(function (global) {
  'use strict';
  if (global.PortalApiSettings) return;
  const settingsPath = '/api-settings/';
  function open() {
    try {
      let host = global;
      for (let depth = 0; depth < 8; depth++) {
        if (host.location.origin !== global.location.origin) break;
        if (typeof host.openAPISettingsWidget === 'function' && host.openAPISettingsWidget !== open) {
          host.openAPISettingsWidget();
          return settingsPath;
        }
        if (!host.parent || host.parent === host) break;
        host = host.parent;
      }
    } catch (_) { /* Cross-origin frames do not receive settings or credentials. */ }
    global.location.assign(settingsPath);
    return settingsPath;
  }
  Object.defineProperty(global, 'PortalApiSettings', {
    value: Object.freeze({ settingsPath, open }), writable: false, configurable: false,
  });
})(window);

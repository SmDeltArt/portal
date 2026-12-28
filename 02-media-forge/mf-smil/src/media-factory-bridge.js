export const BRIDGE_FORMATS = Object.freeze([
  { key: '1:1', w: 1080, h: 1080 },
  { key: '9:16', w: 1080, h: 1920 },
  { key: '16:9', w: 1920, h: 1080 },
]);

export function createMediaFactoryBridge({ buildPayload, download } = {}) {
  return {
    formats: BRIDGE_FORMATS,
    async send() {
      const payload = await buildPayload?.();
      if (!payload) return null;
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, location.origin);
      } else {
        await download?.(payload);
      }
      return payload;
    },
  };
}

export function isMediaFactoryBridgePayload(value) {
  return value?.type === 'media-forge:media-factory-import' &&
    value?.schema === 'smdeltart.media-factory.blob-bridge';
}


export const SMART_MESSAGE_VERSION = 1;

const HTTP_PROTOCOLS = new Set(["http:", "https:"]);

function parseHttpUrl(value, base) {
  const url = new URL(value, base);
  if (!HTTP_PROTOCOLS.has(url.protocol)) {
    throw new Error("iframe messaging requires an http:// or https:// origin");
  }
  return url;
}

export function expectedFrameOrigin(frame, baseHref = globalThis.location?.href) {
  const source = frame?.getAttribute?.("src") || frame?.src;
  if (!source || source === "about:blank") {
    throw new Error("iframe source must be loaded before messaging");
  }
  return parseHttpUrl(source, baseHref).origin;
}

export function expectedParentOrigin({
  referrer = globalThis.document?.referrer,
  currentHref = globalThis.location?.href,
} = {}) {
  if (!referrer) throw new Error("embedded messaging requires a parent referrer");
  return parseHttpUrl(referrer, currentHref).origin;
}

export function createMessageEnvelope(type, payload = {}, requestId) {
  return {
    version: SMART_MESSAGE_VERSION,
    type,
    requestId:
      requestId ||
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    payload,
  };
}

export function validateMessageEnvelope(message, allowedTypes, payloadValidators = {}) {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return { ok: false, reason: "message envelope must be an object" };
  }
  if (message.version !== SMART_MESSAGE_VERSION) {
    return { ok: false, reason: "unsupported message version" };
  }
  if (typeof message.type !== "string" || !allowedTypes.has(message.type)) {
    return { ok: false, reason: "unknown message type" };
  }
  if (typeof message.requestId !== "string" || !message.requestId.trim()) {
    return { ok: false, reason: "requestId must be a non-empty string" };
  }
  if (!message.payload || typeof message.payload !== "object" || Array.isArray(message.payload)) {
    return { ok: false, reason: "payload must be an object" };
  }
  const validatePayload = payloadValidators[message.type];
  if (validatePayload && !validatePayload(message.payload)) {
    return { ok: false, reason: `malformed payload for ${message.type}` };
  }
  return { ok: true, envelope: message };
}

export function validateMessageEvent(
  event,
  { expectedSource, expectedOrigin, allowedTypes, payloadValidators },
) {
  if (!expectedSource || event.source !== expectedSource) {
    return { ok: false, reason: "unexpected message source window" };
  }
  if (!expectedOrigin || event.origin !== expectedOrigin) {
    return { ok: false, reason: `unexpected message origin: ${event.origin || "<empty>"}` };
  }
  return validateMessageEnvelope(event.data, allowedTypes, payloadValidators);
}

export function postFrameMessage(frame, type, payload = {}, requestId) {
  if (!frame?.contentWindow) throw new Error("iframe window is unavailable");
  const envelope = createMessageEnvelope(type, payload, requestId);
  frame.contentWindow.postMessage(envelope, expectedFrameOrigin(frame));
  return envelope.requestId;
}

export function postParentMessage(type, payload = {}, requestId) {
  if (globalThis.parent === globalThis) throw new Error("parent window is unavailable");
  const envelope = createMessageEnvelope(type, payload, requestId);
  globalThis.parent.postMessage(envelope, expectedParentOrigin());
  return envelope.requestId;
}
export const REQUEST_STATUSES = Object.freeze({
  BILLABLE_CONSENT_REQUIRED_IN_SETTINGS:'AUTH REJECTED', SAVE_SETTINGS_BEFORE_START:'ERROR',
  AUTH_REQUIRED:'AUTH REJECTED', ACCESS_TIMEOUT:'TIMEOUT', AUTH_REJECTED:'AUTH REJECTED', MODEL_NOT_ALLOWED:'MODEL UNTESTED', INVALID_RESPONSE:'INVALID RESPONSE',
  REQUEST_REJECTED:'ERROR', UPSTREAM_REJECTED:'ERROR', RELAY_UNAVAILABLE:'RELAY UNAVAILABLE', PUBLIC_DISABLED:'OFFLINE', UNSUPPORTED_ADAPTER:'OFFLINE',
  OPERATOR_SESSION_REQUIRED:'AUTH REJECTED', OPERATOR_SESSION_EXPIRED:'AUTH REJECTED', OPERATOR_SESSION_REVOKED:'AUTH REJECTED', OPERATOR_AUTHORIZATION_REQUIRED:'AUTH REJECTED', OPERATOR_NOT_CONFIGURED:'RELAY UNAVAILABLE', OPERATOR_STORE_UNAVAILABLE:'RELAY UNAVAILABLE', OPERATOR_STORE_BUSY:'RELAY UNAVAILABLE', MODEL_UNTESTED:'MODEL UNTESTED', MATCH_ACTIVE:'ERROR', STALE_MATCH:'ERROR', RATE_LIMITED:'ERROR',
  DECISION_TIMEOUT:'TIMEOUT', UPSTREAM_TIMEOUT:'TIMEOUT', BUDGET_STOP:'ERROR',
});
export class ArenaRequestError extends Error {
  constructor(code) { super(code); this.code = Object.hasOwn(REQUEST_STATUSES,code) ? code : 'RELAY_UNAVAILABLE'; }
}
export async function responseError(response) {
  let data=null;
  try { data=await response.json(); } catch { /* Error bodies are optional and never surfaced. */ }
  const fallback = response.status === 401 ? 'AUTH_REJECTED' : response.status === 400 ? 'REQUEST_REJECTED' : response.status === 504 ? 'UPSTREAM_TIMEOUT' : 'RELAY_UNAVAILABLE';
  const error=new ArenaRequestError(Object.hasOwn(REQUEST_STATUSES,data?.code)?data.code:fallback);
  error.httpStatus=response.status;
  error.source=['operator','configuration','upstream','model','credential'].includes(data?.source)?data.source:response.status===404?'route':undefined;return error;
}

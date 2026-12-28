import { publicDecisionTelemetry } from './MatchTelemetry.js';
import { isRecoverableTurnError } from './request-status.js';
export const ARENA_FRAME_PROTOCOL = 'tetrais-arena-frame/v1';
const codes = new Set(['OPERATOR_SESSION_REQUIRED','OPERATOR_SESSION_EXPIRED','OPERATOR_SESSION_REVOKED','OPERATOR_AUTHORIZATION_REQUIRED','OPERATOR_NOT_CONFIGURED','OPERATOR_STORE_UNAVAILABLE','OPERATOR_STORE_BUSY','MODEL_UNTESTED','MATCH_ACTIVE','RATE_LIMITED','FRAME_ERROR','BAD_PAYLOAD','NOT_READY','STALE_MATCH','CANCELLED','PUBLIC_DISABLED','AUTH_REQUIRED_IN_SETTINGS','BILLABLE_CONSENT_REQUIRED_IN_SETTINGS','SAVE_SETTINGS_BEFORE_START','UNSUPPORTED_ADAPTER','AUTH_REJECTED','MODEL_NOT_ALLOWED','REQUEST_REJECTED','UPSTREAM_REJECTED','RELAY_UNAVAILABLE','DECISION_TIMEOUT','UPSTREAM_TIMEOUT','INVALID_RESPONSE','BUDGET_STOP']);
export function frameError(value) {
  const candidate=value?.code || value?.message;
  const code=codes.has(candidate)||['DECISION_UNRECOVERABLE','MATCH_TIME_CAP'].includes(candidate)||isRecoverableTurnError({code:candidate})?candidate:'FRAME_ERROR';
  return Object.assign(new Error(code),{code,...(value?.telemetry?{telemetry:publicDecisionTelemetry(value.telemetry)}:{})});
}
export function publicFramePayload(value, maximum = 20_100_000) {
  let text;
  try { text=JSON.stringify(value, (key,item)=>{
    if (/^(?:token|apiKey|password|authorization|credentials|proxyBaseUrl|baseUrl|rawResponse)$/i.test(key)) throw Error('Private field');
    return item;
  }); } catch { throw frameError({code:'BAD_PAYLOAD'}); }
  if (text === undefined || text.length>maximum) throw frameError({code:'BAD_PAYLOAD'});
  return JSON.parse(text);
}
export function acceptsFrameEvent(event, {peer,origin,session}) {
  const d=event.data;
  return event.source===peer && event.origin===origin && d?.protocol===ARENA_FRAME_PROTOCOL && d.session===session;
}

// A bounded, exact-source RPC transport. It owns no game or provider settings.
export class ArenaFrameChannel {
  constructor({local,peer,origin,session,prefix,handlers={},onEvent=()=>{}}) {
    if (!/^[a-f0-9]{32}$/.test(session) || !['p','c'].includes(prefix) || new URL(origin).origin!==origin) throw Error('Invalid frame channel');
    Object.assign(this,{local,peer,origin,session,prefix,handlers,onEvent});
    this.sequence=0;this.pending=new Map();this.received=new Map();this.closed=false;
    this.bound=event=>{void this.receive(event);};local.addEventListener('message',this.bound);
  }
  send(message) {
    if(this.closed) return;
    this.peer.postMessage(publicFramePayload({protocol:ARENA_FRAME_PROTOCOL,session:this.session,...message}),this.origin);
  }
  notify(name,payload) {this.send({kind:'event',name,payload});}
  request(method,payload={}, {signal,timeoutMs=15000}={}) {
    if(this.closed || signal?.aborted) return Promise.reject(frameError({code:'CANCELLED'}));
    const id=this.prefix+':'+(++this.sequence);
    return new Promise((resolve,reject)=>{
      const finish=(error,result)=>{const entry=this.pending.get(id);if(!entry)return;clearTimeout(entry.timer);signal?.removeEventListener('abort',abort);this.pending.delete(id);error?reject(error):resolve(result);};
      const abort=()=>{this.send({kind:'cancel',id});finish(frameError({code:'CANCELLED'}));};
      const timer=setTimeout(()=>{this.send({kind:'cancel',id});finish(frameError({code:'DECISION_TIMEOUT'}));},timeoutMs);
      this.pending.set(id,{finish,timer});signal?.addEventListener('abort',abort,{once:true});
      if(signal?.aborted){abort();return;}
      try {this.send({kind:'request',id,method,payload});} catch(error) {finish(frameError(error));}
    });
  }
  async receive(event) {
    if(this.closed || !acceptsFrameEvent(event,this))return;
    let d;try{d=publicFramePayload(event.data);}catch{return;}
    const keys=Object.keys(d).sort().join(',');
    if(d.kind==='event' && keys==='kind,name,payload,protocol,session' && typeof d.name==='string' && d.name.length<50){
      try{this.onEvent(d.name,d.payload);}catch{/* Observers cannot alter RPC execution. */}return;
    }
    if(!/^[pc]:[1-9][0-9]{0,8}$/.test(d.id || ''))return;
    if(d.kind==='reply' && keys==='error,id,kind,payload,protocol,session'){
      if(!d.id.startsWith(this.prefix+':'))return;
      this.pending.get(d.id)?.finish(d.error?frameError({code:d.error,telemetry:d.payload?.telemetry}):null,d.payload);return;
    }
    if(d.id.startsWith(this.prefix+':'))return;
    if(d.kind==='cancel' && keys==='id,kind,protocol,session'){this.received.get(d.id)?.controller.abort();return;}
    if(d.kind!=='request' || keys!=='id,kind,method,payload,protocol,session' || typeof d.method!=='string' || !Object.hasOwn(this.handlers,d.method))return;
    const fingerprint=JSON.stringify([d.method,d.payload]);
    let entry=this.received.get(d.id);
    if(entry && entry.fingerprint!==fingerprint)return;
    if(!entry){
      // Fail closed instead of evicting IDs and enabling duplicate execution.
      if(this.received.size>=4096)return;
      const controller=new AbortController();
      entry={controller,fingerprint,result:Promise.resolve().then(()=>this.handlers[d.method](d.payload,{signal:controller.signal}))
        .then(payload=>({payload:publicFramePayload(payload ?? null),error:null})).catch(error=>{const safe=frameError(error);return {payload:safe.telemetry?{telemetry:safe.telemetry}:null,error:safe.code};})};
      this.received.set(d.id,entry);
    }
    const reply=await entry.result;
    this.send({kind:'reply',id:d.id,...reply});
  }
  cleanup() {
    this.closed=true;this.local.removeEventListener('message',this.bound);
    for(const entry of this.pending.values())entry.finish(frameError({code:'CANCELLED'}));
    for(const entry of this.received.values())entry.controller.abort();
    this.received.clear();
  }
}

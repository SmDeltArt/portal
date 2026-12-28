import { ARENA_FRAME_PROTOCOL, ArenaFrameChannel, frameError } from '../../src/arena/arena-frame-channel.js';
import { validateFrameConfiguration } from '../../src/arena/arena-frame-configuration.js';
import { validateArenaPreferences } from '../../src/ui/ArenaPresentationManager.js';
import { validateHumanCommand } from '../../src/arena/competition-contract.js';
import { validateCameraCommand } from '../../src/render/camera-commands.js';

// Presentation-only controller. It delegates all play/replay to battle.js.
export function initializeEmbeddedArena(controller) {
  let channel=null,configuration=null,finished=false,timer,lastState='';
  const origin=location.origin,parent=window.parent;
  const empty=payload=>{if(!payload || Object.keys(payload).length)throw frameError({code:'BAD_PAYLOAD'});};
  const ready=()=>parent.postMessage({protocol:ARENA_FRAME_PROTOCOL,kind:'ready'},origin);
  const publish=()=>{
    if(!channel)return;
    const state={...controller.state(),matchId:configuration?.matchId||'',finished};
    const serialized=JSON.stringify(state);if(serialized!==lastState){lastState=serialized;channel.notify('state',state);}
  };
  const handlers={
    humanAction(payload){const value=validateHumanCommand(payload);if(!configuration||value.matchId!==configuration.matchId||configuration.snapshot.players[0]?.provider!=='human'||!controller.running())throw frameError({code:'STALE_MATCH'});return controller.humanAction(value.action,value.round);},
    preferences(payload){controller.preferences(validateArenaPreferences(payload));publish();return null;},
    pauseMatch(payload){empty(payload);controller.pauseMatch();publish();return null;},
    resumeMatch(payload){empty(payload);controller.resumeMatch();publish();return null;},
    authorizeContinuation(payload){empty(payload);void controller.authorizeContinuation();return null;},
    async openSavedCheckpoint(payload){empty(payload);await controller.openSavedCheckpoint();publish();return null;},
    camera(payload){return controller.camera(validateCameraCommand(payload));},
    presentation(payload){if(!payload||Object.keys(payload).join(',')!=='active'||typeof payload.active!=='boolean')throw frameError({code:'BAD_PAYLOAD'});controller.presentation(payload.active);return null;},
    configure(payload){
      if(controller.running())throw frameError({code:'NOT_READY'});
      const next=validateFrameConfiguration(payload);
      if(next.mode==='live' && window.TetraisArenaEdition?.liveRelay===false)throw frameError({code:'PUBLIC_DISABLED'});
      configuration=next;finished=false;controller.configure(next);publish();return null;
    },
    start(payload){
      if(!configuration || Object.keys(payload||{}).join(',')!=='matchId' || payload.matchId!==configuration.matchId)throw frameError({code:'STALE_MATCH'});
      if(controller.running()||finished||configuration.mode==='replay')throw frameError({code:'NOT_READY'});
      // Acknowledge immediately. The runner remains the sole match coordinator.
      void controller.start().finally(()=>{finished=true;publish();});publish();return null;
    },
    async stop(payload){empty(payload);await controller.stop();publish();return null;},
    recordingCamera(payload){if(Object.keys(payload||{}).join(',')!=='active'||typeof payload.active!=='boolean')throw frameError({code:'BAD_PAYLOAD'});controller.recordingCamera(payload.active);publish();return null;},
    recordingMode(payload){if(Object.keys(payload||{}).join(',')!=='enabled'||typeof payload.enabled!=='boolean')throw frameError({code:'BAD_PAYLOAD'});controller.recordingMode(payload.enabled);publish();return null;},
    recordingStart(payload){
      const muted=payload?.muted===true&&Object.keys(payload).join(',')==='muted';
      if(!muted)empty(payload);
      controller.recordingStart(muted);publish();return null;
    },
    play(payload){empty(payload);controller.play();publish();return null;},
    pause(payload){empty(payload);controller.pause();publish();return null;},
    restart(payload){empty(payload);controller.restart();publish();return null;},
    seek(payload){if(Object.keys(payload||{}).join(',')!=='round'||!Number.isInteger(payload.round)||payload.round<0||payload.round>500)throw frameError({code:'BAD_PAYLOAD'});controller.seek(payload.round);publish();return null;},
    scoreSeek(payload){
      if(Object.keys(payload||{}).join(',')!=='direction'||![-1,1].includes(payload.direction))throw frameError({code:'BAD_PAYLOAD'});
      controller.scoreSeek(payload.direction);publish();return null;
    },
    pace(payload){if(Object.keys(payload||{}).join(',')!=='milliseconds'||![250,1000,2000].includes(payload.milliseconds))throw frameError({code:'BAD_PAYLOAD'});controller.pace(payload.milliseconds);return null;},
    async loadReplay(payload){
      const keys=Object.keys(payload||{}).sort().join(',');
      if(controller.running()||(keys!=='record'&&(keys!=='paused,record'||payload.paused!==true)))throw frameError({code:'BAD_PAYLOAD'});
      await controller.load(payload.record,{paused:payload.paused===true});finished=false;publish();return null;
    },
    exportReplay(payload){empty(payload);if(controller.running())throw frameError({code:'NOT_READY'});return controller.record();}
  };
  const receive=event=>{
    if(event.source!==parent||event.origin!==origin||event.data?.protocol!==ARENA_FRAME_PROTOCOL)return;
    const d=event.data;
    if(d.kind==='hello'&&Object.keys(d).sort().join(',')==='kind,protocol'){ready();return;}
    if(channel || d.kind!=='init'||Object.keys(d).sort().join(',')!=='kind,protocol,session'||!/^[a-f0-9]{32}$/.test(d.session))return;
    channel=new ArenaFrameChannel({local:window,peer:parent,origin,session:d.session,prefix:'c',handlers});publish();
  };
  window.addEventListener('message',receive);timer=setInterval(publish,100);ready();
  window.addEventListener('pagehide',()=>{clearInterval(timer);channel?.cleanup();window.removeEventListener('message',receive);controller.stop();});
  return Object.freeze({
    get configuration(){return configuration;},
    adapters(){
      if(!channel||configuration?.mode!=='live')throw frameError({code:'NOT_READY'});
      return configuration.snapshot.players.map((player,index)=>player.provider==='human'?null:{
        plan:({turn,signal})=>channel.request('decision',{matchId:configuration.matchId,side:['A','B'][index],turn},{signal,timeoutMs:Math.min(configuration.snapshot.decisionDeadlineMs,...configuration.snapshot.players.map(p=>p.timeoutMs))+1000}),
        recover:({authorize,signal})=>channel.request('recoverDecision',{matchId:configuration.matchId,side:['A','B'][index],authorize},{signal,timeoutMs:authorize?310000:16000})
      });
    }
  });
}

import { bonusChallengeOptions, BONUS_REWARD_OPTIONS, BONUS_TIME_OPTIONS } from './constants.js';

// One shared clock, independent of piece/strategy RNG and provider response order.
// Arena: one second per completed placement round. Normal versus: active wall seconds.
export class SharedBonusManager {
  constructor(engines, { seed = engines[0]?.initialSeed, realtime = false, round = 0 } = {}) {
    this.engines=engines;this.seed=String(seed);this.round=round;this.listeners=new Set();this.completed=new Set();
    engines.forEach(engine=>{engine.sharedBonusControl=true;engine.sharedBonusClock=realtime?'shared unpaused real time':'shared placement rounds (1 second per round)';engine.startBonusCountdown();});
    this.off=engines.map((engine,index)=>engine.on('lineClear',detail=>{
      if(detail.bonusRewardApplied){this.completed.add(index);this.publish();}
    }));
    this.sync(true);
    if(realtime)this.timer=setInterval(()=>{
      if(!engines.some(e=>e.isPaused)&&engines.some(e=>!e.isGameOver))this.advanceRound();
    },1000);
  }
  onChange(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  publish(){for(const fn of this.listeners)fn();}
  random(index) {
    let hash=2166136261;
    for(const c of this.seed+':shared-bonus:'+index)hash=Math.imul(hash^c.charCodeAt(0),16777619);
    hash^=hash<<13;hash^=hash>>>17;hash^=hash<<5;return(hash>>>0)/4294967296;
  }
  window() {
    let start=3,index=0;
    while(true){
      const duration=BONUS_TIME_OPTIONS[Math.floor(this.random(index*3+2)*BONUS_TIME_OPTIONS.length)];
      if(this.round<start)return null;
      if(this.round<start+duration){
        const depth=Math.min(...this.engines.map(e=>e.depth)),options=bonusChallengeOptions(depth);
        return {key:start+':'+depth,description:options[Math.floor(this.random(index*3)*options.length)],reward:BONUS_REWARD_OPTIONS[Math.floor(this.random(index*3+1)*BONUS_REWARD_OPTIONS.length)],duration,remaining:start+duration-this.round};
      }
      start+=duration+3;index++;
    }
  }
  sync(restore=false) {
    const next=this.window(),key=next?.key??null;
    if(restore){this.key=key;this.challenge=next;this.completed=new Set(next?this.engines.flatMap((e,i)=>!e.bonusChallengeActive?[i]:[]):[]);return;}
    if(key!==this.key){
      this.key=key;this.completed.clear();
      for(const engine of this.engines){
        engine.clearBonusChallenge();
        if(next){const {key,...challenge}=next;engine.currentBonusChallenge={...challenge};engine.bonusChallengeActive=true;engine._bonusElapsedMs=0;engine.emit('bonusChallengeStart',engine.currentBonusChallenge);}
      }
    }else if(next){
      this.engines.forEach(engine=>{if(engine.bonusChallengeActive&&engine.currentBonusChallenge){engine.currentBonusChallenge.remaining=next.remaining;engine.emit('bonusChallengeTick',next.remaining);}});
    }
    this.challenge=next;this.publish();
  }
  advanceRound(){this.round++;this.sync();}
  destroy(){clearInterval(this.timer);this.off.forEach(off=>off());this.listeners.clear();for(const engine of this.engines){engine.sharedBonusControl=false;delete engine.sharedBonusClock;}}
}

import { renderBonusChallenge,renderBonusReward } from './bonus-badge.js';
// Observes authoritative bonuses; does not advance the engine or predict rewards.
export class BonusPresentationManager {
  constructor({container,engine}) {
    this.engine=engine;this.element=document.createElement('div');this.element.className='t-competitor-bonus';this.element.setAttribute('role','status');container.append(this.element);
    this.off=['bonusChallengeStart','bonusChallengeTick','bonusChallengeEnd','stateChange'].map(name=>engine.on(name,()=>{if(name==='bonusChallengeStart'){clearTimeout(this.timer);this.rewardUntil=0;this.signature=null;}this.refresh(engine);}));
    this.off.push(engine.on('lineClear',detail=>{if(detail.bonusRewardApplied)this.earned(detail.bonusMultiplier);}));this.refresh(engine);
  }
  refresh(state=this.engine) {
    if(this.rewardUntil>Date.now())return;
    const bonus=state.bonusChallengeActive&&state.currentBonusChallenge;this.element.hidden=!bonus;if(!bonus){this.signature=null;return;}
    const signature=bonus.description+'|'+bonus.reward;
    if(signature!==this.signature){const nodes=renderBonusChallenge(this.element,bonus);this.label=nodes.reward;this.clock=nodes.clock;this.signature=signature;}
    this.clock.textContent=String(bonus.remaining);this.element.dataset.earned='false';
  }
  earned(multiplier,{effects=true}={}) {
    if(!Number.isFinite(multiplier)||multiplier<=1)return;
    clearTimeout(this.timer);this.rewardUntil=Date.now()+3500;this.signature=null;this.element.hidden=false;
    this.label=renderBonusReward(this.element,multiplier,{effects});
    this.timer=setTimeout(()=>{this.rewardUntil=0;this.refresh();},3500);
  }
  destroy(){clearTimeout(this.timer);this.off.forEach(off=>off());this.element.remove();}
}

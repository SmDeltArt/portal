import { renderBonusChallenge } from './bonus-badge.js';
// One overlay for a common challenge. Individual completion never removes the other's goal.
export class SharedBonusPresentationManager {
  constructor(container,{diagram}={}){this.diagram=diagram;this.element=document.createElement('div');this.element.className='t-competitor-bonus t-shared-bonus';this.element.setAttribute('role','status');this.element.hidden=true;container.append(this.element);}
  bind(manager){
    if(this.manager!==manager){this.off?.();this.manager=manager;this.off=manager?.onChange(()=>this.refresh());this.signature=null;}
    this.refresh();
  }
  refresh(){
    const bonus=this.manager?.challenge;this.element.hidden=!bonus;if(!bonus)return;
    const signature=bonus.key+'|'+bonus.description+'|'+bonus.reward;
    if(signature!==this.signature){
      const diagram=this.diagram?.(bonus.description,this.manager.engines[0]?.depth);
      this.clock=renderBonusChallenge(this.element,bonus,{diagram}).clock;
      this.status=document.createElement('span');this.status.className='t-shared-bonus-status';this.element.append(this.status);this.signature=signature;
    }
    this.clock.textContent=String(bonus.remaining);
    this.status.replaceChildren(...this.manager.engines.map((_,index)=>{const node=document.createElement('span');const earned=this.manager.completed.has(index);node.textContent=['A','B'][index]+(earned?' ✓':' ·');node.dataset.earned=String(earned);node.setAttribute('aria-label',['A','B'][index]+(earned?' earned bonus':' bonus available'));return node;}));
  }
  destroy(){this.off?.();this.element.remove();}
}

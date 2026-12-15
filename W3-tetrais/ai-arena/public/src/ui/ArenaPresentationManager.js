export function validateArenaPreferences(value) {
  if (!value || Object.keys(value).sort().join(',') !== 'commentary,effects' || typeof value.effects !== 'boolean' || !['off','captions','video'].includes(value.commentary)) throw Error('BAD_PAYLOAD');
  return {...value};
}

// Local presentation only. Consumes reconstructed events; never sends requests or steps an engine.
export class ArenaPresentationManager {
  constructor(boards, {reducedMotion=false}={}) {
    this.boards=boards;this.reducedMotion=reducedMotion;this.settings={effects:true,commentary:'off'};this.seen=new Set();this.animations=[];
    this.caption=document.createElement('p');this.caption.className='arena-caption';this.caption.setAttribute('role','status');this.caption.hidden=true;boards.append(this.caption);
  }
  configure(value) {
    this.settings=validateArenaPreferences(value);if(document.documentElement)document.documentElement.dataset.arenaEffects=String(value.effects);this.caption.hidden=value.commentary==='off';
    if(!value.effects){for(const animation of this.animations)animation.cancel();this.animations=[];}
  }
  cues(events,{effects=true}={}) {
    if(!effects){this.seen=new Set(events.map(event=>event.index));this.caption.textContent='';return;}
    for(const event of events) {
      if(this.seen.has(event.index))continue;this.seen.add(event.index);
      const text=event.type==='clear'?`${event.player} +${event.detail.points} · ${event.detail.totalCleared} clear units · score ${event.detail.score}`:
        event.type==='bonus'?`${event.player} earned ${event.multiplier}× bonus`:
        event.type==='lead-change'?(event.to==='draw'?'Scores tied':`${event.to} leads by ${event.margin}`):
        event.type==='finish'?`Finish · ${event.reason} · ${event.winner==='draw'?'Draw':event.winner?event.winner+' wins':'No winner'}`:'';
      if(text)this.caption.textContent=text;
      if(this.settings.effects&&!this.reducedMotion&&['clear','bonus','finish'].includes(event.type)) {
        const player=['A','B'].includes(event.player)?this.boards.querySelector('.player.'+event.player.toLowerCase()):this.boards;
        const animation=player?.animate?.([{outline:'2px solid var(--identity-primary, #66e7f5)'},{outline:'2px solid transparent'}],{duration:400});
        if(animation){this.animations=this.animations.filter(a=>a.playState!=='finished');this.animations.push(animation);}
      }
    }
  }
  destroy(){for(const animation of this.animations)animation.cancel();this.caption.remove();this.seen.clear();}
}

const PREFERENCE_KEY='tetrais:arena:presentation:v1';
export function readArenaPreferences(storage=localStorage){return validateArenaPreferences(JSON.parse(storage.getItem(PREFERENCE_KEY)));}
export function writeArenaPreferences(value,storage=localStorage){storage.setItem(PREFERENCE_KEY,JSON.stringify(validateArenaPreferences(value)));}

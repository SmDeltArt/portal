import { resolveModelIdentity,applyIdentity } from '../arena/model-identities.js';
import { readPlayerProfile,avatarSvg } from './PlayerProfileManager.js';
import { BonusPresentationManager } from './BonusPresentationManager.js';
// Presentation only: observe the existing engine, never advance its clock.
export class CompetitorHUDManager {
  constructor({container,engine,identity='Player',subtitle='',showScore=true,showNext=true,native=false,target=0}) {
    this.engine=engine;this.showNext=showNext;this.native=native;this.target=target;
    const node=(tag,className,text)=>{const element=document.createElement(tag);element.className=className;if(text!==undefined)element.textContent=text;return element;};
    this.element=node('div','t-competitor-hud'+(native?' t-native-hud':''));
    this.identity=node('strong','t-competitor-name',identity);
    this.subtitle=node('span','t-competitor-model',subtitle);
    const name=node('div','t-competitor-label');name.append(this.identity,this.subtitle);
    this.status=node('span','t-status-badge');
    this.score=showScore?node('output','t-competitor-score'):null;
    this.element.append(name,this.status);if(this.score)this.element.append(this.score);
    this.units=node('span','t-competitor-clears');this.next=node('span','t-competitor-next');
    this.progress=node('progress','t-competitor-progress');this.progress.setAttribute('aria-label','Stack counter');
    this.progressText=node('span','t-competitor-stack');
    const metrics=node('div','t-competitor-metrics');metrics.append(this.units,this.progressText);if(showNext)metrics.append(this.next);
    this.element.append(metrics,this.progress);container.prepend(this.element);
    if(native){
      this.occupancy=node('progress','t-native-occupancy');this.occupancy.max=100;this.occupancy.setAttribute('aria-label','Grid occupancy');
      this.occupancyText=node('span','t-native-occupancy-text');
      this.speed=node('progress','t-native-speed');this.speed.max=100;this.speed.setAttribute('aria-label','Speed');this.speedText=node('span','t-native-speed-text');
      this.targetProgress=node('progress','t-native-target');this.targetProgress.setAttribute('aria-label','Target progress');this.targetText=node('span','t-native-target-text');
      const bars=node('div','t-native-bars t-native-bars-left');
      for(const [bar,label]of [[this.progress,this.progressText],[this.occupancy,this.occupancyText]]){const wrap=node('div','t-native-bar');wrap.append(bar,label);bars.append(wrap);}
      const right=node('div','t-native-bars t-native-bars-right');for(const [bar,label]of [[this.speed,this.speedText],[this.targetProgress,this.targetText]]){const wrap=node('div','t-native-bar');wrap.append(bar,label);right.append(wrap);}this.element.append(bars,right);this.providerLogo=node('img','t-provider-logo');name.prepend(this.providerLogo);this.runtimeBadge=node('small','t-runtime-badge');name.append(this.runtimeBadge);this.setBrand('local-practice',subtitle);this.nextPreview=node('div','t-native-next');this.nextPreview.setAttribute('aria-label','Next piece preview');this.element.append(this.nextPreview);
    }
    this.unsubscribers=['pieceSpawn','pieceLock','lineClear','score','pause','resume','gameOver','stateChange'].map(event=>engine.on(event,()=>this.refresh()));
    if(!native&&typeof localStorage!=='undefined'){const mark=node('span','t-human-avatar',({pilot:'◈',star:'★',moon:'☾',tetrais:'Δ'})[localStorage.getItem('tetrais_player_avatar')||'tetrais']);mark.setAttribute('aria-hidden','true');this.identity.prepend(mark);}
    if(native)this.bonus=new BonusPresentationManager({container,engine});
    if(!native&&typeof localStorage!=='undefined'){const update=event=>{const p=event?.detail||readPlayerProfile();this.identity.style?.setProperty('color',p.color);applyIdentity(document.querySelector?.('.game-column'),{primary:p.color,secondary:p.color});const mark=this.identity.querySelector?.('.t-human-avatar');if(mark){const img=document.createElement('img');img.src=p.image||avatarSvg(p);img.alt='';mark.replaceChildren(img);}};document.addEventListener?.('tetrais-player-profile',update);this.unsubscribers.push(()=>document.removeEventListener?.('tetrais-player-profile',update));update();}
    this.refresh();
  }
  setBrand(provider,model='',avatar='tetrais',profile) {
    if(!this.native)return;
    this.providerLogo.hidden=false;if(this.avatar)this.avatar.textContent='';
    this.element.dataset.provider=provider;
    const identity=resolveModelIdentity({provider,model,execution:provider==='ollama'?'local':undefined});
    this.providerLogo.src=identity.logo;this.providerLogo.alt=identity.family;this.providerLogo.title=identity.badge+' / '+model;
    this.subtitle.textContent=provider==='local-practice'?(model.includes('stack-safe')?'Stack-safe':model.includes('heuristic')?'Mirror':model.includes('Pilot')?'Local Pilot':'Balanced'):model;
    this.runtimeBadge.textContent=identity.badge;this.runtimeBadge.hidden=provider==='human';
    this.subtitle.title=identity.badge+' / '+model;this.subtitle.hidden=provider==='human';
    applyIdentity(this.element,identity);applyIdentity(this.element.parentElement,identity);this.identity.style?.setProperty('color',identity.primary);
    if(provider==='human'){this.providerLogo.hidden=avatar&&avatar!=='tetrais';if(!this.avatar){this.avatar=document.createElement('span');this.avatar.className='t-human-avatar';this.identity.parentElement?.prepend(this.avatar);}if(this.avatar)this.avatar.textContent=({pilot:'◈',star:'★',moon:'☾'})[avatar]||'';}
    if(provider==='human'&&profile){this.providerLogo.hidden=false;this.providerLogo.src=profile.image||avatarSvg(profile);if(this.avatar)this.avatar.textContent='';applyIdentity(this.element,{primary:profile.color,secondary:profile.color});applyIdentity(this.element.parentElement,{primary:profile.color,secondary:profile.color});this.identity.style?.setProperty('color',profile.color);}
  }
  refresh() {this.update(this.engine);}
  update(state) {
    this.bonus?.refresh(state);
    const number=value=>Number.isFinite(value)?Math.max(0,value):0;
    if(this.score){this.score.textContent=String(number(state.score));this.score.dataset.digits=String(this.score.textContent.length);this.score.style?.setProperty('--score-size',Math.max(12,26-this.score.textContent.length*1.5)+'px');}
    const units=number(state.linesCleared),count=number(state.fixPieceCount),cap=number(state.fixPieceMax)||25;
    // Engine linesCleared includes scoring clear units, including perpendicular
    // bonus units. Calling this physical "lines" would be inaccurate.
    this.units.textContent=units+' clear units';
    this.progress.max=cap;this.progress.value=Math.min(cap,count);this.progressText.textContent=(this.native?'Pieces: ':'Stack ')+count+'/'+cap;
    this.status.textContent=state.isGameOver?'Finished':state.isPaused?'Paused':state.currentPiece?'Playing':'Ready';
    this.status.dataset.state=state.isGameOver?'finished':state.isPaused?'paused':'ready';
    if(this.showNext)this.next.textContent='Next '+(state.nextPieceShape?.name||state.nextPiece?.name||'—');
    if(this.native){
      const occupied=Object.keys(state.grid||{}).length,total=(state.width||10)*(state.height||22)*(state.depth||this.engine.depth||1),percent=Math.min(100,occupied/total*100);
      this.occupancy.value=percent;this.occupancyText.textContent=Math.round(percent)+'% grid';
      const speed=Number.isFinite(state.gameSpeed)?state.gameSpeed:null;this.speed.value=speed===null?0:Math.max(0,Math.min(100,(600-speed)/5));this.speedText.textContent=speed===null?'Speed: —':'Speed: '+Math.round(speed);
      this.targetProgress.max=this.target||1;this.targetProgress.value=Math.min(this.target||0,number(state.score));this.targetText.textContent=this.target?number(state.score)+' / '+this.target:units+' clear units';
      const shape=state.nextPieceShape||state.nextPiece,signature=JSON.stringify(shape||null);
      if(signature!==this.previewSignature){this.previewSignature=signature;this.nextPreview.replaceChildren();
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','-5 -5 10 10');svg.setAttribute('role','img');svg.setAttribute('aria-label','Next '+(shape?.name||'unknown'));
        for(const block of shape?.blocks||[]){const square=document.createElementNS('http://www.w3.org/2000/svg','rect');square.setAttribute('x',String(block.x+(block.z||0)*.35-.4));square.setAttribute('y',String(-block.y-(block.z||0)*.35-.4));square.setAttribute('width','.8');square.setAttribute('height','.8');square.setAttribute('rx','.12');square.setAttribute('fill','#'+(shape.color??0x64dce8).toString(16).padStart(6,'0'));svg.append(square);}this.nextPreview.append(svg);
      }
    }
  }
  destroy() {this.unsubscribers.forEach(unsubscribe=>unsubscribe());this.unsubscribers=[];this.bonus?.destroy();this.element.remove();}
}

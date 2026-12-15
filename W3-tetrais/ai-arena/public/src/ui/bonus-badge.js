// Compact, read-only bonus presentation shared by solo, AI and Arena replay.
const NS='http://www.w3.org/2000/svg';
export function bonusObjective(description='') {
  return {count:Number(description.match(/Clear (\d+)/)?.[1])||1,direction:/perpendicular/.test(description)?'perpendicular':/parallel/.test(description)?'parallel':/vertical/.test(description)?'vertical':'horizontal'};
}
export function bonusLineDiagram(description='',earned=false) {
  const {count,direction}=bonusObjective(description),svg=document.createElementNS(NS,'svg');
  svg.setAttribute('viewBox','0 0 64 42');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','t-bonus-diagram');svg.setAttribute('data-direction',direction);
  const point=(x,z)=>[32+(x-z)*7,5+(x+z)*3.5];
  for(let z=0;z<4;z++)for(let x=0;x<4;x++) {
    const lit=!earned&&(direction==='perpendicular'?(x===1||z===1):direction==='vertical'?x>=1&&x<1+count:z>=1&&z<1+count);
    const corners=[point(x,z),point(x+1,z),point(x+1,z+1),point(x,z+1)];
    const face=document.createElementNS(NS,'polygon');face.setAttribute('points',corners.map(p=>p.join(',')).join(' '));face.setAttribute('fill','currentColor');face.setAttribute('fill-opacity',lit?'.78':'.07');face.setAttribute('stroke','currentColor');face.setAttribute('stroke-opacity',lit?'.9':'.2');face.setAttribute('stroke-width','.65');svg.append(face);
    if(lit){const [a,b,c]=[corners[1],corners[2],corners[3]],side=document.createElementNS(NS,'path');side.setAttribute('d','M'+a.join(' ')+'v4L'+(b[0])+' '+(b[1]+4)+' '+c[0]+' '+(c[1]+4)+'v-4L'+b.join(' ')+'Z');side.setAttribute('fill','currentColor');side.setAttribute('opacity','.3');svg.append(side);}
  }
  if(earned){const check=document.createElementNS(NS,'path');check.setAttribute('d','M20 20l8 8L46 10');check.setAttribute('fill','none');check.setAttribute('stroke','currentColor');check.setAttribute('stroke-width','4');check.setAttribute('stroke-linecap','round');check.setAttribute('stroke-linejoin','round');svg.append(check);}
  return svg;
}
const number=(className,text)=>{const node=document.createElement('strong');node.className='bonus-highlight '+className;node.textContent=text;return node;};
export function renderBonusChallenge(element,challenge,{countdownId,diagram}={}) {
  element.dataset.earned='false';element.setAttribute('title',challenge.description+' · ×'+challenge.reward);element.setAttribute('aria-label',challenge.description+'. Score multiplier '+challenge.reward+'.');
  const {count}=bonusObjective(challenge.description),countLabel=number('t-bonus-count',String(count)),reward=number('t-bonus-multiplier','×'+challenge.reward),clock=number('t-bonus-clock',String(challenge.remaining??challenge.duration));
  countLabel.setAttribute('aria-label',count+' lines to clear');
  if(countdownId)clock.id=countdownId;clock.setAttribute('aria-label','Seconds remaining');
  element.replaceChildren(diagram??bonusLineDiagram(challenge.description),countLabel,reward,clock);return {reward,clock};
}
export function renderBonusReward(element,multiplier,{effects=true}={}) {
  element.dataset.earned=String(effects);element.setAttribute('title','Bonus achieved · ×'+multiplier);element.setAttribute('aria-label','Bonus achieved. Score multiplied by '+multiplier+'.');
  const reward=number('t-bonus-multiplier','×'+multiplier);element.replaceChildren(bonusLineDiagram('',true),reward);return reward;
}

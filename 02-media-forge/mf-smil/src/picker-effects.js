// Shared color-effects UI. Preview uses the exact SVG paint/effect renderer used by exports.
const effectPreviewEngine = Promise.all([import('./svg-paint.js'), import('./paint-effects.js')]);
let effectPreviewTicket = 0;
try { CSS.registerProperty({name:'--scp-effect-angle',syntax:'<angle>',inherits:false,initialValue:'90deg'}); } catch {}
window.createSmartPaintEffects=function({getPaint,setPaint,onChange}) {
  let state={type:'none',duration:1,repeat:'indefinite',angle:90,amount:50,color:'#ffffff',alpha:1};
  let editing=false,base=null;
  const toggle=document.createElement('button');toggle.type='button';toggle.className='scp-grad-toggle';toggle.textContent='✧ Effect';toggle.setAttribute('aria-expanded','false');
  document.querySelector('.scp-grad-header').append(toggle);
  const panel=document.createElement('div');panel.className='scp-effects-panel';panel.hidden=true;
  panel.innerHTML='<div class="scp-effect-preview"></div><div class="scp-effect-row"><select aria-label="Color effect"></select><smart-angle-dial value="90" size="30" snap="6" title="Effect direction"></smart-angle-dial><output class="effect-angle">90°</output><button type="button" class="effect-color" title="Edit effect color on the wheel" aria-label="Edit effect color"></button></div><div class="scp-effect-row"><label>Duration <input class="effect-duration" type="range" min="0.1" max="10" step="0.1" aria-label="Color effect duration"></label><output class="effect-time"></output><select class="effect-repeat" aria-label="Color effect repeat"><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option><option value="indefinite">Loop</option><option value="custom">Count…</option></select><input class="effect-repeat-count" type="number" min="0.01" step="1" aria-label="Custom effect repeat count" hidden></div><div class="scp-effect-row effect-amount-row"><label>Travel <input class="effect-amount" type="range" min="0" max="100" step="1" aria-label="Gradient travel"></label></div><div class="effect-color-note" hidden>Wheel → effect color <button type="button">Back to paint</button></div>';
  document.getElementById('gradBody').after(panel);
  const q=s=>panel.querySelector(s),type=q('select'),duration=q('.effect-duration'),repeat=q('.effect-repeat'),dial=q('smart-angle-dial'),color=q('.effect-color'),amount=q('.effect-amount');
  const repeatCount=q('.effect-repeat-count');
  let gradient=false,lastOptions='',animation;
  function render(payload) {
    gradient=!!payload.gradientActive;
    const motions=payload.gradientData?.type==='radial'?[['drift','Move gradient'],['rotate','Rotate gradient']]:[['rotate','Rotate gradient'],['drift','Move gradient']];
    const options=gradient?[...motions,['none','None'],['existing','Existing SVG']]:[['none','None'],['swap','Swap colors'],['flash','Flash color'],['existing','Existing SVG']];
    const key=JSON.stringify(options);if(key!==lastOptions){type.replaceChildren(...options.map(([v,t])=>new Option(t,v)));lastOptions=key;}
    if(!options.some(([v])=>v===state.type))state.type='none';
    type.value=state.type;duration.value=state.duration;repeat.value=['1','2','3','indefinite'].includes(String(state.repeat))?String(state.repeat):'custom';repeatCount.hidden=repeat.value!=='custom';repeatCount.value=state.repeat==='indefinite'?1:state.repeat;amount.value=state.amount;
    duration.disabled=repeat.disabled=amount.disabled=state.type==='existing';
    if(state.type==='existing')dial.setAttribute('disabled','');else dial.removeAttribute('disabled');
    dial.hidden=!gradient;dial.setAttribute('value',String(state.angle));q('.effect-angle').hidden=!gradient;q('.effect-angle').textContent=state.angle+'°';
    color.hidden=gradient;color.style.background=state.color;color.style.opacity=state.alpha??1;color.classList.toggle('active',editing);
    q('.effect-time').textContent=Number(state.duration).toFixed(1)+'s';q('.effect-amount-row').hidden=state.type!=='drift';
    q('.effect-color-note').hidden=!editing;
    toggle.classList.toggle('open',state.type!=='none');
    const preview=q('.scp-effect-preview');
    const ticket=++effectPreviewTicket, snapshot=JSON.parse(JSON.stringify(payload)), effect={...state};
    animation?.cancel();preview.style.background='transparent';preview.style.backgroundSize='';
    effectPreviewEngine.then(([{applyPaint},{applyPaintEffect}])=>{
      if(ticket!==effectPreviewTicket)return;
      const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),rect=document.createElementNS(NS,'rect');
      svg.setAttribute('viewBox','0 0 100 40');svg.setAttribute('preserveAspectRatio','none');svg.style.cssText='width:100%;height:100%;display:block';
      Object.entries({x:0,y:0,width:100,height:40}).forEach(([k,v])=>rect.setAttribute(k,v));svg.append(rect);preview.replaceChildren(svg);
      const grad=snapshot.gradientActive?snapshot.gradientData:null;
      const paint={fill:snapshot.hex,fillOpacity:grad?Number(snapshot.paintOpacity??1):Number(snapshot.rgba?.a??snapshot.alpha??1),gradient:grad?{...grad,stops:grad.stops.map(s=>({...s,pos:Number(s.pos)/100}))}:null};
      applyPaint(svg,{id:'picker-preview',paintSettings:paint},[rect]);
      applyPaintEffect(svg,rect,'fill',panel.hidden?{type:'none'}:{...effect,duration:effect.duration/(snapshot.playbackSpeed||1)},{startTime:0},{persist:false,namespace:'picker-preview'});
      svg.setCurrentTime(0);if(panel.hidden)svg.pauseAnimations();else svg.unpauseAnimations();
    }).catch(error=>{preview.textContent='Effect preview unavailable';console.warn('Paint preview:',error);});

  }
  function update(patch){Object.assign(state,patch);onChange({effectOnly:true});}
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));render(editing?base:getPaint());window.dispatchEvent(new Event('resize'));};
  type.onchange=()=>update({type:type.value});duration.oninput=()=>update({duration:Number(duration.value)});repeat.onchange=()=>update({repeat:repeat.value==='custom'?String(Math.max(4,Number(state.repeat)||4)):repeat.value});repeatCount.onchange=()=>{if(Number.isFinite(repeatCount.valueAsNumber)&&repeatCount.valueAsNumber>0)update({repeat:repeatCount.value});};amount.oninput=()=>update({amount:Number(amount.value)});
  dial.addEventListener('change',e=>update({angle:Number(e.detail?.value??dial.value)||0}));
  function finishColor(){if(!editing)return;editing=false;const paint=base;base=null;setPaint({...paint,effect:state});onChange({effectOnly:true});}
  color.onclick=()=>{if(editing){finishColor();return;}base=getPaint();editing=true;setPaint({...base,hex:state.color,alpha:state.alpha??1,gradientActive:false,effect:state});render(base);};
  q('.effect-color-note button').onclick=finishColor;
  return {
    set(effect,payload){
      state={type:'none',duration:1,repeat:'indefinite',angle:90,amount:50,color:'#ffffff',alpha:1,...effect};
      state.duration=Math.max(.1,Number(state.duration)||1);duration.max=Math.max(10,state.duration);
      state.angle=(Number(state.angle)||0)%360;state.amount=Math.max(0,Math.min(100,Number(state.amount)||0));state.alpha=Math.max(0,Math.min(1,Number(state.alpha??1)));
      if(!/^#[0-9a-f]{6}$/i.test(state.color))state.color='#ffffff';
      if(state.repeat!=='indefinite'&&!(Number.isFinite(Number(state.repeat))&&Number(state.repeat)>0))state.repeat='1';
      render(editing?base:payload);
    },
    decorate(payload){if(editing){state.color=payload.hex;state.alpha=payload.rgba.a;payload={...base,effectOnly:true};}const result={...payload,effect:{...state}};render(result);result.effect={...state};return result;}
  };
};

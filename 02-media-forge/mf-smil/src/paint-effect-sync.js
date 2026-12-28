import {layerSpeedRatio,sourceTimeFor} from './animation-speed.js';
import {paintableNodes,effectOwner} from './paint-scopes.js';
import {applyPaintEffect} from './paint-effects.js';
export function syncLayerPaintEffects(svg,layer,textRanges=[]) {
  const base=layer.timing||{startTime:0,endTime:8};
  // Migrate shared generated gradient animations from older project packages.
  svg.querySelectorAll('defs [data-mf-paint-effect]').forEach(animation=>{if(!animation.parentElement?.hasAttribute('data-mf-effect-owner'))animation.remove();});
  for(const target of paintableNodes(layer.el)) {
    const text=target.closest('text');
    const ownRange=textRanges.find(item=>item.element===target||item.element===text)?.range||base;
    for(const attr of ['fill','stroke']) {
      const owner=effectOwner(target,attr,layer.el);
      if(owner){
        let effect;try{effect=JSON.parse(owner.getAttribute('data-mf-'+attr+'-effect'));}catch{}
        const local=!!target.closest('svg[data-mf-source-clock]');
        const range=local?{startTime:sourceTimeFor(base,ownRange.startTime),endTime:sourceTimeFor(base,ownRange.endTime)}:ownRange;
        if(effect)applyPaintEffect(svg,target,attr,{...effect,duration:(Number(effect.duration)||1)/(local?1:layerSpeedRatio(layer))},range,{persist:false,namespace:layer.id});
      }else if(target.querySelector('['+'data-mf-paint-effect="'+attr+'"]'))applyPaintEffect(svg,target,attr,{type:'none'},ownRange,{persist:false,namespace:layer.id});
    }
  }
}

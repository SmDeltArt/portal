import {bonusObjective} from './bonus-badge.js';

const NS='http://www.w3.org/2000/svg';
const colors={X:'#76ecfb',Y:'#c2ffa2',Z:'#deaafa'};
const poses=[0,.24,0,-.24,0];

function node(tag,attributes){
  const element=document.createElementNS(NS,tag);
  for(const [name,value] of Object.entries(attributes))element.setAttribute(name,String(value));
  return element;
}

function drawModel(svg,{axis,count,depth,center=32,scale=1,rotate}){
  const scene=node('g',{'data-axis':axis});
  svg.append(scene);
  const modelDepth=depth===1?.7:2;
  // Orthographic camera with the board model turning about its own Z axis.
  const project=(vertices,angle)=>vertices.map(([x,y,z])=>{
    const worldX=x*Math.cos(angle)-y*Math.sin(angle);
    const worldY=x*Math.sin(angle)+y*Math.cos(angle);
    return [(center+(worldX-z)*5.15*scale).toFixed(2),(24+((worldX+z)*2.65-worldY*5.7)*scale).toFixed(2)].join(',');
  }).join(' ');
  const shape=(tag,vertices,attr)=>{
    const face=node(tag,{...attr,points:project(vertices,0)});
    if(rotate)face.append(node('animate',{attributeName:'points',values:poses.map(angle=>project(vertices,angle)).join(';'),dur:'5s',repeatCount:'indefinite',calcMode:'spline',keySplines:poses.slice(1).map(()=>'.4 0 .6 1').join(';')}));
    scene.append(face);
  };
  const box=({x0,x1,y0,y1,z0,z1,tint,base=false})=>{
    const a=[x0,y1,z0],b=[x1,y1,z0],c=[x1,y1,z1],d=[x0,y1,z1];
    const side={fill:tint,stroke:tint,'stroke-width':.45,'stroke-opacity':base?.28:.8};
    shape('polygon',[b,c,[x1,y0,z1],[x1,y0,z0]],{...side,'fill-opacity':base?.10:.52});
    shape('polygon',[c,d,[x0,y0,z1],[x1,y0,z1]],{...side,'fill-opacity':base?.08:.36});
    shape('polygon',[a,b,c,d],{...side,'fill-opacity':base?.12:.87});
  };
  box({x0:-2.1,x1:2.1,y0:-.34,y1:0,z0:-modelDepth-.1,z1:modelDepth+.1,tint:'currentColor',base:true});
  const grid={fill:'none',stroke:'currentColor','stroke-width':.45,'stroke-opacity':.3};
  for(let x=-1;x<=1;x++)shape('polyline',[[x,0,-modelDepth],[x,0,modelDepth]],grid);
  if(depth!==1)for(let z=-1;z<=1;z++)shape('polyline',[[-2,0,z],[2,0,z]],grid);
  for(let i=0;i<count;i++){
    const offset=i-(count-1)/2;
    if(axis==='Y'){
      const height=.18+i*.9;
      box({x0:-2,x1:2,y0:height,y1:height+.29,z0:-modelDepth,z1:modelDepth,tint:colors.Y});
    }else if(axis==='X'||axis==='X+Z'&&i===0){
      const z=axis==='X+Z'?-.5:offset;
      box({x0:-2,x1:2,y0:.05,y1:.43,z0:z-.36,z1:z+.36,tint:colors.X});
    }else{
      const x=axis==='X+Z'?-.5:offset;
      box({x0:x-.36,x1:x+.36,y0:.05,y1:.43,z0:-modelDepth,z1:modelDepth,tint:colors.Z});
    }
  }
}

function caption(svg,value,x){
  const label=node('text',{x,y:39,fill:'currentColor','text-anchor':'middle','font-size':5.5,'font-family':'system-ui,sans-serif','font-weight':700});
  label.textContent=value;svg.append(label);
}

export function arenaBonusDiagram(description,depth){
  const {count,direction}=bonusObjective(description);
  const svg=node('svg',{viewBox:'0 0 64 42','aria-hidden':'true',class:'t-bonus-diagram','data-direction':direction});
  const rotate=typeof matchMedia==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(direction==='parallel'){
    drawModel(svg,{axis:'X',count,depth,center:15,scale:.62,rotate});
    drawModel(svg,{axis:'Z',count,depth,center:49,scale:.62,rotate});
    caption(svg,'X',15);caption(svg,'OR',32);caption(svg,'Z',49);
  }else{
    const axis=direction==='perpendicular'?'X+Z':direction==='vertical'?'Z':depth===1?'Y':'X';
    drawModel(svg,{axis,count:axis==='X+Z'?2:Math.min(count,4),depth,rotate});
    caption(svg,axis,32);
  }
  return svg;
}

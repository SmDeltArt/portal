export const TETROMINO_AVATARS = Object.freeze({
  I:{color:'#36ddec',cells:[[0,0],[1,0],[2,0],[3,0]]},
  O:{color:'#ffe357',cells:[[0,0],[1,0],[0,1],[1,1]]},
  T:{color:'#ca78ff',cells:[[1,0],[0,1],[1,1],[2,1]]},
  S:{color:'#9bea54',cells:[[1,0],[2,0],[0,1],[1,1]]},
  Z:{color:'#ff708d',cells:[[0,0],[1,0],[1,1],[2,1]]},
  J:{color:'#79a6ff',cells:[[0,0],[0,1],[1,1],[2,1]]},
  L:{color:'#ffb65c',cells:[[2,0],[0,1],[1,1],[2,1]]}
});
const isColor = value => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value);
export function validatePlayerProfile(value) {
  if(!value || Object.keys(value).some(k=>!['shape','color','image','blocks'].includes(k)) ||
      !TETROMINO_AVATARS[value.shape] || !isColor(value.color) ||
      value.image!==undefined && (typeof value.image!=='string' || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value.image) || value.image.length>48000) ||
      value.blocks!==undefined && (!Array.isArray(value.blocks) || value.blocks.length!==16 || !value.blocks.some(Boolean) || value.blocks.some(color=>color!==null&&!isColor(color)))) throw Error('Invalid player profile');
  return {shape:value.shape,color:value.color,...(value.image?{image:value.image}:{}),...(value.blocks?{blocks:[...value.blocks]}:{})};
}
export function readPlayerProfile() {
  try{return validatePlayerProfile(JSON.parse(localStorage.getItem('tetrais_player_profile:v1')));}
  catch{return {shape:'T',color:TETROMINO_AVATARS.T.color};}
}
export function avatarBlocks(profile) {
  const p=validatePlayerProfile(profile);
  if(p.blocks)return [...p.blocks];
  const cells=TETROMINO_AVATARS[p.shape].cells,blocks=Array(16).fill(null);
  const xOffset=Math.floor((4-Math.max(...cells.map(([x])=>x))-1)/2);
  const yOffset=Math.floor((4-Math.max(...cells.map(([,y])=>y))-1)/2);
  for(const [x,y] of cells)blocks[(y+yOffset)*4+x+xOffset]=p.color;
  return blocks;
}
export function toggleAvatarBlock(blocks,index,color) {
  if(!Array.isArray(blocks)||blocks.length!==16||!Number.isInteger(index)||index<0||index>15||!isColor(color))throw Error('Invalid avatar cell');
  return blocks.map((value,i)=>i===index?(value?null:color):value);
}
export function avatarSvg(profile) {
  const p=validatePlayerProfile(profile);
  const cells=p.blocks?p.blocks.flatMap((color,i)=>color?[[i%4,Math.floor(i/4),color]]:[]):TETROMINO_AVATARS[p.shape].cells.map(([x,y])=>[x,y,p.color]);
  const shapes=cells.map(([x,y,color])=>{
    const left=x*9+2,top=y*9+2;
    return '<rect x="'+left+'" y="'+top+'" width="8" height="8" rx=".7" fill="'+color+'"/><path d="M'+left+' '+(top+8)+'v-8h8l-1.4 1.4h-5.2v5.2z" fill="white" opacity=".25"/>';
  }).join('');
  return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 '+(p.blocks?'40':'24')+'">'+shapes+'</svg>');
}
export function initializePlayerProfile() {
  const select=document.getElementById('playerAvatarChoice');if(!select)return;
  select.hidden=true;
  const panel=document.createElement('div');panel.className='t-avatar-picker';panel.setAttribute('aria-label','Tetromino avatar');select.parentElement.after(panel);
  const palette=document.createElement('div');palette.className='t-avatar-palette';panel.append(palette);
  const render=profile=>{
    for(const button of palette.children)button.setAttribute('aria-pressed',String(button.dataset.shape===profile.shape&&!profile.image&&!profile.blocks));
    const stage=document.querySelector('.game-column');stage?.style.setProperty('--identity-primary',profile.color);stage?.style.setProperty('--identity-secondary',profile.color);stage?.classList.add('t-identity-lit');
    document.dispatchEvent(new CustomEvent('tetrais-player-profile',{detail:profile}));
  };
  const save=profile=>{const valid=validatePlayerProfile(profile);localStorage.setItem('tetrais_player_profile:v1',JSON.stringify(valid));render(valid);};
  for(const [shape,value] of Object.entries(TETROMINO_AVATARS)) {
    const button=document.createElement('button');button.type='button';button.dataset.shape=shape;button.setAttribute('aria-label',shape+' tetromino');
    const img=document.createElement('img');img.src=avatarSvg({shape,color:value.color});img.alt='';button.append(img);button.addEventListener('click',()=>save({shape,color:value.color}));palette.append(button);
  }
  const plus=document.createElement('button');plus.type='button';plus.className='t-avatar-upload';plus.textContent='＋';plus.setAttribute('aria-label','Build block avatar');panel.append(plus);
  const dialog=document.createElement('dialog');dialog.className='t-avatar-dialog t-block-maker';dialog.setAttribute('aria-label','Build your block avatar');
  dialog.innerHTML='<button type="button" class="t-maker-close" aria-label="Close avatar maker">×</button><div class="t-maker-grid" role="group" aria-label="4 by 4 avatar grid, thick guide marks 3 by 3"></div><div class="t-maker-colors" role="group" aria-label="Block colours"></div><button type="button" class="t-maker-apply">APPLY</button>';
  document.body.append(dialog);
  const grid=dialog.querySelector('.t-maker-grid'),colors=dialog.querySelector('.t-maker-colors'),apply=dialog.querySelector('.t-maker-apply');
  let blocks=[],color=readPlayerProfile().color,shape='T';
  const draw=()=>{
    [...grid.children].forEach((cell,index)=>{cell.style.setProperty('--block-color',blocks[index]||'transparent');cell.dataset.filled=String(!!blocks[index]);cell.setAttribute('aria-pressed',String(!!blocks[index]));});
    for(const swatch of colors.querySelectorAll('button'))swatch.setAttribute('aria-pressed',String(swatch.dataset.color===color));
    apply.disabled=!blocks.some(Boolean);dialog.style.setProperty('--maker-color',color);
  };
  const preview=()=>{
    // Empty drafts can still preview a lighting colour without becoming invalid saved avatars.
    render({shape,color,...(blocks.some(Boolean)?{blocks:[...blocks]}:{})});draw();
  };
  for(let index=0;index<16;index++) {
    const cell=document.createElement('button');cell.type='button';cell.setAttribute('aria-label','Row '+(Math.floor(index/4)+1)+', column '+(index%4+1));
    cell.addEventListener('click',()=>{blocks=toggleAvatarBlock(blocks,index,color);preview();});grid.append(cell);
  }
  for(const [name,value] of Object.entries(TETROMINO_AVATARS)) {
    const swatch=document.createElement('button');swatch.type='button';swatch.dataset.color=value.color;swatch.style.setProperty('--block-color',value.color);swatch.setAttribute('aria-label',name+' block colour');swatch.title=name;
    swatch.addEventListener('click',()=>{color=value.color;preview();});colors.append(swatch);
  }
  const custom=document.createElement('input');custom.type='color';custom.className='t-maker-custom';custom.setAttribute('aria-label','Custom block and player lighting colour');custom.title='Custom colour';
  custom.addEventListener('input',()=>{color=custom.value;preview();});colors.append(custom);
  plus.addEventListener('click',()=>{const profile=readPlayerProfile();shape=profile.shape;color=profile.color;blocks=avatarBlocks(profile);custom.value=color;draw();dialog.showModal();});
  dialog.querySelector('.t-maker-close').addEventListener('click',()=>dialog.close());
  apply.addEventListener('click',()=>{save({shape,color,blocks});dialog.close();});
  dialog.addEventListener('close',()=>render(readPlayerProfile()));
  for(const type of ['keydown','keyup'])dialog.addEventListener(type,event=>event.stopPropagation());
  render(readPlayerProfile());
}

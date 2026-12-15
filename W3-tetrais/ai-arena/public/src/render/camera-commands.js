export const CAMERA_ACTIONS=Object.freeze(['left','right','up','down','zoom-in','zoom-out','focus-up','focus-down','stack','balanced','reset']);
const heldActions=['left','right','zoom-in','zoom-out'];
const exact=(value,keys)=>value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).sort().join(',')===keys.split(',').sort().join(',');
export function validateCameraCommand(command) {
  const fail=()=>{throw Error('BAD_PAYLOAD');};
  if(command?.op==='action') {
    if(!exact(command,'op,action,side') || !CAMERA_ACTIONS.includes(command.action)||![0,1].includes(command.side))fail();
  } else if(command?.op==='hold') {
    if(!exact(command,'op,action,side')||![0,1].includes(command.side)||(command.action!==null&&!heldActions.includes(command.action)))fail();
  } else if(command?.op==='select') {
    if(!exact(command,'op,side')||![0,1].includes(command.side))fail();
  } else if(command?.op==='options') {
    if(!exact(command,'op,settings')||!command.settings||Array.isArray(command.settings)||!Object.keys(command.settings).length)fail();
    for(const [key,value]of Object.entries(command.settings)) {
      if(key==='profile'){if(!['play','arena'].includes(value))fail();}
      else if(!['sync','autoZoom','autoRotate','eventFocus'].includes(key)||typeof value!=='boolean')fail();
    }
  } else fail();
  return structuredClone(command);
}

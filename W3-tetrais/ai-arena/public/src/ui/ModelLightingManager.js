const KEY='tetrais:model-lighting:v1';
export function initializeModelLighting(input) {
 const apply=()=>{const enabled=localStorage.getItem(KEY)!=='off';document.documentElement.dataset.modelLighting=String(enabled);if(input)input.checked=enabled;};
 input?.addEventListener('change',()=>{localStorage.setItem(KEY,input.checked?'on':'off');apply();document.dispatchEvent(new Event('tetrais-model-lighting'));});
 window.addEventListener('storage',event=>{if(event.key===KEY)apply();});document.addEventListener('tetrais-model-lighting',apply);apply();
}

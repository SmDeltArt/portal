// Visual identity never changes the exact request model or enables an adapter.
const specs = {
 openai:['GPT','openai','#8bdbc3','#89aaff',/gpt|o[134](?:-|:|$)/i],
 anthropic:['Claude','claude','#edab8f','#f2d5ac',/claude/i],
 google:['Gemini','gemini-color','#75aaff','#c59bff',/gemini|gemma/i],
 xai:['Grok','grok','#c4d5e8','#8194b0',/grok/i],
 meta:['Llama','meta-color','#78adff','#88d9ff',/llama/i],
 microsoft:['Phi','microsoft-color','#73c9fa','#b5db55',/phi(?:[0-9.:-]|$)/i],
 moonshot:['Kimi','kimi-color','#9baaff','#bdd9ff',/kimi|moonshot/i],
 deepseek:['DeepSeek','deepseek-color','#819fff','#93d5ff',/deepseek/i],
 qwen:['Qwen','qwen-color','#ba9bff','#8fbaff',/qwen|qwq/i],
 zai:['GLM','chatglm-color','#8db2ff','#d5a7ff',/glm|zhipu/i],
 minimax:['MiniMax','minimax-color','#ff9ab6','#f7c7df',/minimax/i],
 mistral:['Mistral','mistral-color','#ffc478','#ff977e',/mistral|mixtral|devstral|ministral/i],
 ollama:['Ollama','ollama','#e0e8ef','#9eb5cd',/ollama/i],
 human:['Player','human','#65deeb','#b7ee77',/^human-controls$/],
 local:['Local model','local','#74d6e6','#af99fa',/local-/i]
};
export const MODEL_IDENTITIES=Object.freeze(Object.fromEntries(Object.entries(specs).map(([family,[displayName,file,primary,secondary]])=>[family,Object.freeze({family,displayName,logo:new URL('../../assets/branding/providers/'+file+'.svg',import.meta.url).href,primary,secondary})])));
export function resolveModelIdentity({provider='',model='',execution}={}) {
 const matched=Object.entries(specs).find(([,s])=>s[4].test(model));
 const family=provider==='human'?'human':matched?.[0]||(provider==='ollama-cloud'?'ollama':specs[provider]&&provider!=='ollama'?provider:'local');
 const local=provider==='human'||provider==='local-practice'||(provider==='ollama'&&execution==='local');
 return {...MODEL_IDENTITIES[family],...(provider==='local-practice'?{logo:new URL('../../assets/favicon/favicon.svg',import.meta.url).href}:{}),provider,model,displayName:model||MODEL_IDENTITIES[family].displayName,execution:local?'local':provider==='ollama'?(execution||'unknown'):'cloud',badge:provider==='human'?'PLAYER':provider==='local-practice'?'LOCAL':provider==='ollama-cloud'?'OLLAMA · CLOUD':provider==='ollama'?(local?'OLLAMA · LOCAL':execution==='cloud'?'OLLAMA · CLOUD':'OLLAMA · DETECTED'):provider.toUpperCase()};
}
export function applyIdentity(element,identity) {
 element?.style?.setProperty('--identity-primary',identity.primary);
 element?.style?.setProperty('--identity-secondary',identity.secondary);
 element?.classList?.add('t-identity-lit');
}

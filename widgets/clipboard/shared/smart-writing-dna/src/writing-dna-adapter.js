import {BENDES_IDENTITY, normalizeDNA, dnaInstructions, resolveWritingIdentity, suggestedDNA} from './writing-dna-core.js';

// Pure integration helpers. Keep keys, document text and private context outside exported metadata.
export function resolveConsumerDNA({selectionOverride=null,sectionMode=null,documentMode=null,appMode=null,purpose=null,preset=null,style=null}={}) {
  const project={projectWritingIdentity:normalizeDNA(appMode)};
  const page={metadata:{writingIdentity:normalizeDNA(documentMode),writingIdentityOverrides:sectionMode?{active:normalizeDNA(sectionMode)}:{}}};
  return resolveWritingIdentity(project,page,{sectionId:sectionMode?'active':null,selectionOverride,purpose,preset,style});
}

export function composeWritingInstructions({resolution,task,sourceLanguage='auto',targetLanguage='en',editorialContext=''}={}) {
  if(!resolution?.mode||!normalizeDNA(resolution.mode))throw new TypeError('A valid resolved DNA mode is required');
  if(!task||typeof task!=='string')throw new TypeError('Task description is required');
  const context=typeof editorialContext==='string'?editorialContext.trim().slice(0,1000):'';
  return [dnaInstructions(resolution.mode), `Task: ${task.trim()}.`, `Source language: ${sourceLanguage}. Target language: ${targetLanguage}.`,context?`Optional editorial context (private request only): ${context}`:''].filter(Boolean).join('\n\n');
}

export function publicWritingMetadata(resolution) {
  if(!resolution?.mode||!normalizeDNA(resolution.mode))return null;
  return {identity:BENDES_IDENTITY.id,version:BENDES_IDENTITY.version,mode:resolution.mode,source:resolution.source||'explicit'};
}

export function writingDNADefaultFor(purpose,preset){return suggestedDNA({purpose,preset});}

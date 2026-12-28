// Probe separately: never seek the visible/playing media to an artificial end.
// Recording WebM commonly lacks a declared Duration element.
export async function resolveMediaDuration(url, declared) {
  if(Number.isFinite(declared)&&declared>0)return {duration:declared,method:'container'};
  const probe=document.createElement('video');probe.preload='auto';probe.muted=true;
  try {
    return await new Promise((resolve,reject)=>{
      let timer;
      const cleanup=()=>{clearTimeout(timer);for(const event of ['loadedmetadata','durationchange','seeked','error'])probe.removeEventListener(event,handle);};
      const finish=(duration,method)=>{cleanup();resolve({duration,method});};
      const handle=event=>{
        if(Number.isFinite(probe.duration)&&probe.duration>0)return finish(probe.duration,'container/end seek');
        if(event.type==='seeked'&&probe.currentTime>0&&probe.currentTime<1e9)return finish(probe.currentTime,'decoded endpoint estimate');
        if(event.type==='error'){cleanup();reject(new Error('Cannot decode source duration'));return;}
        if(event.type==='loadedmetadata')try{probe.currentTime=1e10;}catch{}
      };
      for(const event of ['loadedmetadata','durationchange','seeked','error'])probe.addEventListener(event,handle);
      timer=setTimeout(()=>{cleanup();reject(new Error('Source duration unavailable; Preserve is available but Fit/Match require a known source duration'));},8000);
      probe.src=url;probe.load();
    });
  } finally {probe.pause();probe.removeAttribute('src');probe.load();}
}

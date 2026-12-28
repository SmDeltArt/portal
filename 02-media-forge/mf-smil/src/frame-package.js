import { mediaTimeFor, sourceDurationFor } from './animation-speed.js';
import { checkExport, exportMemory, trackExportResource, onExportCancel } from './export-activity.js';
import { studioConfig, projectFPS } from './state.js';
import { audioFilter, audioTrack } from './export-audio.js';

export async function seekVideo(video, time, layer) {
  video.pause();
  const duration=sourceDurationFor(layer,video),timing=layer.timing||{};
  const mapped=mediaTimeFor(timing,time,duration);
  // At the exact endpoint, request the final decodable frame, not EOF.
  const target=duration?Math.min(mapped,Math.max(0,duration-.000001)):mapped;
  if(!Number.isFinite(target))throw new Error('Source time is unknown; export stopped rather than substituting project duration');
  if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - target) < 0.00001) return;
  checkExport();
  await new Promise((resolve, reject) => {
    let timeout, removeCancel = () => {};
    const clear = () => { clearTimeout(timeout); video.removeEventListener('seeked', finish); video.removeEventListener('loadeddata',finish);video.removeEventListener('error',fail);removeCancel(); };
    const fail=()=>{clear();reject(new Error('Source video could not decode the requested frame'));};
    // seeked is dispatched after the requested position is available. Do not
    // draw while seeking, or while HAVE_CURRENT_DATA has not been reached.
    const finish = () => { if(video.seeking||video.readyState<2||Math.abs(video.currentTime-target)>.0001)return;clear(); resolve(); };
    video.addEventListener('loadeddata',finish);video.addEventListener('error',fail,{once:true});
    video.addEventListener('seeked', finish, { once: true });
    removeCancel = onExportCancel(() => { clear(); reject(new DOMException('Export cancelled','AbortError')); });
    timeout = setTimeout(() => { clear(); reject(new Error('Video seek timed out; export stopped rather than saving the wrong frame')); }, 10000);
    try { video.currentTime = target; } catch (error) { clear(); reject(error); }
  });
  checkExport();
}

export function frameCommands(audioTracks, baseName, metadata = {}) {
  return framePackageFiles({ fps: metadata.fps || projectFPS(), duration: metadata.duration || 1, width: metadata.width || 1, height: metadata.height || 1, audioTracks, background: studioConfig.opaqueBackground })['make-all.cmd'];
}
export function framePackageFiles(manifest) {
  manifest={complete:true,...manifest};
  const header = ['@echo off', 'setlocal', 'pushd "%~dp0"', 'call make-env.cmd', 'if errorlevel 1 (popd & exit /b 1)'];
  const finish = ['set "RESULT=%ERRORLEVEL%"', 'popd', 'exit /b %RESULT%', ''];
  const cmd = lines => [...header, ...lines, ...finish].join('\r\n');
  const files = { 'manifest.json': JSON.stringify(manifest, null, 2) };
  files['read-manifest.ps1'] = "$ErrorActionPreference='Stop'\n$m=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'manifest.json') -Raw | ConvertFrom-Json\nif($m.complete -ne $true -or $m.frameCount -lt [math]::Ceiling($m.fps*$m.duration)){throw 'Frame sequence incomplete'}\n$c=[Globalization.CultureInfo]::InvariantCulture\nforeach($key in @('fps','duration','width','height')) { $v=[double]$m.$key; if($v -le 0 -or [double]::IsNaN($v) -or [double]::IsInfinity($v)){throw 'Invalid manifest'}; Write-Output ($key.ToUpper()+'='+$v.ToString($c)) }\n";
  files['make-env.cmd'] = "@echo off\r\nset \"FFMPEG=__PATH__\"\r\nif not exist \"%FFMPEG%\" (\r\n  where ffmpeg.exe >nul 2>nul\r\n  if errorlevel 1 (echo FFmpeg not found. & exit /b 1)\r\n  set \"FFMPEG=ffmpeg.exe\"\r\n)\r\nset \"FPS=\"\r\nset \"DURATION=\"\r\nset \"WIDTH=\"\r\nset \"HEIGHT=\"\r\nfor /f \"tokens=1,* delims==\" %%A in ('powershell -NoProfile -ExecutionPolicy Bypass -File \"%~dp0read-manifest.ps1\"') do set \"%%A=%%B\"\r\nif not defined FPS exit /b 1\r\nif not defined DURATION exit /b 1\r\nif not defined WIDTH exit /b 1\r\nif not defined HEIGHT exit /b 1\r\nexit /b 0\r\n".replace('__PATH__', studioConfig.ffmpegPath);
  const input = '"%FFMPEG%" -y -framerate %FPS% -i "frame-%%06d.png"';
  const audio = ['if not exist "audio.mp3" call make-audio.cmd', 'set "AUDIO=-an"', 'if exist "audio.mp3" set "AUDIO=-i audio.mp3 -map 0:v:0 -map 1:a:0"'];
  files['make-webm.cmd'] = cmd([...audio, input + ' %AUDIO% -t %DURATION% -s %WIDTH%x%HEIGHT% -c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 -lag-in-frames 0 -crf ' + studioConfig.externalVP9CRF + ' -b:v 0 -c:a libopus -b:a ' + studioConfig.audioBitrate + ' "output.webm"']);
  files['make-mp4.cmd'] = cmd([...audio, input + ' %AUDIO% -t %DURATION% -vf "scale=%WIDTH%:%HEIGHT%,format=rgba,premultiply=inplace=1,pad=ceil(iw/2)*2:ceil(ih/2)*2:color=black,format=yuv420p" -c:v libx264 -crf ' + studioConfig.mp4CRF + ' -pix_fmt yuv420p -c:a aac -b:a ' + studioConfig.audioBitrate + ' -movflags +faststart "output.mp4"']);
  files['make-webp.cmd'] = cmd([input + ' -t %DURATION% -s %WIDTH%x%HEIGHT% -an -c:v libwebp_anim -lossless 1 -pix_fmt yuva420p -loop 0 "output.webp"']);
  files['make-gif.cmd'] = cmd([input + ' -t %DURATION% -an -filter_complex "scale=%WIDTH%:%HEIGHT%,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse" -loop 0 "output.gif"']);
  const tracks = manifest.audioTracks || [];
  const audioLines = ['if exist "audio.mp3" (popd & exit /b 0)', 'set "INPUTS="', 'set "LABELS="', 'set /a COUNT=0'];
  tracks.forEach((track, i) => {
    audioLines.push('del /q "audio-mix-' + i + '.wav" 2>nul', '"%FFMPEG%" -y -i "' + track.name + '" -map 0:a:0 -vn -af "' + audioFilter(track, manifest.duration) + ',apad" -t %DURATION% "audio-mix-' + i + '.wav"', 'if errorlevel 1 del /q "audio-mix-' + i + '.wav" 2>nul', 'if exist "audio-mix-' + i + '.wav" (', '  set INPUTS=%INPUTS% -i "audio-mix-' + i + '.wav"', '  call set "LABELS=%%LABELS%%[%%COUNT%%:a:0]"', '  set /a COUNT+=1', ')');
  });
  audioLines.push('if %COUNT%==0 (echo No audio stream detected. You may place audio.mp3 in this folder. & popd & exit /b 0)', '"%FFMPEG%" -y %INPUTS% -filter_complex "%LABELS%amix=inputs=%COUNT%:normalize=0:duration=longest,apad[a]" -map "[a]" -t %DURATION% -c:a libmp3lame -b:a ' + studioConfig.audioBitrate + ' "audio.mp3"', 'set "AUDIO_RESULT=%ERRORLEVEL%"');
  tracks.forEach((_, i) => audioLines.push('del /q "audio-mix-' + i + '.wav" 2>nul'));
  audioLines.push('popd', 'exit /b %AUDIO_RESULT%');
  files['make-audio.cmd'] = [...header, ...audioLines, ''].join('\r\n');
  files['make-all.cmd'] = cmd(['call make-audio.cmd', ...['webm','mp4','webp','gif'].map(f => 'call make-' + f + '.cmd')]);
  files['README.txt'] = 'Transparent PNG sequence. Frame time is frameIndex / manifest FPS; layer speeds are already baked into PNGs. Do not apply those speeds again to video. Audio source speed is applied separately once. Reimport rendered MP4/WebM at 1x. Open make-all.cmd or an individual make-*.cmd. Windows PowerShell reads FPS, duration and resolution from manifest.json. FFmpeg: C:\\ffmpeg\\bin\\ffmpeg.exe preferred, PATH fallback. Scripts run relative to this folder, including paths with spaces. WebM uses VP9 alpha (decode using libvpx-vp9 when checking transparency). MP4 composites alpha onto BLACK; H.264 cannot retain alpha. Odd MP4 dimensions are padded to even pixels. Original audio candidates are included; make-audio.cmd skips files without audio, trims, applies speed/volume, delays, mixes and pads to project duration. Only explicitly looping tracks loop. You can supply your own synchronized audio.mp3 (it will not be overwritten). WebP/GIF have no audio; GIF has binary transparency. Keep all files together. Interrupted folder capture may leave partial PNGs; check frameCount in manifest before conversion.\r\n';
  return files;
}
export async function createFramePackageSink({ name, fps, duration, width, height, selected, videoOverlays, getJSZip, directory = null }) {
  checkExport();
  let zip = directory ? null : new (await getJSZip())();
  let count = 0, bytes = 0;
  const untrack = trackExportResource(() => { zip = null; });
  async function put(filename, data) {
    checkExport();
    if (directory) { const h = await directory.getFileHandle(filename, { create: true }); const w = await h.createWritable(); try { await w.write(data); checkExport(); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; } }
    else zip.file(filename, data);
  }
  if(directory)await put('manifest.json',JSON.stringify({version:1,complete:false,fps,duration,width,height,frameCount:0}));
  return {
    async frame(blob, index) { await put('frame-' + String(index).padStart(6, '0') + '.png', blob); count++; bytes += blob.size; exportMemory({ count, bytes: directory ? 0 : bytes }); },
    async finish() {
      const audioTracks = [];
      for (const layer of selected) {
        const o = videoOverlays[layer.id];
        if (layer.type !== 'video' || !o?.file || o.el.muted || o.el.volume <= 0) continue;
        const track = audioTrack(layer, o, duration, 'audio-track-' + audioTracks.length + '.' + (o.file.name.split('.').pop().replace(/[^a-z0-9]/gi, '') || 'media'));
        if (track.end <= track.start) continue;
        await put(track.name, o.file); audioTracks.push(track);
      }
      const manifest = { version: 1, complete: true, fps, duration, width, height, frameCount: count, alpha: true, background: studioConfig.opaqueBackground, audioTracks, timing: { video: 'baked', reimportSpeed: 1, sampling: 'frameIndex / fps', layers: selected.map(layer=>({id:layer.id,type:layer.type,...layer.timing})) } };
      for (const [file, content] of Object.entries(framePackageFiles(manifest))) await put(file, content);
      checkExport();
      if (directory) return null;
      exportMemory({ stage: 'Packing frames' });
      return await zip.generateAsync({ type: 'blob', compression: 'STORE' }, () => checkExport());
    },
    dispose() { zip = null; untrack(); }
  };
}

export async function exportFramePackage(options) {
  const { exportTransparent } = await import('./transparent-export.js');
  return exportTransparent(options, 'frames');
}

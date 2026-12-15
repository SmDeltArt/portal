// One HTML media element owns all music; gameplay FX remain in SoundManager.
export async function initMusicPlaylist({picker, previous, following} = {}) {
  const music = document.getElementById('backgroundMusic');
  const list = document.getElementById('musicTrack');
  const status = document.getElementById('musicStatus');
  const error = document.getElementById('musicError');
  const volume = document.getElementById('volumeControl');
  const next = document.getElementById('musicNextButton');
  const buttons = ['musicButton', 'tutorialMusicButton', 'muteButton'].map(id => document.getElementById(id)).filter(Boolean);
  // Buffer only the selected music track, independently of the Web Audio FX context.
  music.preload = 'auto';
  let tracks, defaults;
  try {
    const response = await fetch(new URL('../../music-playlist.json', import.meta.url));
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const manifest = await response.json();
    tracks = manifest.tracks;
    if (!Array.isArray(tracks) || !tracks.length) throw new Error('Empty playlist');
    defaults = manifest.defaultSelectedIds;
  } catch {
    status.textContent = 'Music playlist unavailable. Reload to retry.';
    return;
  }
  let saved;
  try { saved = JSON.parse(localStorage.getItem('tetrais_music') || 'null'); } catch {}
  const ids = new Set(tracks.map(track => track.id));
  const selected = new Set((Array.isArray(saved?.selectedIds) ? saved.selectedIds : defaults).filter(id => ids.has(id)));
  let current = tracks.find(track => selected.has(track.id) && track.id === saved?.track) || tracks.find(track => selected.has(track.id));
  let enabled = saved?.enabled !== false;
  let wanted = false; // Restoring preferences must never start audio.
  let serial = 0;
  let handledError = -1;
  let sources = [];
  let sourceIndex = 0;
  const failed = new Set();
  music.volume = Number.isFinite(saved?.volume) ? Math.max(0, Math.min(1, saved.volume)) : Number(volume.value);
  volume.value = music.volume;
  let commentaryActive = false;
  const applyVolume = () => { music.volume = Number(volume.value) * (commentaryActive ? .6 : 1); };
  const save = () => {
    try {
      localStorage.setItem('tetrais_music', JSON.stringify({
        selectedIds: tracks.filter(track => selected.has(track.id)).map(track => track.id),
        track: current?.id || null, enabled, volume: Number(volume.value),
      }));
    } catch {}
  };
  const rows = tracks.map(track => {
    const row = document.createElement('div');
    row.className = 'music-track-row';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'music-' + track.id;
    checkbox.value = track.id;
    checkbox.checked = selected.has(track.id);
    const label = document.createElement('label');
    label.htmlFor = checkbox.id;
    const title = document.createElement('span');
    title.textContent = track.title;
    label.append(title);
    const indicator = document.createElement('span');
    indicator.className = 'music-now-playing';
    indicator.textContent = 'Playing';
    indicator.setAttribute('aria-label', 'Now playing');
    indicator.hidden = true;
    row.append(checkbox, label, indicator);
    return { row, checkbox, indicator, track };
  });
  list.replaceChildren(...rows.map(item => item.row));
  const sync = () => {
    const active = !music.paused && !music.ended && !music.error;
    for (const button of buttons) {
      button.disabled = !selected.size;
      button.innerHTML = '<i class="fa-solid fa-' + (active ? 'pause' : 'play') + '" aria-hidden="true"></i>';
      if(button.dataset?.textControl==='true')button.textContent=active?'Pause soundtrack':'Enable soundtrack';
      button.setAttribute('aria-label', active ? 'Pause music' : 'Play music');
      button.setAttribute('aria-pressed', String(active));
      button.title = (active ? 'Pause ' : 'Play ') + (current?.title || 'music');
    }
    next.disabled = selected.size < 2;
    for (const item of rows) {
      const playing = active && item.track.id === current?.id;
      item.indicator.hidden = !playing;
      item.row.classList.toggle('is-playing', playing);
    }
    status.textContent = !selected.size ? 'Select at least one track' :
      (active ? 'Now playing: ' : 'Paused: ') + current.title+(active&&commentaryActive?' · lowered for Cyborg':'');
    music.title = status.textContent;
    music.loop = selected.size === 1;
    if (picker) {
      for (const option of picker.options) option.disabled = !selected.has(option.value);
      picker.value = current?.id ?? '';
      picker.disabled = !selected.size;
      if(previous)previous.disabled=selected.size<2;
      if(following)following.disabled=selected.size<2;
    }
  };
  const nextTrack = (direction = 1) => {
    const start = tracks.indexOf(current);
    for (let step = 1; step <= tracks.length; step++) {
      const track = tracks[(start + direction * step + tracks.length) % tracks.length];
      if (selected.has(track.id) && !failed.has(track.id)) return track;
    }
  };
  const play = async () => {
    const version = serial;
    try { await music.play(); }
    catch (reason) {
      if (version !== serial || !wanted || reason.name === 'AbortError') return;
      if (reason.name === 'NotAllowedError') {
        wanted = false;
        error.textContent = 'Playback blocked by your browser. Press Play to try again.';
        sync();
      } else fail(version);
    }
  };
  const setSource = () => {
    ++serial;
    music.pause();
    music.src = sources[sourceIndex];
    music.load();
    sync();
    if (wanted) void play();
  };
  const load = (track) => {
    current = track;
    // Prefer Ogg Vorbis, but do not assume Safari/iOS can decode it.
    sources = [
      music.canPlayType('audio/ogg; codecs="vorbis"') && track.srcOgg,
      music.canPlayType('audio/mpeg') && track.srcMp3,
    ].filter(Boolean).map(uri=>new URL(uri,new URL('../../',import.meta.url)).href);
    sourceIndex = 0;
    save();
    if (!sources.length) {
      ++serial;
      music.pause();
      music.removeAttribute('src');
      music.load();
      fail(serial);
    } else setSource();
  };
  const fail = (version) => {
    if (version !== serial || handledError === version) return;
    handledError = version;
    error.textContent = 'Could not play ' + current.title + '.';
    if (!wanted) { sync(); return; }
    if (++sourceIndex < sources.length) {
      error.textContent += ' Trying MP3 fallback.';
      setSource();
      return;
    }
    failed.add(current.id);
    const track = nextTrack();
    if (track) {
      error.textContent += ' Skipping to next selected track.';
      load(track);
    } else {
      wanted = false;
      ++serial;
      music.pause();
      error.textContent += ' No selected tracks could play. Press Play to retry.';
      sync();
    }
  };
  const start = ({restart=false}={}) => {
    if(!current)return;
    wanted=true;
    if(failed.size||music.error||!music.getAttribute('src')){
      failed.clear();
      load(current);
    }else{
      if(restart)music.currentTime=0;
      void play();
    }
  };
  const toggle = () => {
    if (!selected.size) return;
    error.textContent = '';
    if (!music.paused || wanted) {
      enabled = false;
      wanted = false;
      ++serial;
      music.pause();
    } else {
      enabled = true;
      start();
    }
    save();
    sync();
  };
  buttons.forEach(button => button.addEventListener('click', toggle));
  if (picker) {
    picker.replaceChildren(...tracks.map(track => new Option(track.title, track.id)));
    picker.addEventListener('change', () => {
      const track = tracks.find(track => track.id === picker.value && selected.has(track.id));
      if (track) load(track);
    });
    previous?.addEventListener('click', () => { const track = nextTrack(-1); if (track) load(track); });
    following?.addEventListener('click', () => { const track = nextTrack(); if (track) load(track); });
  }
  next.addEventListener('click', () => {
    failed.clear();
    error.textContent = '';
    const track = nextTrack();
    if (track) load(track);
  });
  list.addEventListener('change', (event) => {
    const checkbox = event.target;
    if (!ids.has(checkbox.value) || checkbox.type !== 'checkbox') return;
    if (checkbox.checked) selected.add(checkbox.value);
    else selected.delete(checkbox.value);
    failed.clear();
    error.textContent = '';
    if (!selected.size) {
      wanted = false;
      ++serial;
      music.pause();
      music.removeAttribute('src');
      music.load();
      current = null;
    } else if (!current || !selected.has(current.id)) {
      const track = nextTrack();
      wanted = wanted || enabled;
      load(track);
    }
    // Adding a song only updates the queue; never reload the current source.
    save();
    sync();
  });
  music.addEventListener('ended', () => {
    if (wanted) {
      failed.clear();
      load(nextTrack());
    }
    sync();
  });
  music.addEventListener('error', () => {
    if (music.error && current) fail(serial);
  });
  music.addEventListener('pause', () => {
    // An OS/media-control pause must let the next Play click resume immediately.
    if (music.paused && !music.ended) wanted = false;
    sync();
  });
  for (const type of ['play', 'playing', 'emptied', 'waiting', 'stalled', 'abort']) music.addEventListener(type, sync);
  volume.addEventListener('input', () => { applyVolume(); save(); });
  if (current) load(current);
  sync();
  return {
    setCommentaryActive(active) {
      if(commentaryActive===active)return;
      commentaryActive=active;
      applyVolume();
      sync();
    },
    restart() {
      start({restart:true});
    },
    play() {
      start();
    },
    pause() {
      wanted = false;
      music.pause();
    }
  };
}

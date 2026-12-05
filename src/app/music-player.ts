import { musicTitles, openingMusic, type Tune } from '../runtime/music-catalog.ts';
import type { createMusicPlayer } from '../runtime/mission-music.ts';
import { createPlaylist, trackInfo, tunes, type RepeatMode } from './music-library.ts';
import sprites from './music-player-art.svg?raw';
import './music-player.css';

type Transport = Pick<ReturnType<typeof createMusicPlayer>, 'audition' | 'endAudition' | 'auditionStatus'>;
export const musicPlayerHash = '#music';
const repeatModes: RepeatMode[] = ['off', 'all', 'one'];
const repeatNames = { off: '不循環', all: '全部循環', one: '單曲循環' };
const icon = (id: string) => `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#record-${id}"/></svg>`;
const time = (seconds: number) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

function artwork(tune: Tune) {
  const scene = trackInfo[tune].artwork;
  if (scene === 'menu' || tune === 'traumerei') {
    const id = scene === 'menu' ? 'thumb-menu' : 'dream-sleeve';
    return `<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#record-${id}" width="100" height="100"/></svg>`;
  }
  return `<svg aria-hidden="true" viewBox="115 0 330 330"><use href="#record-art-${scene}" width="560" height="330"/></svg>`;
}

function control(action: string, name: string, glyph: string) {
  return `<button type="button" class="record-button" data-action="${action}" aria-label="${name}" title="${name}">${icon(glyph)}</button>`;
}

export function mountMusicPlayer(app: HTMLElement, music: Transport, muted: () => boolean,
  unlock: () => void, enableSound: () => void, signal: AbortSignal) {
  const launch = app.querySelector<HTMLButtonElement>('.record-launch')!;
  const dialog = document.createElement('dialog');
  dialog.className = 'record-panel';
  dialog.setAttribute('aria-labelledby', 'record-heading');
  dialog.innerHTML = `<header class="record-head"><span class="record-disc">${icon('disc')}</span>
    <h2 id="record-heading">關卡配樂</h2>${control('close', '關閉播放器', 'close')}</header>
    <div class="record-layout"><section class="record-now" aria-label="目前曲目">
      <div class="record-cover"><div class="record-album"><svg class="record-vinyl" aria-hidden="true" viewBox="0 0 188 188"><use href="#record-vinyl"/></svg><div class="record-sleeve"></div></div></div>
      <div class="record-info"><div class="record-status">${icon('eq')}<span></span></div><h3></h3><p></p></div>
      <div class="record-time"><input aria-label="播放進度" type="range" min="0" max="1000" value="0">
        <div class="record-times"><time>0:00</time><time></time></div></div>
      <div class="record-controls">${control('shuffle', '隨機播放', 'shuffle')}${control('previous', '上一首', 'next')}${control('play', '播放', 'play')}${control('next', '下一首', 'next')}${control('repeat', '循環模式', 'repeat-all')}</div>
    </section><section class="record-library" aria-label="曲目清單"><header><h3>全部曲目</h3><span>${tunes.length} 首</span></header><div class="record-rows"></div></section></div>`;
  // The entry and dialog share these SVG symbols. Each mission thumbnail reuses its selection card art.
  launch.insertAdjacentHTML('beforebegin', sprites);
  app.append(dialog);
  const options = { signal };
  signal.addEventListener('abort', () => { dialog.remove(); }, { once: true });
  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const button = (action: string) => find<HTMLButtonElement>(`[data-action="${action}"]`);
  const slider = find<HTMLInputElement>('input'), elapsed = find('time'), total = find('time:last-child');
  const title = find('.record-info h3'), source = find('.record-info p'), sleeve = find('.record-sleeve');
  const status = find('.record-status span'), play = button('play'), shuffle = button('shuffle'), repeat = button('repeat');
  const rows = find('.record-rows');
  const list = createPlaylist(openingMusic.menu);
  let randomized = false, mode: RepeatMode = 'off', playing = false, finished = false;
  let duration = 0, dragging = false;
  rows.innerHTML = tunes.map(tune => `<button type="button" class="record-row" data-tune="${tune}">
    <span class="record-thumb">${artwork(tune)}</span><span class="record-description"><b>${musicTitles[tune]}</b><small>${trackInfo[tune].scene}</small></span>
    <span class="record-eq">${icon('eq')}</span><time>${time(trackInfo[tune].seconds)}</time></button>`).join('');

  function modes() {
    shuffle.setAttribute('aria-pressed', String(randomized));
    shuffle.title = randomized ? '關閉隨機播放' : '開啟隨機播放';
    const next = repeatModes[(repeatModes.indexOf(mode) + 1) % 3];
    repeat.title = '循環模式，' + repeatNames[mode] + '。切換為' + repeatNames[next];
    repeat.setAttribute('aria-label', repeat.title);
    repeat.dataset.on = String(mode !== 'off');
    repeat.querySelector('use')!.setAttribute('href', mode === 'one' ? '#record-repeat-one' : '#record-repeat-all');
  }
  function clock(position: number) {
    const displayed = time(position);
    if (elapsed.textContent !== displayed) elapsed.textContent = displayed;
    slider.value = String(duration ? Math.round(position / duration * 1000) : 0);
    slider.style.setProperty('--progress', Number(slider.value) / 10 + '%');
    slider.setAttribute('aria-valuetext', time(position) + '，共 ' + total.textContent);
  }
  function select(tune: Tune, start: boolean) {
    const info = trackInfo[tune];
    duration = info.seconds; finished = false; dragging = false;
    playing = start && !muted();
    music.audition(tune, 0, playing);
    title.textContent = musicTitles[tune]; source.textContent = info.composer + ' · ' + info.scene;
    sleeve.innerHTML = artwork(tune); total.textContent = time(info.seconds); clock(0);
    rows.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const row = rows.querySelector<HTMLElement>(`[data-tune="${tune}"]`)!;
    row.setAttribute('aria-current','true');
    if (dialog.open) row.scrollIntoView({ block: 'nearest' });
  }
  function refresh() {
    if (!dialog.open) return;
    const state = music.auditionStatus();
    if (!state) return;
    if (state.duration) duration = state.duration;
    if (state.ended && playing) {
      const next = list.next(mode, true);
      if (next) { select(next, true); return; }
      finished = true; playing = false;
    }
    if (state.error) playing = false;
    const label = muted() ? '開啟聲音並播放' : playing ? '暫停' : '播放';
    if (play.title !== label) {
      play.title = label; play.setAttribute('aria-label', label);
      play.querySelector('use')!.setAttribute('href', playing ? '#record-pause' : '#record-play');
    }
    const description = muted() ? '已靜音，按播放開啟聲音' : state.error ? '無法播放，請再試一次' :
      finished ? '已播完' : !playing ? '已暫停' : state.audible ? '播放中' : '準備播放';
    if (status.textContent !== description) status.textContent = description;
    if (!dragging) clock(state.position);
  }
  function open(start: boolean) {
    if (dialog.open) return;
    dialog.showModal();
    if (start) unlock();
    select(list.current(), start); refresh();
  }
  function close() {
    if (!dialog.open) return;
    dialog.close(); playing = false; music.endAudition(); launch.focus();
  }
  function syncLocation() {
    if (location.hash === musicPlayerHash) open(false);
    else close();
  }
  function dismiss() {
    close();
    if (location.hash !== musicPlayerHash) return;
    if (history.state?.musicFromMenu) history.back();
    else history.replaceState(history.state, '', '#menu');
  }
  launch.addEventListener('click', () => {
    history.pushState({ ...history.state, musicFromMenu: true }, '', musicPlayerHash);
    open(true);
  }, options);
  button('close').addEventListener('click', dismiss, options);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); }, options);
  window.addEventListener('hashchange', syncLocation, options);
  rows.addEventListener('click', event => {
    const row = (event.target as Element).closest<HTMLButtonElement>('.record-row');
    if (!row) return;
    const tune = row.dataset.tune as Tune;
    if (list.current() !== tune) list.select(tune);
    unlock(); select(tune, true); refresh();
  }, options);
  shuffle.addEventListener('click', () => { randomized = !randomized; list.setShuffle(randomized); modes(); }, options);
  repeat.addEventListener('click', () => { mode = repeatModes[(repeatModes.indexOf(mode) + 1) % 3]; modes(); }, options);
  play.addEventListener('click', () => {
    if (muted()) enableSound();
    else unlock();
    playing = !playing;
    music.audition(list.current(), finished ? 0 : music.auditionStatus()?.position ?? 0, playing);
    finished = false; refresh();
  }, options);
  button('previous').addEventListener('click', () => { unlock(); select(list.previous(), true); refresh(); }, options);
  button('next').addEventListener('click', () => { unlock(); select(list.next(mode, false)!, true); refresh(); }, options);
  slider.addEventListener('input', () => { dragging = true; clock(Number(slider.value) / 1000 * duration); }, options);
  slider.addEventListener('change', () => {
    dragging = false; finished = false;
    music.audition(list.current(), Number(slider.value) / 1000 * duration, playing); refresh();
  }, options);
  slider.addEventListener('pointercancel', () => { dragging = false; refresh(); }, options);
  modes();
  syncLocation();
  return refresh;
}

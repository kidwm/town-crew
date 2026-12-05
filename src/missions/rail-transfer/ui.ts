import { audioButtonsMarkup } from '../../app/audio-buttons.ts';
import { voiceButtonMarkup } from '../../runtime/voice-controls.ts';
import { available, departureSeconds, isOrigin, lastDeparture, stages, type RailState, type Stage } from './domain/rail.ts';
import { freightEntrance, freightStop } from './domain/service-arrival.ts';
import { railIcons, railNames } from '../../app/rail-art.ts';
import { trains, directions, origins } from './domain/rail.ts';
export const names: Record<Stage, string> = { intro: '列車轉乘，準備出發！', entrance: '列車進入等候位置', choose: '兩班都可以，先接哪一班？', approach: '沿著軌道，慢慢靠站', door: '拉開車門', passengers: '乘客轉乘中', closing: '乘客走妥，車門關好', exit: '列車準備出發', departure: '列車離站中', celebrate: '大家都順利出發了！', complete: '轉乘完成，謝謝小小幫手！' };
export function instruction(s: RailState) {
  const name = s.selected ? railNames[s.selected] : '';
  if (s.phase === 'choose') return available(s).length === 2 ? '兩班都可以，拖一班先靠站' : '換另一班列車靠站吧';
  if (s.phase === 'approach') return `把${name}拖到發亮的停車位`;
  if (s.phase === 'door') return '沿箭頭拉開車門';
  if (s.phase === 'passengers') return isOrigin(s, s.selected!) ? '大家沿月台走到下一班車的候車區' : '乘客上車，坐好再出發';
  if (lastDeparture(s)) return `末班${name}出發了！`;
  if (s.phase === 'exit') return `拖${name}向外出發`;
  if (s.phase === 'celebrate') {
    const seconds = departureSeconds + s.elapsed;
    if (seconds < freightEntrance) return '維修車進站了';
    if (seconds < freightStop) return '貨運列車載著貨櫃進站了';
    return '貨運列車停妥了';
  }
  return ({ intro: '高鐵、區間車、捷運、輕軌，一起接送', entrance: '列車停好，就可以選一班', closing: '大家走妥了，關門準備出發', departure: '整班列車離站，再接下一班', complete: '每一位乘客都搭上車了！' } as Partial<Record<Stage, string>>)[s.phase] ?? '';
}
export function mountRailUI(app: HTMLElement, dev: boolean) {
  app.innerHTML = `<main class="world rail-world" aria-label="列車轉乘任務"><div class="canvas-host"></div><div class="rail-targets">${trains.map(t => `<div class="rail-choice-ring" data-choice="${t}" hidden><span>${railNames[t]}</span></div>`).join('')}<div class="rail-source" hidden></div><div class="rail-goal" hidden><span></span></div></div><header class="masthead"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div></header><div class="controls"><button class="home" aria-label="回到選關">⌂</button>${audioButtonsMarkup}<button class="restart" aria-label="重新開始列車轉乘">↻</button></div><div class="house-caption voice-caption">${voiceButtonMarkup}<div class="voice-copy"><span class="house-instruction"></span><span class="house-detail"></span></div></div><div class="mission-badge"><span class="badge-icon">${railIcons['high-speed']}</span><div><span class="eyebrow">列車轉乘，一起接送</span><strong id="vehicle-name"></strong></div></div><div class="mission-steps" aria-label="高速鐵路、區間鐵路、捷運、輕軌">${trains.map(t => `<span data-step="${t}">${railIcons[t]}</span>`).join('')}</div><div class="progress" role="progressbar" aria-label="列車轉乘任務進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><div class="finish-actions" hidden><button class="finish-restart">↻ 再玩一次</button><button class="finish-home">⌂ 回到選關</button></div><div class="loading" role="status">轉乘站準備接客…</div></main>${dev ? `<aside class="dev-panel"><div class="dev-heading">開發工具 · 列車轉乘</div><h1>靠站、開門，轉乘出發。</h1><label class="field">直達階段<select id="stage">${stages.map(p => `<option value="${p}">${names[p]}</option>`).join('')}</select></label><button class="reset-stage">重設目前階段</button><label class="field">第幾班列車<select id="visit">${[0, 1, 2, 3].map(n => `<option value="${n}">第 ${n + 1} 班</option>`).join('')}</select></label><label class="field">先送達的兩班車<select id="direction">${directions.map(direction => `<option value="${direction}">${origins({ direction }).map(t => railNames[t]).join(' + ')}</option>`).join('')}</select></label><label class="field">站場配置<select id="layout"><option value="0">高鐵左側</option><option value="1">高鐵右側</option></select></label><label class="field">列車配色<select id="palette">${[0, 1, 2, 3].map(n => `<option value="${n}">配色 ${n + 1}</option>`).join('')}</select></label><dl class="telemetry"><div><dt>目前階段</dt><dd id="phase"></dd></div><div><dt>動作</dt><dd id="action"></dd></div></dl><p class="dev-note">重設保留配置；重載與 HMR 接續本局。</p></aside>` : ''}`;
}

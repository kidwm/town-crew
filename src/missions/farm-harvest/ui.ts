import { audioButtonsMarkup } from '../../app/audio-buttons.ts';
import { voiceButtonMarkup } from '../../runtime/voice-controls.ts';
import { farmIcons, farmNames } from '../../app/farm-art.ts';
import { type Stage, stages } from './domain/farm.ts';
export const names: Record<Stage, string> = {
  intro: '稻子熟了！',
  choose: '先收哪一排？',
  align: '放下割台',
  cut: '收稻子',
  turn: '收割機轉彎',
  back: '收完另一排',
  dock: '開到田邊',
  'truck-in': '空貨車來了',
  park: '停到收割機旁邊',
  pipe: '把長管子轉向車斗',
  unload: '稻穀裝車',
  'combine-out': '收割機收工了',
  haul: '把稻穀載走',
  'truck-out': '稻穀出發了',
  'tractor-in': '曳引機來了',
  straw: '先捲哪一排？',
  approach: '準備捲草',
  bale: '捲起稻草',
  gate: '拉起後蓋',
  roll: '草捲滾出來了',
  'tractor-turn': '曳引機轉彎',
  again: '捲完另一排',
  'gate-last': '再拉一次後蓋',
  'roll-last': '第二捲滾出來了',
  'tractor-out': '曳引機收工了',
  'flat-in': '平板車來了',
  'loader-in': '夾草機來了',
  pick: '先夾哪一捲？',
  clamp: '抱緊草捲',
  carry: '把草捲送上平板車',
  place: '放好第一捲',
  retreat: '退回田裡',
  last: '夾起最後一捲',
  'clamp-last': '抱緊第二捲',
  'carry-last': '把第二捲送上車',
  'place-last': '放好第二捲',
  secure: '綁好草捲',
  'loader-out': '夾草機收工了',
  dispatch: '把草捲載走',
  depart: '草捲出發了',
  complete: '農場大豐收！',
};
export function mountFarmUI(app: HTMLElement, dev: boolean) {
  const field = (id: string, label: string, options: Record<string, string>) =>
    `<label class="field">${label}<select id="${id}">${
      Object.entries(options).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')
    }</select></label>`;
  const rows = { near: '近排', far: '遠排' };
  app.innerHTML = `<main class="world farm-world" aria-label="農場收穫任務">
    <div class="canvas-host"></div>
    <div class="farm-source" hidden></div><div class="farm-goal" hidden></div><div class="farm-goal" hidden></div>
    <header class="masthead"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div></header>
    <div class="controls"><button class="home" aria-label="回到選關">⌂</button>${audioButtonsMarkup}<button class="restart" aria-label="重新開始農場收穫">↻</button></div>
    <div class="house-caption voice-caption">${voiceButtonMarkup}<div class="voice-copy"><span class="house-instruction"></span></div></div>
    <div class="mission-badge"><span class="badge-icon"></span><div><span class="eyebrow">農場收穫</span><strong id="vehicle-name"></strong></div></div>
    <div class="mission-steps" aria-label="${farmNames.join('、')}">${
    farmIcons.map((svg, i) => `<span data-step="${i}" aria-label="${farmNames[i]}">${svg}</span>`).join('')
  }</div>
    <div class="progress" role="progressbar" aria-label="農場收穫任務進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
    <div class="finish-actions" hidden><button class="finish-restart">↻ 再玩一次</button><button class="finish-home">⌂ 回到選關</button></div>
    <div class="loading" role="status">農場準備中…</div>
  </main>${
    dev
      ? `<aside class="dev-panel"><div class="dev-heading">開發工具 · 農場收穫</div>
    ${field('stage', '直達階段', Object.fromEntries(stages.map((p) => [p, names[p]])))}
    <button class="reset-stage">重設目前階段</button>
    ${field('layout', '起步端', { 0: '左側', 1: '右側' })}
    ${field('cutFirst', '先收割', rows)}${field('baleFirst', '先捲草', rows)}${field('loadFirst', '先夾草', rows)}
    ${field('pet', '寵物', { cat: '小貓', dog: '小狗' })}
    <dl class="telemetry"><div><dt>目前階段</dt><dd id="phase"></dd></div><div><dt>動作</dt><dd id="action"></dd></div></dl>
  </aside>`
      : ''
  }`;
}

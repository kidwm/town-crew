import { audioButtonsMarkup } from '../../app/audio-buttons.ts';
import { voiceButtonMarkup } from '../../runtime/voice-controls.ts';
import { boatIcon, craneIcon, forkIcon, freightIcon } from '../../app/port-art.ts';
import { lines } from './domain/narration.ts';
import { missionStages, canFinish, isCraneStage } from './domain/port.ts';
import type { Stage, Direction, PortState } from './domain/port.ts';
export const names: Record<Stage, string> = { boat: '貨船 · 靠岸送物資', truck: '平板車 · 到碼頭接貨', unload: '吊車 · 卸貨到岸上', 'crane-exit': '吊車收妥，讓出搬運區', forklift: '堆高機 · 搬貨裝車', 'forklift-exit': '堆高機 · 收工離開', transport: '平板車 · 送貨進城', departure: '貨船 · 完成卸貨離港', arrival: '小鎮收到物資了！', complete: '碼頭搬貨完成，謝謝你！', 'crane-ready': '吊車 · 準備裝船', 'load-ship': '吊車 · 把物資裝上船', 'ship-transport': '貨船 · 送貨到對岸' };
const outgoingNames: Partial<Record<Stage, string>> = { boat: '空貨船 · 靠岸接物資', truck: '平板車 · 把物資送到碼頭', forklift: '堆高機 · 卸車搬到岸上', 'forklift-exit': '堆高機收工，讓吊車來幫忙', 'crane-exit': '吊車收妥，貨船準備出發', departure: '貨船 · 載著物資出發', arrival: '對岸小鎮收到物資了！' };
export const phaseName = (phase: Stage, direction: Direction) => direction === 'load' ? outgoingNames[phase] ?? names[phase] : names[phase];
export const iconsFor = (direction: Direction) => direction === 'load' ? [freightIcon, forkIcon, craneIcon, boatIcon] : [boatIcon, craneIcon, forkIcon, freightIcon];
export const stepIndex = (s: PortState) => s.phase === 'boat' || s.phase === 'truck' ? 0 : isCraneStage(s) || s.phase === 'crane-exit' || s.phase === 'crane-ready' ? s.round.direction === 'load' ? 2 : 1 : s.phase === 'forklift' || s.phase === 'forklift-exit' ? s.round.direction === 'load' ? 1 : 2 : 3;
export const vehicleIcon = (s: PortState) => s.phase === 'boat' || s.phase === 'ship-transport' || s.round.direction === 'load' && ['departure', 'arrival', 'complete'].includes(s.phase) ? boatIcon : s.phase === 'truck' ? freightIcon : iconsFor(s.round.direction)[stepIndex(s)];
export const stageOptions = (direction: Direction) => missionStages(direction).map(p => `<option value="${p}">${phaseName(p, direction)}</option>`).join('');
export function instruction(s: PortState) {
  if (s.phase === 'boat' || s.phase === 'truck') return lines[s.phase];
  if (s.phase === 'arrival' && canFinish(s)) return '客船經過了，一起揮揮手！';
  if (isCraneStage(s)) return s.action === 'hoisting' ? '掛好貨箱，吊車幫你抬高' : s.action === 'unhooking' ? '放好貨箱，收回吊鉤' : s.action === 'lowering' ? s.round.direction === 'load' ? '對準了，吊車幫你放到船上' : '對準了，吊車幫你放好' : s.craneAttached ? s.round.direction === 'load' ? '拖吊鉤或貨箱，到船上的光圈' : '拖吊鉤或貨箱，到碼頭光圈' : s.round.direction === 'load' ? '把吊鉤拖到任一岸上貨箱' : '把吊鉤拖到任一船上貨箱';
  if (s.round.direction === 'load') {
    if (s.phase === 'forklift') return s.action === 'picking' ? '抬高貨叉取貨，退出車側再降下來' : s.action === 'loading' ? '輕輕放在岸上，退出貨叉' : s.action === 'returning' ? '堆高機退出，準備下一箱' : s.carrying ? '拖堆高機，把貨箱放到碼頭光圈' : '把堆高機拖到車上任一貨箱前';
    const outgoing: Partial<Record<Stage, string>> = { 'forklift-exit': '兩箱都上岸了，讓吊車來幫忙', 'crane-ready': '展開支撐腳，準備把物資裝船', 'crane-exit': '裝好物資，收起吊車準備出發', 'ship-transport': '拖載好物資的貨船，送往對岸', departure: '貨船載著物資出發，揮手說再見', arrival: '把食物和玩具送到對岸小鎮', complete: '物資送到對岸了，大家一起完成任務！' };
    return outgoing[s.phase] ?? names[s.phase];
  }
  if (s.phase === 'forklift') return s.action === 'picking' ? '貨叉伸進棧板，抬起貨箱' : s.action === 'loading' ? '升到車斗高度，輕輕放好' : s.action === 'returning' ? '堆高機退出，準備下一箱' : s.carrying ? '拖堆高機到平板車側邊的光圈' : '把堆高機拖到任一棧板貨箱前';
  const text: Partial<Record<Stage, string>> = { unload: '', 'crane-exit': '收起支撐腳，讓堆高機來幫忙', forklift: '', 'forklift-exit': '貨物固定好了，搬運區清空', transport: '拖載好物資的平板車，送進小鎮', departure: '空船解纜離港，揮手說再見', arrival: '把食物和玩具送給小鎮', complete: '物資送到了，大家一起完成任務！' };
  return text[s.phase] ?? names[s.phase];
}
function arrivalMarkup(boat: boolean) {
  const vehicle = (boat ? boatIcon : freightIcon).replace('<svg viewBox="0 0 116 64" aria-hidden="true">', '').replace('</svg>', '');
  return `<div class="port-arrival port-${boat ? 'boat' : 'truck'}-arrival hospital-arrival" hidden role="img" aria-label="${boat ? '貨船把兩箱物資送到對岸小鎮' : '平板車把兩箱物資送到小鎮'}"><svg viewBox="0 0 310 155">
    ${boat ? '<path d="M0 140h175v15H0Z" fill="#a9cecb"/><path d="M170 138h140" stroke="#b7cbbb" stroke-width="12"/>' : '<path d="M0 138h310" stroke="#b7cbbb" stroke-width="12"/>'}
    <path d="M175 44h118v90H175Z" fill="#efdfbe"/><path d="m165 44 66-30 71 30Z" fill="#c99573"/><path d="M188 63h28v26h-28Z M255 63h28v26h-28Z" fill="#a7cecf"/><path d="M224 85h23v49h-23Z" fill="#8cafaa"/>
    <g class="port-arrival-${boat ? 'boat' : 'truck'}" transform="translate(35 ${boat ? 82 : 80})">${vehicle}</g><g class="port-arrival-boxes" opacity="0"><path d="M${boat ? 166 : 148} 108h18v25h-18Z" fill="#e1c49a"/><path d="M${boat ? 190 : 171} 108h18v25h-18Z" fill="#b1c8b7"/></g></svg><span>食物和玩具，${boat ? '送到對岸了' : '送到了'}！</span></div>`;
}
export function mountPortUI(app: HTMLElement, dev: boolean, direction: Direction) {
  app.innerHTML = `<main class="world port-world" aria-label="碼頭搬貨任務"><div class="canvas-host"></div>
    <div class="port-targets"><div class="fire-target port-target" hidden role="img" aria-label="運貨目的地"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><span></span></div><div class="port-sources"></div></div>
    <header class="masthead"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div></header>
    <div class="controls"><button class="home" aria-label="回到選關">⌂</button>${audioButtonsMarkup}<button class="restart" aria-label="重新開始碼頭搬貨任務">↻</button></div>
    <div class="house-caption voice-caption">${voiceButtonMarkup}<div class="voice-copy"><span class="house-instruction"></span><span class="house-detail"></span></div></div><div class="mission-badge"><span class="badge-icon">${boatIcon}</span><div><span class="eyebrow">一起，把物資送進城</span><strong id="vehicle-name"></strong></div></div>
    <div class="mission-steps" aria-label="貨船、吊車、堆高機、平板車">${iconsFor(direction).map((icon, i) => `<span data-step="${i}">${icon}</span>`).join('')}</div>
    <div class="progress" role="progressbar" aria-label="碼頭搬貨進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
    <div class="port-tally" aria-label="兩箱貨物的搬運進度">${[0, 1].map(id => `<span data-cargo-status="${id}" aria-label="${id ? '玩具' : '食物'}貨箱"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 9h30v26H5Z" fill="${id ? '#b1c8b7' : '#e1c49a'}"/><path d="M2 36h36M9 9v26M31 9v26" stroke="#b69b70" stroke-width="3"/>${id ? '<path d="M12 21h8v8h-8Z M21 21h8v8h-8Z M17 12h8v8h-8Z" fill="#719da4"/>' : '<circle cx="20" cy="23" r="7" fill="#c98770"/><path d="M20 17v-5" stroke="#83a17c" stroke-width="3"/>'}</svg><b></b></span>`).join('')}</div>
    ${arrivalMarkup(false)}${arrivalMarkup(true)}<div class="finish-actions" hidden><button class="finish-restart">↻ 再玩一次</button><button class="finish-home">⌂ 回到選關</button></div><div class="loading" role="status">碼頭搬貨隊準備出發…</div></main>
    ${dev ? `<aside class="dev-panel"><div class="dev-heading">開發工具 · 碼頭搬貨</div><h1>靠岸、搬貨、送物資。</h1><p class="dev-intro">貨船 → 兩次吊卸 → 兩趟叉運 → 平板車</p>
    <label class="field">直達階段<select id="stage">${stageOptions(direction)}</select></label><button class="reset-stage">重設目前階段</button><label class="field">運貨方向<select id="direction"><option value="unload">卸船送進城</option><option value="load">裝船送出去</option></select></label>
    <label class="field">碼頭配置<select id="layout"><option value="0">貨船由左靠岸 · 卡車由右進場</option><option value="1">貨船由右靠岸 · 卡車由左進場</option></select></label><label class="field">貨船配色<select id="palette">${['海藍', '草綠', '珊瑚', '灰藍'].map((name, i) => `<option value="${i}">${name}</option>`).join('')}</select></label>
    <dl class="telemetry"><div><dt>目前階段</dt><dd id="phase"></dd></div><div><dt>動作</dt><dd id="action"></dd></div></dl><p class="dev-note">重設階段保留方向與配置；中途重載與 HMR 接著搬貨。</p></aside>` : ''}`;
}

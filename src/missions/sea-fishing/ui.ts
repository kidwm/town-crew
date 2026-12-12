import { audioButtonsMarkup } from '../../app/audio-buttons.ts';
import { voiceButtonMarkup } from '../../runtime/voice-controls.ts';
import { fishingIcons, fishingNames } from '../../app/fishing-art.ts';
import { type Stage, stages } from './domain/fishing.ts';
export const names: Record<Stage, string> = {
  intro: '一起幫漁夫，把魚和螃蟹帶回港吧！',
  sail: '開小艇', cast: '選一條魚', bite: '魚來了！', reel: '拉起釣竿', land: '釣到了！',
  again: '釣另一條魚', 'bite-last': '魚來了！', 'reel-last': '再拉一次', 'land-last': '兩條魚都釣到了！',
  'skiff-home': '小艇回港', 'skiff-unload': '接住第一籃', 'skiff-out': '小艇出港',
  'net-in': '漁船來了', choose: '選一群魚', unfold: '張開方網', lower: '放下方網', gather: '魚游進來了！',
  lift: '拉起方網', tip: '倒進魚籃', 'net-home': '漁船回港', 'net-unload': '接住第二籃', 'net-out': '漁船出港',
  'crab-in': '捕蟹船來了', reef: '開到淺灘', pot: '放蟹籠', crawl: '螃蟹爬進去了！', pull: '拉起浮球',
  empty: '螃蟹進籃子', 'crab-home': '捕蟹船回港', 'crab-unload': '接住第三籃', 'crab-out': '捕蟹船出港',
  'trawl-in': '拖網船來了', set: '放下拖網', tow: '向前拖網', haul: '收回網袋', hoist: '滿滿一網魚！',
  turn: '準備回港', dock: '拖網船靠岸', unload: '接住最後一籃', complete: '四籃都送到了！',
};
export function mountFishingUI(app: HTMLElement, dev: boolean) {
  const field = (id: string, label: string, options: Record<string, string>) =>
    `<label class="field">${label}<select id="${id}">${
      Object.entries(options).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')
    }</select></label>`;
  app.innerHTML = `<main class="world fishing-world" aria-label="海上捕魚任務">
    <div class="canvas-host"></div>
    <div class="fishing-source" hidden></div><div class="fishing-goal" hidden></div><div class="fishing-goal" hidden></div>
    <header class="masthead"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div></header>
    <div class="controls"><button class="home" aria-label="回到選關">⌂</button>${audioButtonsMarkup}<button class="restart" aria-label="重新開始海上捕魚">↻</button></div>
    <div class="house-caption voice-caption">${voiceButtonMarkup}<div class="voice-copy"><span class="house-instruction"></span></div></div>
    <div class="mission-badge"><span class="badge-icon"></span><div><span class="eyebrow">海上捕魚</span><strong id="vehicle-name"></strong></div></div>
    <div class="mission-steps" aria-label="${fishingNames.join('、')}">${
    fishingIcons.map((svg, i) => `<span data-step="${i}" aria-label="${fishingNames[i]}">${svg}</span>`).join('')
  }</div>
    <div class="progress" role="progressbar" aria-label="海上捕魚任務進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
    <div class="finish-actions" hidden><button class="finish-restart">↻ 再玩一次</button><button class="finish-home">⌂ 回到選關</button></div>
    <div class="loading" role="status">漁港準備中…</div>
  </main>${
    dev
      ? `<aside class="dev-panel"><div class="dev-heading">開發工具 · 海上捕魚</div>
    ${field('stage', '直達階段', Object.fromEntries(stages.map((p) => [p, names[p]])))}
    <button class="reset-stage">重設目前階段</button>
    ${field('layout', '起步端', { 0: '左側', 1: '右側' })}
    ${field('pair', '魚種', { 0: '長尾與圓身', 1: '長尾與條紋', 2: '圓身與條紋' })}
    ${field('firstFish', '先釣', { 0: '入口側', 1: '出口側' })}
    ${field('school', '魚群', { 0: '遠側', 1: '近側' })}
    <dl class="telemetry"><div><dt>目前階段</dt><dd id="phase"></dd></div><div><dt>動作</dt><dd id="action"></dd></div></dl>
  </aside>`
      : ''
  }`;
}

import { fishingArt } from './fishing-art.ts';
import { farmArt } from './farm-art.ts';
import { audioButtonsMarkup } from './audio-buttons.ts';
import { isCompleted } from './progress.ts';
import type { MissionId } from './progress.ts';
import type { OfflineGame } from './pwa.ts';
import type { UpdateStatus } from './pwa-updates.ts';
import { trafficArt } from './traffic-art.ts';
import { policeArt } from './police-art.ts';
import { fireArt } from './fire-art.ts';
import { portArt } from './port-art.ts';
import { mountainArt } from './mountain-art.ts';
import { sanitationArt } from './sanitation-art.ts';
import { railArt } from './rail-art.ts';
import { transferArt } from './transfer-art.ts';
import { roadArt, houseArt } from './construction-art.ts';

const missions = [
  { id: 'road-repair', title: '修馬路', detail: '挖除、載走、補平，修好破損的馬路。', vehicles: '挖土機 · 清運車 · 運料車 · 壓路機', art: roadArt },
  { id: 'house-build', title: '蓋房子', detail: '一層、再一層，一起蓋好兩層小樓。', vehicles: '砂石車 · 水泥車 · 平板車 · 吊車', art: houseArt },
  { id: 'fire-rescue', title: '消防隊救火', detail: '澆熄火苗，接居民和小貓平安下來。', vehicles: '消防車 · 雲梯車 · 救護車', art: fireArt },
  { id: 'traffic-rescue', title: '交通救援隊', detail: '拖走小車、刷乾淨，讓道路恢復通車。', vehicles: '警車 · 拖吊車 · 清掃車 · 救護車', art: trafficArt },
  { id: 'police-patrol', title: '小小警察隊', detail: '臨檢查驗、重機警戒，一起完成接送。', vehicles: '巡邏警車 · 警用重機 · 偵防車', art: policeArt },
  { id: 'port-cargo', title: '碼頭搬貨', detail: '卸船進城、裝船出發，合作送物資。', vehicles: '貨船 · 吊車 · 堆高機 · 平板車', art: portArt },
  { id: 'mountain-clearance', title: '山路搶通', detail: '推開土石、裝車運走，一起讓山路通車。', vehicles: '推土機 · 挖土機 · 鏟裝機 · 砂石車 · 清掃車', art: mountainArt },
  { id: 'passenger-transfer', title: '乘客轉運站', detail: '進站、開門，幫大家換車出發。', vehicles: '公車 · 計程車 · 校車 · 遊覽車', art: transferArt },
  { id: 'sanitation', title: '垃圾車清潔隊', detail: '升桶倒垃圾、載回收物，一起刷乾淨。', vehicles: '垃圾車 · 資源回收車 · 廚餘車 · 清掃車', art: sanitationArt },
  { id: 'rail-transfer', title: '列車轉乘', detail: '靠站、開門，幫大家換搭下一班列車。', vehicles: '高速鐵路 · 區間鐵路 · 捷運 · 輕軌', art: railArt },
  { id: 'farm-harvest', title: '農場收穫', detail: '收稻子、捲稻草，裝上兩台貨車運走。', vehicles: '收割機 · 貨車 · 曳引機 · 夾草機 · 平板車', art: farmArt },
  { id: 'sea-fishing', title: '海上捕魚', detail: '釣魚、拉網、收蟹籠，把四籃漁獲送回港。', vehicles: '釣魚小艇 · 漁船 · 捕蟹船 · 拖網船', art: fishingArt },
] satisfies { id: MissionId; title: string; detail: string; vehicles: string; art: string }[];

const musicPlayerEntry = `<button type="button" class="record-launch" aria-label="聽配樂" aria-haspopup="dialog">
  <svg aria-hidden="true" viewBox="0 0 24 24"><use href="#record-disc"/></svg><span>聽配樂</span>
</button>`;

function card({ id, title, detail, vehicles, art }: typeof missions[number]) {
  const done = isCompleted(id);
  const action = done
    ? '<path d="M4 10a8 8 0 1 0 2.4-4L4 8m0-5v5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
    : '<path d="M6 4Q6 2 8 3L20 10.6Q22 12 20 13.4L8 21Q6 22 6 20Z" fill="currentColor"/>';
  // The music library references this same illustration on its record sleeves.
  const illustration = art.replace('<svg ', `<svg id="record-art-${id}" `);
  return `<button type="button" class="mission-card ${id}" data-mission="${id}" aria-label="${title}" aria-describedby="about-${id}">
    <span class="card-art">${illustration}${done ? '<span class="completed-mark" aria-hidden="true">✓</span>' : ''}</span>
    <span class="card-title">${title}<span class="card-go" aria-hidden="true"><svg viewBox="0 0 24 24">${action}</svg></span></span>
    <span hidden id="about-${id}">${done ? '已完成，再玩一次。' : ''}${detail}${vehicles}</span>
  </button>`;
}

function showOfflineStatus(menu: HTMLElement, game: OfflineGame, signal: AbortSignal) {
  const offline = menu.querySelector<HTMLElement>('.offline-status')!;
  const cards = menu.querySelector<HTMLElement>('.mission-cards')!;
  const audio = menu.querySelector<HTMLElement>('.menu-audio')!;
  let update: UpdateStatus | undefined;
  let status = 'preparing';
  function render() {
    offline.dataset.state = update ?? status;
    offline.toggleAttribute('data-update', !!update);
    cards.inert = audio.inert = update === 'updating';
    if (update === 'updating') {
      offline.textContent = '更新中…';
    } else if (update) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'update-game';
      action.textContent = update === 'available' ? '立即更新' : '重試更新';
      action.addEventListener('click', () => {
        const menuHash = location.hash;
        game.updates.apply(() => {
          if (!signal.aborted && location.hash === menuHash) location.reload();
        });
      }, { signal });
      const label = update === 'blocked' ? '請關閉其他遊戲分頁' : update === 'error' ? '更新失敗' : '有新版本！';
      offline.replaceChildren(label, action);
    } else if (status === 'failed') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '重試離線下載';
      retry.addEventListener('click', game.retry, { once: true, signal });
      offline.replaceChildren(retry);
    } else {
      offline.textContent = status === 'ready' ? '全關可離線玩' : '準備離線遊玩…';
    }
  }
  game.updates.observe(next => { update = next; render(); }, signal);
  game.observe(next => { status = next; if (!update) render(); }, signal);
}

export function mountMenu(app: HTMLElement, enter: (id: MissionId, scrollTop: number) => void,
  previous?: MissionId, scrollTop = 0, offlineGame?: OfflineGame) {
  app.innerHTML = `<main class="town-menu" aria-label="關卡選擇">
    <header class="menu-brand">
      <img src="/icons/icon-192.png" width="192" height="192" alt="" draggable="false">
      <div class="menu-intro">
        <h1><span>小小</span>城市隊</h1>
        <p><span class="menu-greeting">今天想幫什麼忙？</span><span class="offline-status" role="status"></span></p>
      </div>
      <div class="controls menu-audio">${musicPlayerEntry}${audioButtonsMarkup}</div>
    </header>
    <div class="mission-cards">${missions.map(card).join('')}</div>
  </main>`;
  const events = new AbortController();
  const menu = app.firstElementChild as HTMLElement;
  if (offlineGame) showOfflineStatus(menu, offlineGame, events.signal);
  for (const button of app.querySelectorAll<HTMLButtonElement>('[data-mission]')) {
    const id = button.dataset.mission as MissionId;
    button.addEventListener('click', () => enter(id, menu.scrollTop), { signal: events.signal });
    if (id === previous) {
      menu.scrollTop = scrollTop;
      // A rotation or a direct mission link can put the card outside the saved viewport.
      button.scrollIntoView({ block: 'nearest' });
      button.focus({ preventScroll: true });
      button.classList.add('just-played');
    }
  }
  return () => events.abort();
}

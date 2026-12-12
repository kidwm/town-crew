import { fishingArt } from './fishing-art.ts';
import { farmArt } from './farm-art.ts';
import { audioButtonsMarkup } from './audio-buttons.ts';
import { isCompleted } from './progress.ts';
import type { MissionId } from './progress.ts';
import { trafficArt } from './traffic-art.ts';
import { policeArt } from './police-art.ts';
import { fireArt } from './fire-art.ts';
import { portArt } from './port-art.ts';
import { mountainArt } from './mountain-art.ts';
import { sanitationArt } from './sanitation-art.ts';
import { railArt } from './rail-art.ts';
import { transferArt } from './transfer-art.ts';

const roadArt = `<svg viewBox="0 0 560 330" aria-hidden="true"><rect width="560" height="330" fill="#dbeacc"/><path d="M0 230L560 160V270L0 340Z" fill="#879997"/><path d="M0 281L560 209" stroke="#fff3cf" stroke-width="5" stroke-dasharray="30 24"/><path d="M0 220L560 150M0 340L560 270" stroke="#f9f2d9" stroke-width="12"/><g fill="#87b58b"><circle cx="68" cy="111" r="46"/><circle cx="493" cy="85" r="39"/></g><path d="M68 149v42M493 121v36" stroke="#9b8762" stroke-width="12"/><path d="M368 75l64-15 48 24v70l-64 14-48-24Z" fill="#e5cb99"/><path d="M357 75l64-34 70 40-66 15Z" fill="#d59b77"/><path d="M429 110l22-4v27l-22 4Z" fill="#8db5b5"/><g transform="translate(110 138)"><rect x="0" y="90" width="154" height="38" rx="19" fill="#49645f"/><g fill="#9bad92"><circle cx="23" cy="109" r="11"/><circle cx="57" cy="109" r="11"/><circle cx="91" cy="109" r="11"/><circle cx="126" cy="109" r="11"/></g><path d="M11 43h126v48H11Z" fill="#e5b04d"/><path d="M15 0h62v68H15Z" fill="#f4c967"/><path d="M25 12h40v32H25Z" fill="#afdad6"/><path d="M8-5h77v12H8Z" fill="#ffe1a0"/><path d="M107 65L150-69L232-6L252 70" fill="none" stroke="#c6933f" stroke-width="19" stroke-linejoin="round"/><path d="M107 65L150-69L232-6L252 70" fill="none" stroke="#f3c05c" stroke-width="12"/><g fill="#61786a"><circle cx="150" cy="-69" r="12"/><circle cx="232" cy="-6" r="10"/></g><path d="M237 66l36-5 12 29-39 8Z" fill="#dda147"/></g><g fill="#59696e" stroke="#98a29b" stroke-width="3"><path d="M378 246l18-8 28 5 5 10-29 7Z"/><path d="M425 258l14-7 24 2 7 8-25 6Z"/></g><g transform="translate(480 234)"><path d="M0 40L12 1h7l13 39Z" fill="#e6a06a"/><path d="M7 21h18l3 9H4Z" fill="#fff3d4"/><ellipse cx="15.5" cy="2" rx="3.5" ry="2" fill="#8d6852"/><path d="M-5 42h42" stroke="#f1e6c7" stroke-width="6"/></g></svg>`;
const houseArt = `<svg viewBox="0 0 560 330" aria-hidden="true"><rect width="560" height="330" fill="#d7e9e6"/><path d="M0 224Q180 166 560 219V330H0Z" fill="#bad4ad"/><path d="M0 293L560 253v77H0Z" fill="#e7d5b1"/><path d="M269 118l97-25 99 42v145l-99 21-97-40Z" fill="#f1dbb1"/><path d="M366 94l99 41v145l-99 21Z" fill="#e0bd92"/><path d="M267 190l101 38 99-24v10l-99 24-101-38Z" fill="#fff2d0"/><path d="M253 120l99-82 127 97-112 29Z" fill="#d38268"/><path d="M253 120l99-82 15 126Z" fill="#e99e7c"/><g fill="#8ab4b5" stroke="#fff4d7" stroke-width="7"><path d="M290 143l31 12v33l-31-12Z"/><path d="M385 160l31-7v32l-31 7Z"/><path d="M385 235l31-7v32l-31 7Z"/></g><path d="M293 223l30 12v47l-30-12Z" fill="#9fbaaa"/><circle cx="315" cy="257" r="3" fill="#fff2cd"/><g transform="translate(61 210)"><rect width="136" height="43" rx="6" fill="#dfad51"/><path d="M0-36h43v42H0Z" fill="#f5cb76"/><path d="M7-27h27v22H7Z" fill="#abd6d3"/><path d="M66 4L99-139L161-190" fill="none" stroke="#e7b24f" stroke-width="17"/><path d="M76-29L100-139L155-184" fill="none" stroke="#ffe0a0" stroke-width="5"/><path d="M161-190v86" stroke="#5c7168" stroke-width="3"/><path d="M155-108q0 17 12 4" fill="none" stroke="#5c7168" stroke-width="5"/><g fill="#47605e"><circle cx="25" cy="45" r="18"/><circle cx="109" cy="45" r="18"/></g><g fill="#a9bdb0"><circle cx="25" cy="45" r="8"/><circle cx="109" cy="45" r="8"/></g></g><g transform="translate(211 114)"><path d="M-23 0l23-15 24 15" fill="none" stroke="#6d8172" stroke-width="3"/><path d="M-29 0h58v43h-58Z" fill="#f3dcb2"/><path d="M-11 11h22v23h-22Z" fill="#9abdb9"/></g><path d="M493 211v48" stroke="#a38962" stroke-width="10"/><circle cx="493" cy="194" r="29" fill="#88b295"/></svg>`;

const musicPlayerEntry = `<button type="button" class="record-launch" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#record-disc"/></svg>聽配樂</button>`;

export function mountMenu(app: HTMLElement, enter: (id: MissionId) => void) {
  const missions = [
    { id: 'road-repair' as const, title: '修馬路', detail: '挖除、載走、補平，修好破損的馬路。', vehicles: '挖土機 · 清運車 · 運料車 · 壓路機', art: roadArt, number: '01' },
    { id: 'house-build' as const, title: '蓋房子', detail: '一層、再一層，一起蓋好兩層小樓。', vehicles: '砂石車 · 水泥車 · 平板車 · 吊車', art: houseArt, number: '02' },
    { id: 'fire-rescue' as const, title: '消防隊救火', detail: '澆熄火苗，接居民和小貓平安下來。', vehicles: '消防車 · 雲梯車 · 救護車', art: fireArt, number: '03' },
    { id: 'traffic-rescue' as const, title: '交通救援隊', detail: '拖走小車、刷乾淨，讓道路恢復通車。', vehicles: '警車 · 拖吊車 · 清掃車 · 救護車', art: trafficArt, number: '04' },
    { id: 'police-patrol' as const, title: '小小警察隊', detail: '臨檢查驗、重機警戒，一起完成接送。', vehicles: '巡邏警車 · 警用重機 · 偵防車', art: policeArt, number: '05' },
    { id: 'port-cargo' as const, title: '碼頭搬貨', detail: '卸船進城、裝船出發，合作送物資。', vehicles: '貨船 · 吊車 · 堆高機 · 平板車', art: portArt, number: '06' },
    { id: 'mountain-clearance' as const, title: '山路搶通', detail: '推開土石、裝車運走，一起讓山路通車。', vehicles: '推土機 · 挖土機 · 鏟裝機 · 砂石車 · 清掃車', art: mountainArt, number: '07' },
    { id: 'passenger-transfer' as const, title: '乘客轉運站', detail: '進站、開門，幫大家換車出發。', vehicles: '公車 · 計程車 · 校車 · 遊覽車', art: transferArt, number: '08' },
    { id: 'sanitation' as const, title: '垃圾車清潔隊', detail: '升桶倒垃圾、載回收物，一起刷乾淨。', vehicles: '垃圾車 · 資源回收車 · 廚餘車 · 清掃車', art: sanitationArt, number: '09' },
    { id: 'rail-transfer' as const, title: '列車轉乘', detail: '靠站、開門，幫大家換搭下一班列車。', vehicles: '高速鐵路 · 區間鐵路 · 捷運 · 輕軌', art: railArt, number: '10' },
    { id: 'farm-harvest' as const, title: '農場收穫', detail: '收稻子、捲稻草，裝上兩台貨車運走。', vehicles: '收割機 · 貨車 · 曳引機 · 夾草機 · 平板車', art: farmArt, number: '11' },
    { id: 'sea-fishing' as const, title: '海上捕魚', detail: '釣魚、拉網、收蟹籠，把四籃漁獲送回港。', vehicles: '釣魚小艇 · 漁船 · 捕蟹船 · 拖網船', art: fishingArt, number: '12' },
  ];
  app.innerHTML = `<main class="town-menu" aria-label="關卡選擇"><header class="menu-brand"><span class="brand-symbol" aria-hidden="true">▰</span><div><strong>小小城市隊</strong><span>TOWN CREW</span></div><div class="controls menu-audio">${musicPlayerEntry}${audioButtonsMarkup}</div></header><div class="menu-intro"><p>小小幫手，準備出發</p><h1>今天，想幫什麼忙？</h1></div><div class="mission-cards">${missions.map(m => `<button class="mission-card ${m.id}" data-mission="${m.id}" aria-label="${m.title}"><span class="card-art">${m.art.replace('<svg ', `<svg id="record-art-${m.id}" `)}<span class="card-number">${m.number}</span>${isCompleted(m.id) ? '<span class="completed-mark" aria-label="已完成">✓</span>' : ''}</span><span class="card-copy"><span class="card-title">${m.title}<span class="card-go" aria-hidden="true">→</span></span><span class="card-description">${m.detail}</span><span class="card-vehicles">${m.vehicles}</span><span class="card-play">${isCompleted(m.id) ? '再玩一次' : '一起出發'} <span aria-hidden="true">↗</span></span></span></button>`).join('')}</div><p class="menu-footer">慢慢來，一起把小鎮變得更好。</p></main>`;
  const events = new AbortController();
  app.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach(button => button.addEventListener('click', () => enter(button.dataset.mission as MissionId), { signal: events.signal }));
  return () => events.abort();
}

import { musicTitles, type Tune } from '../runtime/music-catalog.ts';
import type { MissionId } from './progress.ts';

export const trackInfo = {
  'eine-kleine-nachtmusik': { composer: '莫札特', scene: '選關畫面', artwork: 'menu', seconds: 33 },
  'clock-andante': { composer: '海頓', scene: '修馬路 · 施工', artwork: 'road-repair', seconds: 23 },
  'alla-turca': { composer: '莫札特', scene: '修馬路 · 完工通車', artwork: 'road-repair', seconds: 18 },
  'traumerei': { composer: '舒曼', scene: '蓋房子 · 施工', artwork: 'house-build', seconds: 86 },
  'canon-in-d': { composer: '帕海貝爾', scene: '蓋房子 · 搬進新家', artwork: 'house-build', seconds: 40 },
  'william-tell-finale': { composer: '羅西尼', scene: '消防隊 · 出勤救援', artwork: 'fire-rescue', seconds: 18 },
  'ode-to-joy': { composer: '貝多芬', scene: '消防隊 · 平安獲救', artwork: 'fire-rescue', seconds: 42 },
  'marche-militaire': { composer: '舒伯特', scene: '交通救援隊 · 出勤', artwork: 'traffic-rescue', seconds: 36 },
  'la-rejouissance': { composer: '韓德爾', scene: '交通救援隊 · 恢復通車', artwork: 'traffic-rescue', seconds: 43 },
  'minuet-in-g': { composer: '佩措爾德', scene: '小小警察隊 · 巡邏', artwork: 'police-patrol', seconds: 58 },
  'flight-of-the-bumblebee': { composer: '林姆斯基－高沙可夫', scene: '小小警察隊 · 查獲與押送上車', artwork: 'police-patrol', seconds: 55 },
  'anvil-chorus': { composer: '威爾第', scene: '碼頭搬貨 · 裝卸', artwork: 'port-cargo', seconds: 37 },
  'alla-hornpipe': { composer: '韓德爾', scene: '碼頭搬貨 · 貨船離岸', artwork: 'port-cargo', seconds: 34 },
  'royal-march-of-the-lion': { composer: '聖桑', scene: '山路搶通 · 清障', artwork: 'mountain-clearance', seconds: 34 },
  'shepherds-song': { composer: '貝多芬', scene: '山路搶通 · 道路開放', artwork: 'mountain-clearance', seconds: 32 },
  'minute-waltz': { composer: '蕭邦', scene: '乘客轉運站 · 接客', artwork: 'passenger-transfer', seconds: 39 },
  'twinkle-variations': { composer: '莫札特', scene: '乘客轉運站 · 末班車離站', artwork: 'passenger-transfer', seconds: 37 },
  'fur-elise': { composer: '貝多芬', scene: '垃圾車清潔隊 · 出勤', artwork: 'sanitation', seconds: 26 },
  'maidens-prayer': { composer: '巴達捷芙斯卡', scene: '垃圾車清潔隊 · 交班後', artwork: 'sanitation', seconds: 23 },
  'bahn-frei': { composer: '愛德華・史特勞斯', scene: '列車轉乘 · 接送', artwork: 'rail-transfer', seconds: 17 },
  'figaro-overture': { composer: '莫札特', scene: '列車轉乘 · 末班列車離站', artwork: 'rail-transfer', seconds: 13 },
  'happy-farmer': { composer: '舒曼', scene: '農場收穫 · 收割水稻', artwork: 'farm-harvest', seconds: 48 },
  'country-dance': { composer: '貝多芬', scene: '農場收穫 · 稻穀貨車出發', artwork: 'farm-harvest', seconds: 40 },
  'die-forelle': { composer: '舒伯特', scene: '海上捕魚 · 出海作業', artwork: 'sea-fishing', seconds: 30 },
  barcarolle: { composer: '奧芬巴哈', scene: '海上捕魚 · 滿載返港', artwork: 'sea-fishing', seconds: 34 },
} satisfies Record<Tune, { composer: string; scene: string; artwork: MissionId | 'menu'; seconds: number }>;

export const tunes = Object.keys(musicTitles) as Tune[];

export type RepeatMode = 'off' | 'all' | 'one';

function shuffled(items: Tune[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function createPlaylist(initial: Tune) {
  let order = tunes.slice(), index = order.indexOf(initial), shuffle = false;
  function select(tune: Tune) {
    order = shuffle ? [tune, ...shuffled(tunes.filter(item => item !== tune))] : tunes.slice();
    index = order.indexOf(tune);
  }
  return {
    current: () => order[index],
    select,
    setShuffle(value: boolean) { shuffle = value; select(order[index]); },
    previous() { index = Math.max(0, index - 1); return order[index]; },
    next(repeat: RepeatMode, automatic: boolean) {
      if (automatic && repeat === 'one') return order[index];
      if (index + 1 < order.length) return order[++index];
      if (automatic && repeat === 'off') return;
      if (shuffle) {
        const last = order[index];
        order = shuffled(tunes.slice());
        if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      }
      index = 0;
      return order[index];
    },
  };
}

import type { MissionId } from '../app/progress.ts';

export const musicTitles = {
  'eine-kleine-nachtmusik': '小夜曲',
  'clock-andante': '時鐘交響曲・行板',
  'alla-turca': '土耳其進行曲',
  traumerei: '夢幻曲',
  'canon-in-d': 'D 大調卡農',
  'william-tell-finale': '威廉・泰爾序曲・終段',
  'ode-to-joy': '快樂頌',
  'marche-militaire': '軍隊進行曲',
  'la-rejouissance': '歡慶',
  'pizzicato-polka': '撥弦波卡',
  'flight-of-the-bumblebee': '大黃蜂的飛行',
  'anvil-chorus': '鐵砧合唱',
  barcarolle: '船歌',
  'morning-mood': '晨景',
  'shepherds-song': '牧人之歌',
  'minuet-in-g': 'G 大調小步舞曲',
  'twinkle-variations': '小星星變奏曲',
  'fur-elise': '給愛麗絲',
  'maidens-prayer': '少女的祈禱',
  'bahn-frei': '讓路！快速波卡',
  'figaro-overture': '費加洛婚禮序曲',
} as const;

export type Tune = keyof typeof musicTitles;
export const openingMusic = {
  menu: 'eine-kleine-nachtmusik',
  'road-repair': 'clock-andante',
  'house-build': 'traumerei',
  'fire-rescue': 'william-tell-finale',
  'traffic-rescue': 'marche-militaire',
  'police-patrol': 'pizzicato-polka',
  'port-cargo': 'anvil-chorus',
  'mountain-clearance': 'morning-mood',
  'passenger-transfer': 'minuet-in-g',
  sanitation: 'fur-elise',
  'rail-transfer': 'bahn-frei',
} as const satisfies Record<MissionId | 'menu', Tune>;

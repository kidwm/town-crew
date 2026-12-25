import type { VoicePlan } from '../../../runtime/voice-script.ts';
import type { FishingState, Stage } from './fishing.ts';

const lines = {
  parked: '停好了！',
  intro: '一起幫漁夫，把魚和螃蟹帶回港吧！',
  sail: '把釣魚小艇拖到發亮的地方。',
  cast: '想先釣哪一條？把浮標拖過去，停一下。',
  reel: '往上拉釣竿！',
  again: '把浮標拖到另一條魚旁邊，停一下。',
  choose: '選一群魚，把漁船拖到旁邊發亮的地方。',
  lower: '把方方的網往下拉，放進水裡。',
  lift: '把網往上拉！',
  reef: '把捕蟹船拖到發亮的地方。',
  pot: '把蟹籠拖到螃蟹旁邊，停一下。',
  pull: '往上拉浮球，把蟹籠拉起來！',
  set: '把船尾的網袋拖到海裡。',
  tow: '沿著箭頭拖動拖網船，帶著網往前走。',
  haul: '把鼓鼓的網袋拖回船尾。',
  dock: '把拖網船拖到岸邊發亮的地方。',
  fish: '釣到魚了！',
  net: '好大一網魚！',
  crab: '螃蟹進籃子了！',
  complete: '四籃都送到了，謝謝你！',
} as const;
type Id = keyof typeof lines;
const cues = {
  intro: [], sail: ['sail'], cast: ['cast'], bite: [], reel: ['reel'], land: [],
  again: ['again'], 'bite-last': [], 'reel-last': ['reel'], 'land-last': [],
  'skiff-home': [], 'skiff-unload': [], 'skiff-out': [],
  'net-in': [], choose: ['choose'], unfold: [], lower: ['lower'], gather: [], lift: ['lift'], tip: [],
  'net-home': [], 'net-unload': [], 'net-out': [],
  'crab-in': [], reef: ['reef'], pot: ['pot'], crawl: [], pull: ['pull'], empty: [],
  'crab-home': [], 'crab-unload': [], 'crab-out': [],
  'trawl-in': [], set: ['set'], tow: ['tow'], haul: ['haul'], hoist: [], turn: [],
  dock: ['dock'], unload: [], complete: ['complete'],
} as const satisfies Record<Stage, readonly Id[]>;
export const voicePlan: VoicePlan<FishingState, Id> = {
  mission: 'sea-fishing', lines, cues,
  events: { introduction: 'intro', moored: 'parked', fishLanded: 'fish', netEmptied: 'net', crabsLanded: 'crab' },
  initial: s => s.phase === 'intro',
  interacting: s => s.action === 'dragging',
  instruction: s => s.action === 'auto' ? undefined : cues[s.phase][0],
  feedback(a, b) {
    if (a.phase === b.phase) return;
    if (['sail', 'choose', 'reef', 'dock'].includes(a.phase)) return 'parked';
    if (a.phase === 'land' || a.phase === 'land-last') return 'fish';
    if (a.phase === 'tip' || a.phase === 'hoist') return 'net';
    if (a.phase === 'empty') return 'crab';
  },
};

import type { VoicePlan } from '../../../runtime/voice-script.ts';
import { currentVehicle, type SanitationState, type Stage } from './sanitation.ts';
export const lines = {
  intro: '清潔隊出動！一起收好垃圾、回收物和廚餘，把街道刷乾淨。',
  garbage: '把垃圾車拖到發亮的停車位。', recycle: '把資源回收車拖到發亮的停車位。',
  food: '把廚餘車拖到發亮的停車位。', exit: '沿著箭頭，把車子拖出去，平安出發。',
  bags: '任選一袋垃圾，拖進車尾的投入口。',
  recycling: '任選一個回收物，拖進資源回收車的車斗。',
  'bin-dock': '把帶輪子的垃圾桶，拖到車尾的掛架。',
  'food-dock': '把有食物圖案的廚餘桶，拖到車側的掛架。',
  lift: '往上拖垃圾桶，升到頂，就會自動倒進去。',
  'food-lift': '往上拖廚餘桶，升到頂，就會自動倒進去。',
  sweep: '沿著箭頭拖清掃車，把街道刷乾淨。',
  parked: '停好了！', loaded: '收好了！', hooked: '掛好了！', clean: '街道刷乾淨了！',
  complete: '街道乾淨了！謝謝你，一起照顧我們的小鎮。',
} as const;
type Id = keyof typeof lines;
const cues = {
  intro: [], 'garbage-arrival': ['garbage'], bags: ['bags'], 'bag-loading': [], compact: [], 'bin-dock': ['bin-dock'],
  'bin-lock': [], 'bin-lift': ['lift'], 'bin-tip': [], 'garbage-exit': ['exit'], 'garbage-departure': [],
  'recycle-entrance': [], 'recycle-arrival': ['recycle'], recycling: ['recycling'], 'recycle-loading': [], 'recycle-stow': [],
  'recycle-exit': ['exit'], 'recycle-departure': [], 'food-entrance': [], 'food-arrival': ['food'], 'food-dock': ['food-dock'],
  'food-lock': [], 'food-lift': ['food-lift'], 'food-tip': [], 'food-exit': ['exit'], 'food-departure': [],
  'sweeper-entrance': [], sweep: ['sweep'], 'sweeper-departure': [], celebrate: [], complete: ['complete'],
} as const satisfies Record<Stage, readonly Id[]>;
export const voicePlan: VoicePlan<SanitationState, Id> = {
  mission: 'sanitation', lines, cues,
  events: { introduction: 'intro', vehicleParked: 'parked', collectedOrEmptied: 'loaded', binHooked: 'hooked', streetSwept: 'clean' },
  initial: s => s.phase === 'intro', interacting: s => s.action === 'dragging',
  instruction(s) {
    if (s.phase === 'complete') return 'complete';
    if (s.action === 'auto') return;
    if (s.phase.endsWith('-arrival')) { const v = currentVehicle(s); return v === 'sweeper' ? 'sweep' : v; }
    return cues[s.phase][0];
  },
  feedback(a, b) {
    if (b.bags.length + b.recycled.length > a.bags.length + a.recycled.length || !a.binEmpty && b.binEmpty || !a.foodEmpty && b.foodEmpty) return 'loaded';
    if (a.phase === b.phase) return;
    if (a.phase.endsWith('-arrival')) return 'parked';
    if (a.phase === 'bin-lock' || a.phase === 'food-lock') return 'hooked';
    if (a.phase === 'sweep' && b.phase === 'sweeper-departure') return 'clean';
  },
};

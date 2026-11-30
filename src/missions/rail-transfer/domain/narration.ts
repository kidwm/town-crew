import type { VoicePlan } from '../../../runtime/voice-script.ts';
import { pair, isOrigin, type RailState, type Stage } from './rail.ts';
export const lines = {
  intro: '高鐵、區間車、捷運和輕軌，一起接送乘客！',
  choose: '兩班列車都可以，拖一班先靠站。', next: '換另一班列車靠站吧。',
  'high-speed': '把高鐵拖到發亮的停車位。', regional: '把區間車拖到發亮的停車位。',
  metro: '把捷運拖到發亮的停車位。', tram: '把輕軌拖到發亮的停車位。',
  door: '沿著箭頭，拉開車門。', exit: '沿著箭頭，把列車拖出去，平安出發。',
  parked: '停好了！', opened: '門打開了！', boarded: '大家坐好了！',
  complete: '每一位乘客都搭上車了！謝謝你，小小幫手。',
} as const;
type Id = keyof typeof lines;
const cues = {
  intro: [], entrance: [], choose: ['choose', 'next'], approach: ['high-speed', 'regional', 'metro', 'tram'],
  door: ['door'], passengers: [], closing: [], exit: ['exit'], departure: [], celebrate: [], complete: ['complete'],
} as const satisfies Record<Stage, readonly Id[]>;
export const voicePlan: VoicePlan<RailState, Id> = {
  mission: 'rail-transfer', lines, cues,
  events: { introduction: 'intro', trainParked: 'parked', doorOpened: 'opened', destinationPassengersSeated: 'boarded' },
  initial: s => s.phase === 'intro', interacting: s => s.action === 'dragging',
  instruction(s) {
    if (s.phase === 'complete') return 'complete';
    if (s.action === 'auto') return;
    if (s.phase === 'choose') return pair(s).filter(t => !s.order.includes(t)).length === 2 ? 'choose' : 'next';
    if (s.phase === 'approach') return s.selected ?? undefined;
    return cues[s.phase][0];
  },
  feedback(a, b) {
    if (a.phase === b.phase) return;
    if (a.phase === 'approach' && b.phase === 'door') return 'parked';
    if (a.phase === 'door' && b.phase === 'passengers') return 'opened';
    if (a.phase === 'passengers' && b.phase === 'closing' && a.selected && !isOrigin(a, a.selected)) return 'boarded';
  },
};

import { voicePlan as fishing } from '../src/missions/sea-fishing/domain/narration.ts';
import { voicePlan as farm } from '../src/missions/farm-harvest/domain/narration.ts';
import { fireLines, fireVoiceSource } from '../src/missions/fire-rescue/domain/narration.ts';
import { voiceSource } from '../src/runtime/voice-script.ts';
import { voicePlan as road } from '../src/missions/road-repair/domain/narration.ts';
import { voicePlan as house } from '../src/missions/house-build/domain/narration.ts';
import { voicePlan as traffic } from '../src/missions/traffic-rescue/domain/narration.ts';
import { voicePlan as port } from '../src/missions/port-cargo/domain/narration.ts';
import { voicePlan as mountain } from '../src/missions/mountain-clearance/domain/narration.ts';
import { voicePlan as transit } from '../src/missions/passenger-transfer/domain/narration.ts';
import { voicePlan as police } from '../src/missions/police-patrol/domain/narration.ts';
import { voicePlan as rail } from '../src/missions/rail-transfer/domain/narration.ts';
import { voicePlan as sanitation } from '../src/missions/sanitation/domain/narration.ts';

export const voiceRegistry = [
  { mission: 'fire-rescue', lines: fireLines, source: fireVoiceSource },
  ...[road, house, traffic, port, mountain, transit, police, rail, sanitation, farm, fishing].map(plan => ({
    mission: plan.mission, lines: plan.lines, source: id => voiceSource(plan, id),
  })),
].map(item => ({ ...item, manifestPath: `src/missions/${item.mission}/voice-assets.json` }));

// Authoring and strict checks always see the full script. New fishing lines cannot opt in.
const fishingPending = new Set([
  'intro', 'sail', 'cast', 'reel', 'again', 'choose', 'lower', 'lift', 'reef', 'pot',
  'pull', 'set', 'tow', 'haul', 'dock', 'fish', 'net', 'crab', 'complete',
]);
export function releaseVoiceLines(entry, manifest) {
  if (!manifest.pending?.length || !['farm-harvest', 'sea-fishing'].includes(entry.mission)) return entry.lines;
  const lines = { ...entry.lines };
  for (const id of manifest.pending) {
    if (entry.mission === 'sea-fishing' && !fishingPending.has(id)) continue;
    if (!Object.hasOwn(manifest.clips, id)) delete lines[id];
  }
  return lines;
}

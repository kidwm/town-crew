import type { Tune } from '../music-catalog.ts';
import type { Phrase, ScoreNote } from '../midi-score.ts';

type Lead = 'wood' | 'bell' | 'piano' | 'strings' | 'horn';
export type RenderedNote = ScoreNote & { instrument: Lead; repeat: number; short: boolean };
export interface Arrangement {
  duration: number;
  live: (ScoreNote & { instrument: Lead })[];
  rendered: RenderedNote[];
}
export const sampleRate = 48000;

const instruments: Record<Tune, Lead> = {
  'eine-kleine-nachtmusik': 'strings', 'clock-andante': 'wood', traumerei: 'piano', 'canon-in-d': 'piano',
  'william-tell-finale': 'strings', 'ode-to-joy': 'horn', 'marche-militaire': 'horn', 'minuet-in-g': 'wood',
  'flight-of-the-bumblebee': 'strings', 'anvil-chorus': 'horn', barcarolle: 'strings', 'royal-march-of-the-lion': 'strings',
  'la-rejouissance': 'horn', 'shepherds-song': 'strings',
  'alla-turca': 'piano', 'twinkle-variations': 'piano', 'figaro-overture': 'strings',
  'happy-farmer': 'piano', 'country-dance': 'strings',
  'die-forelle': 'piano', 'alla-hornpipe': 'strings',
  'minute-waltz': 'piano', 'fur-elise': 'bell', 'maidens-prayer': 'bell', 'bahn-frei': 'wood',
};

// General MIDI patches used in the arrangements; other lead notes use the tune's default.
const patches: Partial<Record<number, Lead>> = {
  0: 'piano', 10: 'bell', 11: 'bell', 12: 'wood', 48: 'strings', 60: 'horn',
};

export function arrange(tune: Tune, score: Phrase[]): Arrangement[] {
  // Work on the full melody so marker boundaries do not change the waltz articulation.
  const onsets: { note: ScoreNote; at: number }[] = [];
  let elapsed = 0;
  for (const phrase of score) {
    for (const note of phrase.notes) {
      if (tune === 'minute-waltz' && note.channel === 0) onsets.push({ note, at: elapsed + note.at });
    }
    elapsed += phrase.duration;
  }
  onsets.sort((a, b) => a.at - b.at);
  const shortNotes = new Set<ScoreNote>();
  onsets.forEach(({ note, at }, i) => {
    const gap = (onsets[i + 1]?.at ?? elapsed + onsets[0].at) - at;
    if (gap > 0 && gap < 0.24 && note.length <= 0.22) shortNotes.add(note);
  });

  const strikes = new Map<number, { at: number; repeat: number }>();
  elapsed = 0;
  return score.map(phrase => {
    const result: Arrangement = { duration: phrase.duration, live: [], rendered: [] };
    for (const note of [...phrase.notes].sort((a, b) => a.at - b.at)) {
      const patch = note.program === undefined ? undefined : patches[note.program];
      const instrument = patch ?? instruments[tune];
      const pianoBass = note.program === 0 || (tune === 'traumerei' && note.program === undefined);
      if (note.bass && !pianoBass) {
        result.live.push({ ...note, instrument });
        continue;
      }
      let repeat = 0;
      if (instrument === 'piano') {
        const at = elapsed + note.at, last = strikes.get(note.pitch);
        if (last && at - last.at < 0.85) repeat = 1 + last.repeat % 3;
        strikes.set(note.pitch, { at, repeat });
      }
      result.rendered.push({ ...note, instrument, repeat, short: shortNotes.has(note) });
    }
    elapsed += phrase.duration;
    return result;
  });
}

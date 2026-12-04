import { parseMidi } from 'midi-file';

export interface ScoreNote { at: number; length: number; pitch: number; velocity: number; bass: boolean; channel: number; program?: number }
export interface Phrase { duration: number; notes: ScoreNote[] }

/** Game arrangements use a single tempo and a marker at each possible handoff. */
export function readScore(bytes: Uint8Array): Phrase[] {
  const midi = parseMidi(bytes);
  const ppq = midi.header.ticksPerBeat;
  if (!ppq) throw new Error('Expected metrical MIDI');
  let tempo = 500000, end = 0;
  const markers = new Set([0]), notes: ScoreNote[] = [];
  for (const track of midi.tracks) {
    const programs = new Map<number, number>();
    const held = new Map<number, { at: number; velocity: number; program?: number }>();
    let tick = 0;
    for (const event of track) {
      tick += event.deltaTime;
      if (event.type === 'setTempo') {
        if (tick !== 0 || !event.microsecondsPerBeat) throw new Error('Expected one starting tempo');
        tempo = event.microsecondsPerBeat;
      }
      if (event.type === 'programChange') programs.set(event.channel, event.programNumber);
      if (event.type === 'marker' && event.text === 'phrase') markers.add(tick);
      if (event.type !== 'noteOn' && event.type !== 'noteOff') continue;
      const key = event.channel * 128 + event.noteNumber;
      if (event.type === 'noteOn' && event.velocity > 0) {
        held.set(key, { at: tick, velocity: event.velocity / 127, program: programs.get(event.channel) });
      } else {
        const start = held.get(key);
        if (start && tick > start.at) notes.push({ ...start, length: tick - start.at, pitch: event.noteNumber, channel: event.channel, bass: event.channel === 1 });
        held.delete(key);
      }
    }
    end = Math.max(end, tick);
  }
  if (!end || !notes.length) throw new Error('Empty MIDI score');
  const seconds = tempo / (ppq * 1e6);
  const starts = [...markers].filter(tick => tick < end).sort((a, b) => a - b);
  return starts.map((start, i) => {
    const stop = starts[i + 1] ?? end;
    return {
      duration: (stop - start) * seconds,
      notes: notes.filter(n => n.at >= start && n.at < stop).map(n => ({
        ...n, at: (n.at - start) * seconds, length: Math.min(n.length, stop - n.at) * seconds,
      })),
    };
  });
}

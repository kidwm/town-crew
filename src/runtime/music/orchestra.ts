import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { sampleRate, type RenderedNote } from './arrangement.ts';

export async function createOrchestra(bytes: ArrayBuffer) {
  const synth = new SpessaSynthProcessor(sampleRate, { eventsEnabled: false });
  await synth.ready;
  synth.setSystemParameter('effectsEnabled', false);
  synth.setSystemParameter('autoAllocateVoices', true);
  synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(bytes), 'GeneralUser');

  // Match the audition levels against the original bass on the game's 0.12 music bus.
  const presets = [
    { family: 'strings', program: 48, gain: 1.70657 / 0.12 },
    { family: 'horn', program: 60, gain: 0.84621 / 0.12 },
    { family: 'wood', program: 12, gain: 1.05851 / 0.12 },
    { family: 'bell', program: 10, gain: 1.51468 / 0.12 },
  ] as const;
  const left = new Float32Array(128), right = new Float32Array(128);
  return (notes: RenderedNote[], output: Float32Array) => {
    for (const { family, program, gain } of presets) {
      const events = notes.filter(n => n.instrument === family).flatMap(n => [
        { frame: Math.round(n.at * sampleRate), pitch: n.pitch, velocity: Math.round(n.velocity * 127) },
        { frame: Math.round((n.at + n.length) * sampleRate), pitch: n.pitch, velocity: 0 },
      ]).sort((a, b) => a.frame - b.frame || a.velocity - b.velocity);
      if (!events.length) continue;
      synth.programChange(0, program);
      let cursor = 0;
      function advance(end: number) {
        while (cursor < end) {
          const count = Math.min(end - cursor, left.length);
          left.fill(0); right.fill(0);
          synth.process(left, right, 0, count);
          for (let i = 0; i < count; i++) output[cursor + i] += (left[i] + right[i]) * 0.5 * gain;
          cursor += count;
        }
      }
      for (const event of events) {
        advance(event.frame);
        if (event.velocity) synth.noteOn(0, event.pitch, event.velocity);
        else synth.noteOff(0, event.pitch);
      }
      advance(output.length);
      synth.stopAll(true);
    }
  };
}

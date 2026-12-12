import { createAudio } from '../../runtime/audio.ts';

const cues = {
  cut: [494, 587],
  seed: [659, 587, 494],
  rolled: [330, 262],
  grip: [392, 523],
  placed: [523, 659],
  depart: [392, 494, 587],
  complete: [523, 659, 784, 1047],
  stalks: [],
  grain: [],
} as const;

// Short noise envelopes use the mission's existing context, never a second
// playback loop. Every burst can be stopped synchronously on mute or teardown.
export function createFarmAudio(context?: AudioContext) {
  const tones = createAudio(cues, context);
  const active = new Set<AudioBufferSourceNode>();
  let muted = false;
  function stop() {
    for (const node of active) {
      node.stop();
      node.disconnect();
    }
    active.clear();
  }
  return {
    ...tones,
    setMuted(value: boolean) {
      muted = value;
      tones.setMuted(value);
      if (value) stop();
    },
    play(kind: keyof typeof cues) {
      const ctx = tones.musicContext();
      if (muted || !ctx || ctx.state !== 'running') return;
      if (kind !== 'grain' && kind !== 'stalks') return tones.play(kind);
      try {
        const grain = kind === 'grain', duration = grain ? 0.32 : 0.21;
        const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
        const samples = buffer.getChannelData(0);
        let noise = 0;
        for (let i = 0; i < samples.length; i++) {
          noise = noise * 0.69 + (Math.random() - 0.5) * 0.31;
          samples[i] = noise * Math.sin(Math.PI * i / samples.length) *
            (grain ? (i % 782 < 110 ? 0.16 : 0.035) : 0.085);
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.onended = () => {
          active.delete(source);
          source.disconnect();
        };
        active.add(source);
        source.connect(ctx.destination);
        source.start();
      } catch { /* Optional texture. The next burst can retry. */ }
    },
    async dispose() {
      try {
        stop();
      } finally {
        await tones.dispose();
      }
    },
  };
}

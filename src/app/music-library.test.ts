import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readScore } from '../runtime/midi-score.ts';
import { createPlaylist, trackInfo, tunes } from './music-library.ts';

test('playlist durations match the shipped scores', () => {
  for (const tune of tunes) {
    const score = readScore(readFileSync(new URL('../../public/music/' + tune + '.mid', import.meta.url)));
    assert.equal(trackInfo[tune].seconds, Math.round(score.reduce((sum, phrase) => sum + phrase.duration, 0)), tune);
  }
});

test('sequential and shuffled listening respect the current song, history and repeat modes', () => {
  const queue = createPlaylist(tunes[0]);
  assert.equal(queue.next('one', true), tunes[0]);
  assert.equal(queue.next('one', false), tunes[1]);
  queue.select(tunes.at(-1)!);
  assert.equal(queue.next('off', true), undefined);
  assert.equal(queue.next('all', true), tunes[0]);
  queue.setShuffle(true);
  const cycle = [queue.current()];
  for (let i = 1; i < tunes.length; i++) cycle.push(queue.next('off', true)!);
  assert.equal(new Set(cycle).size, tunes.length);
  assert.equal(queue.next('off', true), undefined);
  assert.equal(queue.previous(), cycle.at(-2));
  assert.equal(queue.next('one', false), cycle.at(-1));
  assert.notEqual(queue.next('all', true), cycle.at(-1));
  queue.setShuffle(false); queue.select(tunes[2]);
  assert.equal(queue.next('off', true), tunes[3]);
});

test('the fishing fleet and the cargo dock have independent tracks and matching art', () => {
  for (const [id, art] of [['die-forelle', 'sea-fishing'], ['barcarolle', 'sea-fishing'],
    ['alla-hornpipe', 'port-cargo'], ['anvil-chorus', 'port-cargo'], ['twinkle-variations', 'passenger-transfer']] as const) {
    assert.equal(trackInfo[id].artwork, art);
    assert.equal(tunes.filter(tune => tune === id).length, 1);
  }
});

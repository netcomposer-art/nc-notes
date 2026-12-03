import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ArpLane, DEFAULT_HIT_SHAPE, HitTrack, hitSourceId, hitSourceLabel, hitSourceVoice, sanitizeHitShape,
  sanitizeHitsMessage, type Hit, type HitShape,
} from '../src/index.js';

const kick = (beat: number, velocity = 1): Hit => ({ beat, voice: 'kick', velocity });
const hit = (o: Partial<HitShape> = {}): HitShape => ({ ...DEFAULT_HIT_SHAPE, ...o });

test('0.21.0 hits: source ids name the voice', () => {
  assert.equal(hitSourceId('kick'), 'hits:kick');
  assert.equal(hitSourceVoice('hits:hat'), 'hat');
  assert.equal(hitSourceVoice('hits:any'), 'any');
  assert.equal(hitSourceVoice('hits:cowbell'), null);
  assert.equal(hitSourceVoice('global:lfo1'), null);
  assert.equal(hitSourceLabel('hat'), 'PETRA · Hat closed');
  assert.equal(hitSourceLabel('any'), 'PETRA · Any hit');
});

test('0.21.0 hits: shapes and messages are checked', () => {
  assert.deepEqual(sanitizeHitShape('junk'), DEFAULT_HIT_SHAPE);
  const s = sanitizeHitShape({ shape: 'step', decay: 0.6, velocity: 4, step: 'up', steps: 99 });
  assert.deepEqual(s, { shape: 'step', decay: 0.5, velocity: 1, step: 'up', steps: 16 });
  assert.equal(sanitizeHitsMessage({ v: 2, kind: 'hits', events: [] }), null);
  const m = sanitizeHitsMessage({ v: 1, kind: 'hits', to: 4, events: [kick(0), { beat: 1, voice: 'cowbell', velocity: 1 }, { beat: 'x' }] });
  assert.deepEqual(m, { v: 1, kind: 'hits', to: 4, events: [kick(0)] });
  assert.deepEqual(sanitizeHitsMessage({ v: 1, kind: 'hits-off', atBeat: 8 }), { v: 1, kind: 'hits-off', atBeat: 8 });
});

test('0.21.0 Hit: jumps on each kick and falls back over its Decay; a soft hit lifts less', () => {
  const t = new HitTrack();
  t.add([kick(0), kick(1), kick(2.5, 0.5)]);
  const s = hit({ decay: 0.5 });
  assert.equal(t.value('kick', s, -0.1), 0);
  assert.equal(t.value('kick', s, 0), 1);
  assert.ok(t.value('kick', s, 0.5) < 0.06 && t.value('kick', s, 0.5) > 0.04);
  assert.equal(t.value('kick', s, 1), 1);
  assert.equal(t.value('kick', s, 2.5), 0.5);
  // Velocity 0: every hit is full.
  assert.equal(t.value('kick', hit({ velocity: 0 }), 2.5), 1);
  // Another voice: nothing.
  assert.equal(t.value('hat', s, 1), 0);
});

test('0.21.0 Step: holds hit to hit; Up counts from each bar; Random is the same in every instrument', () => {
  const hats: Hit[] = [0, 0.5, 1, 1.5, 4, 4.5].map(beat => ({ beat, voice: 'hat', velocity: 1 }));
  const a = new HitTrack(), b = new HitTrack();
  a.add(hats);
  b.add(hats.slice(3));
  b.add(hats.slice(0, 3));
  const up = hit({ shape: 'step', step: 'up', steps: 4 });
  const r = (v: number) => Math.round(v * 1000) / 1000;
  assert.deepEqual([0, 0.5, 1, 1.5, 4, 4.5].map(x => r(a.value('hat', up, x + 0.1))), [-1, -0.333, 0.333, 1, -1, -0.333]);
  const ud = hit({ shape: 'step', step: 'up-down', steps: 3 });
  assert.deepEqual([0, 0.5, 1, 1.5].map(x => a.value('hat', ud, x)), [-1, 0, 1, 0]);
  const rnd = hit({ shape: 'step', step: 'random', steps: 8 });
  for (const x of [0.2, 1.2, 4.7]) assert.equal(a.value('hat', rnd, x), b.value('hat', rnd, x));
  assert.equal(a.value('hat', rnd, 0.2), a.value('hat', rnd, 0.4));
});

test('0.21.0 any, perBar, off, and long-past hits forgotten', () => {
  const t = new HitTrack();
  t.add([kick(0), { beat: 0, voice: 'hat', velocity: 0.5 }, { beat: 1, voice: 'snare', velocity: 1 }]);
  assert.equal(t.perBar('any', 4), 2);
  assert.deepEqual(t.heard(4), ['kick', 'snare', 'hat']);
  t.clear(1);
  assert.equal(t.perBar('snare', 4), 0);
  t.add([kick(100)]);
  assert.equal(t.between('kick', -10, 200).length, 1);
  // The clock started again: what was heard before is gone.
  t.add([kick(0)]);
  assert.deepEqual(t.between('kick', -10, 200).map(h => h.beat), [0]);
  t.add([kick(100)]);
  const v = t.version;
  t.clear();
  assert.ok(t.version > v);
  assert.equal(t.value('kick', hit(), 100), 0);
});

test('0.21.0 ArpLane.stepAt: a lane clocked by hits keeps its place; Gate is a share of the gap', () => {
  const lane = new ArpLane({ settings: { notes: [60, 64, 67], gate: 50 } });
  const a = lane.stepAt(0, 0.5), b = lane.stepAt(0.5, 0.5), c = lane.stepAt(1.25, 0.75);
  assert.deepEqual([a.midi, b.midi, c.midi], [60, 64, 67]);
  assert.equal(c.lengthBeats, 0.375);
  assert.equal(a.downbeat, true);
  assert.deepEqual(lane.place, { steps: 3, played: 3 });
  // Back on the rate grid, from where it was.
  lane.seek(2);
  assert.equal(lane.steps(2, 2.5)[0].midi, 60);
  // Density 0: rests, still counted.
  const quiet = new ArpLane({ settings: { notes: [60], density: 0 } });
  assert.equal(quiet.stepAt(0, 1).midi, null);
});

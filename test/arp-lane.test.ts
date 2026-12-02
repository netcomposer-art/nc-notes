import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ArpLane, LANE_SHAPES, arpeggioSequence, laneInterval, seededRandom, type ArpLaneSettings } from '../src/index.js';

const C = [60, 64, 67];
const lane = (s: Partial<ArpLaneSettings> = {}, seed = 1) => new ArpLane({ random: seededRandom(seed), settings: { notes: C, ...s } });
const notes = (steps: { midi: number | null }[]) => steps.map(s => s.midi);

test('Up at 1/8 plays the triad on the eighth-note grid', () => {
  const out = lane().steps(0, 2);
  assert.deepEqual(notes(out), [60, 64, 67, 60]);
  assert.deepEqual(out.map(s => s.beat), [0, 0.5, 1, 1.5]);
  assert.deepEqual(out.map(s => s.step), [0, 1, 2, 3]);
});

test('the first step waits for the next grid line', () => {
  const out = lane({ interval: 4 }).steps(0.3, 3);
  assert.deepEqual(out.map(s => s.beat), [1, 2]);
});

test('nothing restarts: every setting changing every bar for 64 bars', () => {
  const l = lane({}, 7);
  const rates = [8, 4, 16, 12, 16 / 3];
  let lastStep = -1, lastBeat = -1, lastPlayed = 0;
  for (let bar = 0; bar < 64; bar++) {
    l.set({ shape: (bar % 7) / 6, density: 0.25 + (bar % 4) / 4, range: 1 + (bar % 13) / 4, rotate: (bar % 5) / 5,
      gate: 20 + (bar % 9) * 10, interval: rates[bar % rates.length], notes: bar % 2 ? [62, 65, 69] : C });
    for (const s of l.steps(bar * 4, bar * 4 + 4)) {
      assert.equal(s.step, lastStep + 1, `step count continues at bar ${bar}`);
      assert.ok(s.beat > lastBeat, `beats move forward at bar ${bar}`);
      const g = l.stepBeats;
      assert.ok(Math.abs(s.beat / g - Math.round(s.beat / g)) < 1e-6, `on the grid at bar ${bar}`);
      lastStep = s.step; lastBeat = s.beat;
    }
    assert.ok(l.place.played >= lastPlayed, 'notes played never goes back');
    lastPlayed = l.place.played;
  }
  assert.ok(lastStep > 500);
});

test('a new chord keeps the place in the pattern', () => {
  const l = lane();
  assert.deepEqual(notes(l.steps(0, 2)), [60, 64, 67, 60]); // 4 played
  l.set({ notes: [62, 65, 69] });
  assert.deepEqual(notes(l.steps(2, 3)), [65, 69]); // 5th and 6th notes: positions 1 and 2, not back to the root
  assert.equal(l.place.played, 6);
});

test('a rate change takes the next grid line of the new rate', () => {
  const l = lane({ interval: 4 });
  assert.deepEqual(l.steps(0, 3).map(s => s.beat), [0, 1, 2]);
  l.set({ interval: 16 });
  assert.deepEqual(l.steps(3, 3.6).map(s => s.beat), [3, 3.25, 3.5].filter(b => b >= 2.25));
  assert.equal(l.place.steps, 6);
  const m = lane({ interval: 16 });
  m.steps(0, 0.3); // 0, 0.25
  m.set({ interval: 4 });
  assert.deepEqual(m.steps(0.3, 3).map(s => s.beat), [1, 2]);
});

test('Density spreads hits evenly and rests still count', () => {
  const half = lane({ density: 0.5 }).steps(0, 8);
  assert.equal(half.length, 16);
  assert.equal(half.filter(s => s.midi !== null).length, 8);
  const silent = lane({ density: 0 });
  assert.ok(silent.steps(0, 4).every(s => s.midi === null));
  assert.equal(silent.place.steps, 8);
  silent.set({ density: 1 });
  assert.deepEqual(notes(silent.steps(4, 5)), [60, 64]); // the melody starts where it would have, from its first note
});

test('Shape at its stops plays those orders exactly', () => {
  LANE_SHAPES.slice(0, 3).forEach((order, i) => {
    const out = lane({ shape: i / (LANE_SHAPES.length - 1) }).steps(0, 4);
    const seq = arpeggioSequence(C, order);
    assert.deepEqual(notes(out), out.map((_, k) => seq[k % seq.length]), order);
    assert.ok(out.every(s => s.order === order));
  });
});

test('Shape in between mixes its two neighbours', () => {
  const out = lane({ shape: 0.5 / 3 }, 3).steps(0, 64);
  const orders = new Set(out.map(s => s.order));
  assert.deepEqual([...orders].sort(), ['up', 'up-down']);
});

test('the same seed plays the same notes', () => {
  const a = notes(lane({ shape: 1, range: 2.5 }, 42).steps(0, 32));
  const b = notes(lane({ shape: 1, range: 2.5 }, 42).steps(0, 32));
  const c = notes(lane({ shape: 1, range: 2.5 }, 43).steps(0, 32));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('Range: whole octaves play all of them; a fraction lets the top octave in that often', () => {
  const two = notes(lane({ range: 2 }).steps(0, 3));
  assert.deepEqual(two, [60, 64, 67, 72, 76, 79]);
  const out = notes(lane({ range: 1.5, shape: 1 }, 5).steps(0, 400)).filter((m): m is number => m !== null);
  const high = out.filter(m => m >= 72).length / out.length;
  assert.ok(high > 0.15 && high < 0.35, `top octave share ${high}`); // half the time when picked (half the pool)
  assert.ok(out.every(m => m >= 60 && m < 84));
});

test('a stalled host skips ahead and the count still matches time', () => {
  const l = lane();
  l.steps(0, 2);
  const out = l.steps(10, 11);
  assert.deepEqual(out.map(s => s.beat), [10, 10.5]);
  assert.deepEqual(out.map(s => s.step), [20, 21]);
});

test('unusable input is clamped, not thrown', () => {
  const l = new ArpLane({ settings: { notes: [60, -1, 300, 60.5, 64] as number[], interval: 500, shape: 9, density: -2, range: 99, gate: 0 } });
  const s = l.settings;
  assert.deepEqual(s.notes, [60, 64]);
  assert.equal(s.interval, 8);
  assert.equal(s.shape, 1);
  assert.equal(s.density, 0);
  assert.equal(s.range, 4);
  assert.equal(s.gate, 10);
});

test('time signature: a 5/4 lane counts its own bars and meets 4/4 again every 5 bars', () => {
  const out = lane({ interval: 4, barBeats: 5, beatUnit: 4 }).steps(0, 21);
  const downbeats = out.filter(s => s.downbeat).map(s => s.beat);
  assert.deepEqual(downbeats, [0, 5, 10, 15, 20]);
  assert.deepEqual(out.filter(s => s.beat === 20).map(s => s.bar), [4]);
  assert.ok(downbeats.includes(20) && 20 % 4 === 0); // a shared downbeat with the Studio's 4/4
});

test('time signature: 7/8 at 1/8 has seven steps to the bar and Density spreads over them', () => {
  const l = lane({ barBeats: 7, beatUnit: 8, density: 3 / 7 });
  const bar = l.steps(0, 3.5);
  assert.equal(bar.length, 7);
  assert.equal(bar.filter(s => s.midi !== null).length, 3);
  assert.ok(bar[0].downbeat && bar[0].midi !== null);
  assert.ok(l.steps(3.5, 4)[0].downbeat); // bar 2 starts at beat 3.5
});

test('Accent lifts the first step of each bar only', () => {
  const out = lane({ interval: 4, velocity: 0.5, accent: 1, barBeats: 3, beatUnit: 4 }).steps(0, 6);
  assert.deepEqual(out.map(s => s.velocity), [1, 0.5, 0.5, 1, 0.5, 0.5]);
});

test('changing the time signature never restarts the lane', () => {
  const l = lane();
  l.steps(0, 4);
  l.set({ barBeats: 7, beatUnit: 8 });
  const out = l.steps(4, 6);
  assert.deepEqual(out.map(s => s.step), [8, 9, 10, 11]);
  assert.equal(l.settings.barBeats, 7);
  const bad = new ArpLane({ settings: { barBeats: 40, beatUnit: 5 } }).settings;
  assert.equal(bad.barBeats, 16);
  assert.equal(bad.beatUnit, 4);
});

test('each lane picks the orders its Shape moves through (Blossom Down reachable)', () => {
  const l = lane({ notes: [64, 67, 71, 74], shapes: ['up', 'blossom-down', 'pendulum'], shape: 0.5, interval: 4 });
  const out = l.steps(0, 4);
  assert.ok(out.every(s => s.order === 'blossom-down'));
  assert.deepEqual(out.map(s => s.midi), arpeggioSequence([64, 67, 71, 74], 'blossom-down'));
  const bad = new ArpLane({ settings: { shapes: ['off', 'euclidean', 'nope'] as never } }).settings.shapes;
  assert.deepEqual([...bad], [...LANE_SHAPES]);
  assert.equal(new ArpLane({ settings: { shapes: ['up', 'down', 'walk', 'random', 'pendulum'] } }).settings.shapes.length, 4);
});

test('seek: a Play from an earlier beat moves the grid there and keeps the counts', () => {
  const l = lane();
  l.steps(40, 42); // steps 0..3 at 40, 40.5, 41, 41.5
  l.seek(0);
  const out = l.steps(0, 1);
  assert.deepEqual(out.map(s => s.beat), [0, 0.5]);
  assert.deepEqual(out.map(s => s.step), [4, 5]);
  assert.deepEqual(notes(out), [64, 67]); // the 5th and 6th notes, not the root again
});

test('0.18.0: any rate from a whole note to 1/128, not only the named ones (VANE Drone: stutter and Free)', () => {
  assert.equal(laneInterval(64), 64);
  assert.equal(laneInterval(128), 128);
  assert.equal(laneInterval(11.3), 11.3);
  assert.equal(laneInterval(256), 8);
  assert.equal(laneInterval(0.5), 8);
  assert.equal(laneInterval('16'), 8);
  const lane = new ArpLane({ settings: { notes: [50], interval: 128, gate: 50 } });
  const s = lane.steps(0, 1);
  assert.equal(s.length, 32);
  assert.ok(Math.abs(s[1].beat - 1 / 32) < 1e-9);
  // Gliding (Free): the rate changes every step; the lane goes on, never back.
  let last = -1;
  for (let i = 0; i < 64; i++) {
    lane.set({ interval: 8 + i * 0.7 });
    for (const st of lane.steps(1 + i * 0.25, 1.25 + i * 0.25)) {
      assert.ok(st.beat > last);
      last = st.beat;
    }
  }
});

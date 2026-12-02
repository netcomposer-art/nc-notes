import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GLOBAL_LFOS, lfoRandom, lfoRange, lfoShape, lfoSummary, lfoValue, sanitizeGlobalLfos, waveAt } from '../src/index.js';

test('0.19.0 Global LFOs: four, sanitized; unknown input is the defaults', () => {
  const s = sanitizeGlobalLfos({ lfos: [{ wave: 'square', mode: 'sync', syncBeats: 8, grid: '1/8', hz: 99 }, null] });
  assert.equal(s.lfos.length, 4);
  assert.deepEqual(s.lfos[0], { wave: 'square', mode: 'sync', hz: 20, syncBeats: 8, grid: '1/8', amount: 1, offset: 0 });
  assert.deepEqual(s.lfos[1], DEFAULT_GLOBAL_LFOS.lfos[1]);
  assert.deepEqual(sanitizeGlobalLfos('junk'), DEFAULT_GLOBAL_LFOS);
});

test('waves: sine, triangle, saws, square at known phases', () => {
  assert.ok(Math.abs(waveAt('sine', 0.25) - 1) < 1e-9);
  assert.equal(waveAt('triangle', 0.25), 1);
  assert.equal(waveAt('triangle', 0.75), -1);
  assert.equal(waveAt('saw-up', 0), -1);
  assert.equal(waveAt('saw-down', 0), 1);
  assert.equal(waveAt('square', 0.6), -1);
});

test('random waves are the same in every instrument: seeded by LFO and cycle', () => {
  assert.equal(lfoRandom(2, 17), lfoRandom(2, 17));
  assert.notEqual(lfoRandom(2, 17), lfoRandom(3, 17));
  assert.equal(waveAt('random-hold', 17.2, 2), waveAt('random-hold', 17.9, 2));
  const a = waveAt('random-smooth', 5, 1), b = waveAt('random-smooth', 6, 1);
  assert.ok(Math.abs(a - lfoRandom(1, 5)) < 1e-9 && Math.abs(b - lfoRandom(1, 6)) < 1e-9);
});

test('Sync runs on beats; Hz on seconds; Grid holds from the start of each step', () => {
  const sync = { wave: 'saw-up' as const, mode: 'sync' as const, hz: 1, syncBeats: 4, grid: 'off' };
  assert.equal(lfoValue(sync, 0, { beat: 2, seconds: 99, bpm: 120 }), 0);
  const hz = { ...sync, mode: 'hz' as const, hz: 0.5 };
  assert.equal(lfoValue(hz, 0, { beat: 77, seconds: 1, bpm: 120 }), 0);
  const held = { ...sync, grid: '1/4' };
  assert.equal(lfoValue(held, 0, { beat: 2.9, seconds: 0, bpm: 120 }), lfoValue(held, 0, { beat: 2, seconds: 0, bpm: 120 }));
  for (let b = 0; b < 64; b += 0.37) {
    const v = lfoValue({ ...sync, wave: 'random-smooth' }, 3, { beat: b, seconds: b / 2, bpm: 120 });
    assert.ok(v >= -1 && v <= 1);
  }
});

test('names for source lists', () => {
  assert.equal(lfoSummary(DEFAULT_GLOBAL_LFOS.lfos[0]), 'Sine 0.25 Hz');
  assert.equal(lfoSummary(DEFAULT_GLOBAL_LFOS.lfos[1]), 'Triangle 4 bars');
  assert.equal(lfoSummary({ ...DEFAULT_GLOBAL_LFOS.lfos[2], grid: '1/8' }), 'S&H 1.20 Hz · 1/8');
});

test('0.20.0 Amount and Offset: scale and shift the wave, held to −1…1; absent means 1 and 0', () => {
  assert.equal(lfoShape({}, 0.5), 0.5);
  assert.equal(lfoShape({ amount: 0.5, offset: 0.5 }, 1), 1);
  assert.equal(lfoShape({ amount: 0.5, offset: 0.5 }, -1), 0);
  assert.equal(lfoShape({ amount: 1, offset: 0.5 }, 1), 1);
  assert.deepEqual(lfoRange({ amount: 0.3, offset: 0 }), [-0.3, 0.3]);
  const sq = { wave: 'square' as const, mode: 'hz' as const, hz: 1, syncBeats: 4, grid: 'off', amount: 0.5, offset: 0.5 };
  assert.equal(lfoValue(sq, 0, { beat: 0, seconds: 0.1, bpm: 120 }), 1);
  assert.equal(lfoValue(sq, 0, { beat: 0, seconds: 0.6, bpm: 120 }), 0);
  const s = sanitizeGlobalLfos({ v: 1, lfos: [{ wave: 'sine', amount: 3, offset: -2 }, {}] });
  assert.equal(s.lfos[0].amount, 1);
  assert.equal(s.lfos[0].offset, -1);
  assert.equal(s.lfos[1].amount, 1);
  assert.equal(s.lfos[1].offset, 0);
  assert.equal(lfoSummary(sq), 'Square 1.00 Hz · 50% +50%');
  assert.equal(lfoSummary({ ...sq, amount: 1, offset: 0 }), 'Square 1.00 Hz');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GLOBAL_LFOS, lfoRandom, lfoSummary, lfoValue, sanitizeGlobalLfos, waveAt } from '../src/index.js';

test('0.19.0 Global LFOs: four, sanitized; unknown input is the defaults', () => {
  const s = sanitizeGlobalLfos({ lfos: [{ wave: 'square', mode: 'sync', syncBeats: 8, grid: '1/8', hz: 99 }, null] });
  assert.equal(s.lfos.length, 4);
  assert.deepEqual(s.lfos[0], { wave: 'square', mode: 'sync', hz: 20, syncBeats: 8, grid: '1/8' });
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

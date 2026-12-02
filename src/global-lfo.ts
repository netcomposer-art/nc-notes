/**
 * Global LFOs (0.19.0; Peter, 2026-12-02: "a global LFO source that can be tapped into by every instrument"; mockup
 * "Global LFOs — the Studio module", approved as drawn). Four LFOs set once in the Studio. Every instrument computes
 * them itself from these settings and its clock, so they are in phase everywhere with no lag and no messages.
 *
 * Pure. `lfoValue` is −1…1. Hz runs on seconds (the shared AudioContext's time, the same in every instrument); Sync
 * runs on beats (one cycle per `syncBeats`, locked to the bar). Grid samples and holds on beat steps (ASTRID's Grid).
 * Random waves are seeded by the LFO's number and the cycle, so every instrument draws the same random value.
 */

export type LfoWave = 'sine' | 'triangle' | 'saw-up' | 'saw-down' | 'square' | 'random-hold' | 'random-smooth';
export const LFO_WAVES: readonly { id: LfoWave; label: string; short: string }[] = [
  { id: 'sine', label: 'Sine', short: 'Sine' },
  { id: 'triangle', label: 'Triangle', short: 'Triangle' },
  { id: 'saw-up', label: 'Saw up', short: 'Saw up' },
  { id: 'saw-down', label: 'Saw down', short: 'Saw down' },
  { id: 'square', label: 'Square', short: 'Square' },
  { id: 'random-hold', label: 'Random S&H', short: 'S&H' },
  { id: 'random-smooth', label: 'Random smooth', short: 'Smooth' },
];

export type LfoRateMode = 'hz' | 'sync';
/** Sync: one cycle per … (beats). */
export const LFO_SYNC: readonly { beats: number; label: string }[] = [
  { beats: 0.25, label: '1/16' }, { beats: 0.5, label: '1/8' }, { beats: 1, label: '1/4' }, { beats: 2, label: '1/2' },
  { beats: 4, label: '1 bar' }, { beats: 8, label: '2 bars' }, { beats: 16, label: '4 bars' }, { beats: 32, label: '8 bars' },
  { beats: 64, label: '16 bars' },
];
/** Grid (sample and hold), as ASTRID's MODULATION_GRIDS. */
export const LFO_GRIDS: readonly { value: string; label: string; beats: number }[] = [
  { value: 'off', label: 'Off', beats: 0 }, { value: 'bar', label: '1 bar', beats: 4 }, { value: '1/2', label: '1/2', beats: 2 },
  { value: '1/4', label: '1/4', beats: 1 }, { value: '1/8', label: '1/8', beats: 0.5 }, { value: '1/16', label: '1/16', beats: 0.25 },
  { value: '1/32', label: '1/32', beats: 0.125 }, { value: '1/8T', label: '1/8 triplet', beats: 1 / 3 },
  { value: '1/16T', label: '1/16 triplet', beats: 1 / 6 },
];
export const LFO_MIN_HZ = 0.01;
export const LFO_MAX_HZ = 20;
export const GLOBAL_LFO_COUNT = 4;

export interface GlobalLfo {
  wave: LfoWave;
  mode: LfoRateMode;
  hz: number;
  syncBeats: number;
  grid: string;
  /**
   * 0.20.0 (Peter, 2026-12-02, "Global LFOs — Amount and Offset", approved): how far it swings (0–1) and where it
   * swings around (−1…1). Every instrument gets `offset + amount × wave`, held to −1…1. Absent: 1 and 0, as 0.19.0.
   */
  amount?: number;
  offset?: number;
}
export interface GlobalLfos {
  v: 1;
  lfos: GlobalLfo[];
}

export const DEFAULT_GLOBAL_LFOS: GlobalLfos = {
  v: 1,
  lfos: [
    { wave: 'sine', mode: 'hz', hz: 0.25, syncBeats: 16, grid: 'off', amount: 1, offset: 0 },
    { wave: 'triangle', mode: 'sync', hz: 0.5, syncBeats: 16, grid: 'off', amount: 1, offset: 0 },
    { wave: 'random-hold', mode: 'hz', hz: 1.2, syncBeats: 4, grid: 'off', amount: 1, offset: 0 },
    { wave: 'random-smooth', mode: 'sync', hz: 0.1, syncBeats: 64, grid: 'off', amount: 1, offset: 0 },
  ],
};

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;

/** Any input in, four usable LFOs out (unknown fields dropped). */
export function sanitizeGlobalLfos(raw: unknown): GlobalLfos {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(r.lfos) ? r.lfos : [];
  return {
    v: 1,
    lfos: DEFAULT_GLOBAL_LFOS.lfos.map((d, i) => {
      const x = (list[i] && typeof list[i] === 'object' ? list[i] : {}) as Record<string, unknown>;
      return {
        wave: LFO_WAVES.some(w => w.id === x.wave) ? x.wave as LfoWave : d.wave,
        mode: x.mode === 'sync' || x.mode === 'hz' ? x.mode : d.mode,
        hz: num(x.hz, LFO_MIN_HZ, LFO_MAX_HZ, d.hz),
        syncBeats: LFO_SYNC.some(s => s.beats === x.syncBeats) ? x.syncBeats as number : d.syncBeats,
        grid: LFO_GRIDS.some(g => g.value === x.grid) ? x.grid as string : d.grid,
        amount: num(x.amount, 0, 1, 1),
        offset: num(x.offset, -1, 1, 0),
      };
    }),
  };
}

/** The same pseudo-random −1…1 for the same LFO and cycle, in every instrument. */
export function lfoRandom(lfo: number, cycle: number): number {
  let h = (Math.imul(lfo + 1, 0x9e3779b1) ^ Math.imul(Math.floor(cycle) | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h / 0xffffffff) * 2 - 1;
}

/** A wave at `cycles` (the whole part counts cycles; the fractional part is the phase). −1…1. */
export function waveAt(wave: LfoWave, cycles: number, lfo = 0): number {
  const p = cycles - Math.floor(cycles);
  switch (wave) {
    case 'sine': return Math.sin(2 * Math.PI * p);
    case 'triangle': return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
    case 'saw-up': return 2 * p - 1;
    case 'saw-down': return 1 - 2 * p;
    case 'square': return p < 0.5 ? 1 : -1;
    case 'random-hold': return lfoRandom(lfo, cycles);
    case 'random-smooth': {
      const a = lfoRandom(lfo, cycles), b = lfoRandom(lfo, Math.floor(cycles) + 1);
      const t = p * p * (3 - 2 * p);
      return a + (b - a) * t;
    }
  }
}

/** Where an instrument is: its beat (running or free), the audio time in seconds and the tempo. */
export interface LfoClock {
  beat: number;
  seconds: number;
  bpm: number;
}

/** LFO number `index` (0–3) now, −1…1. Grid holds the value from the start of each step. */
export function lfoValue(l: GlobalLfo, index: number, at: LfoClock): number {
  const grid = LFO_GRIDS.find(g => g.value === l.grid)?.beats ?? 0;
  let { beat, seconds } = at;
  if (grid > 0) {
    const start = Math.floor(beat / grid + 1e-9) * grid;
    seconds -= ((beat - start) * 60) / Math.max(1, at.bpm);
    beat = start;
  }
  const cycles = l.mode === 'sync' ? beat / l.syncBeats : seconds * l.hz;
  return lfoShape(l, waveAt(l.wave, cycles, index));
}

/** A wave value (−1…1) through the LFO's Amount and Offset: `offset + amount × v`, held to −1…1. */
export function lfoShape(l: Pick<GlobalLfo, 'amount' | 'offset'>, v: number): number {
  const a = l.amount ?? 1, o = l.offset ?? 0;
  const x = o + a * v;
  return x < -1 ? -1 : x > 1 ? 1 : x;
}

/** Where an LFO can reach with its Amount and Offset: [low, high] within −1…1. */
export function lfoRange(l: Pick<GlobalLfo, 'amount' | 'offset'>): [number, number] {
  return [lfoShape(l, -1), lfoShape(l, 1)];
}

/** "Sine 0.25 Hz", "Triangle 4 bars", "S&H 1.20 Hz · 1/8": how a source list names a Global LFO. */
export function lfoSummary(l: GlobalLfo): string {
  const w = LFO_WAVES.find(x => x.id === l.wave)?.short ?? '';
  const rate = l.mode === 'sync'
    ? (LFO_SYNC.find(s => s.beats === l.syncBeats)?.label ?? '')
    : `${l.hz < 1 ? l.hz.toFixed(2) : l.hz.toFixed(l.hz < 10 ? 2 : 1)} Hz`;
  const grid = l.grid !== 'off' ? ` · ${LFO_GRIDS.find(g => g.value === l.grid)?.label ?? ''}` : '';
  const a = l.amount ?? 1, o = l.offset ?? 0;
  const amount = a < 1 ? ` · ${Math.round(a * 100)}%` : '';
  const offset = o !== 0 ? ` ${o > 0 ? '+' : '−'}${Math.round(Math.abs(o) * 100)}%` : '';
  return `${w} ${rate}${grid}${amount}${offset}`;
}

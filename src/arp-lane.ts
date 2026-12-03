import { arpeggioSequence, euclidHit, type ArpOrder } from './chords.js';
import { normalizeInterval } from './rates.js';
import { seededRandom } from './random.js';

/**
 * ArpLane: an arp that never restarts (VANE, Peter 2026-12-01).
 *
 * One lane turns a pool of notes and a few continuous settings into note events on beats. It keeps two counters,
 * steps taken and notes played, and nothing resets them: not a setting change, a new pool (a chord change), a rate
 * change or a gap in the host's calls. A change lands on the next step that has not been handed out yet.
 *
 * Steps sit on the host's beat grid: multiples of the step length from beat 0. A rate change takes the next grid line
 * of the new rate after the last step. Pure: beats in, beats out; the host maps them to its clock.
 */

/** The orders Shape moves through by default, left to right: Up, Up/Down, Converge (outside-in), Random. */
export const LANE_SHAPES: readonly ArpOrder[] = ['up', 'up-down', 'outside-in', 'random'];
/** Orders a lane's Shape can move through: every arp order but Off and Euclidean (Density does that job). */
export const LANE_SHAPE_ORDERS: readonly ArpOrder[] = ['up', 'down', 'up-down', 'up-down-repeat', 'random', 'as-played',
  'outside-in', 'inside-out', 'pendulum', 'blossom-up', 'blossom-down', 'low-and-up', 'low-and-down', 'hi-and-up',
  'hi-and-down', 'walk'];
/** Time signature limits: 1–16 beats to the bar, on a 2, 4, 8 or 16 note. */
export const LANE_MAX_BAR_BEATS = 16;
export const LANE_BEAT_UNITS: readonly number[] = [2, 4, 8, 16];
export const LANE_MAX_NOTES = 32;
export const LANE_MAX_OCTAVES = 4;

export interface ArpLaneSettings {
  /** The pool (MIDI 0–127), e.g. a chord's notes. Empty: the lane rests but keeps counting. */
  notes: readonly number[];
  /** Steps per whole note (nc-notes rates: 8 = 1/8, 16/3 = 1/8 dotted, 12 = 1/8 triplet). */
  interval: number;
  /** 0–1 across `shapes`. In between, each step picks one of the two neighbours by chance. */
  shape: number;
  /**
   * The 2–4 orders Shape moves through, left to right (Peter, 2026-12-01: each lane picks them, so Blossom Down and
   * the rest are reachable without a dropdown while playing). Default LANE_SHAPES.
   */
  shapes: readonly ArpOrder[];
  /** 0–1: share of each bar's steps that play, spread evenly over the bar. 1 = every step, 0 = silent. */
  density: number;
  /** 1–4 octaves, continuous. The fraction is the chance a note of the top octave stays up (else it plays an octave down). */
  range: number;
  /** 0–1 of the pattern: where in the pattern the lane reads. */
  rotate: number;
  /** Note length, percent of a step (10–100). */
  gate: number;
  /** 0–1. */
  velocity: number;
  /**
   * Time signature (Peter, 2026-12-01): beats to the bar (1–16) over the beat unit (2, 4, 8, 16). The lane's own
   * bar: Density spreads over it and Accent marks its first step. Bars count from beat 0, so a lane in 5/4 against
   * the Studio's 4/4 drifts and meets again (every 5 bars). Default 4/4.
   */
  barBeats: number;
  beatUnit: number;
  /** 0–1: how much louder the first step of each bar plays (0 = no accent). */
  accent: number;
}

export const DEFAULT_LANE: ArpLaneSettings = {
  notes: [], interval: 8, shape: 0, shapes: LANE_SHAPES, density: 1, range: 1, rotate: 0, gate: 75, velocity: 0.8,
  barBeats: 4, beatUnit: 4, accent: 0,
};

/** One note (or a rest, `midi` null) a lane hands out. */
export interface LaneStep {
  /** Start, in beats on the host's clock. */
  beat: number;
  midi: number | null;
  velocity: number;
  lengthBeats: number;
  /** Steps taken before this one (never resets). */
  step: number;
  /** The order this step used. */
  order: ArpOrder;
  /** The lane's bar (its own time signature, counted from beat 0) and whether this step starts it. */
  bar: number;
  downbeat: boolean;
}

/** Length of one bar of `barBeats`/`beatUnit` in quarter-note beats (5/4 = 5, 7/8 = 3.5, 6/8 = 3). */
export const laneBarLength = (barBeats: number, beatUnit: number) => barBeats * 4 / beatUnit;

const clamp = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
const EPS = 1e-9;
/** The first line of a `g`-beat grid at or after `beat` (grid lines are multiples of `g` from beat 0). */
const gridLine = (beat: number, g: number) => Math.ceil(beat / g - EPS) * g + 0;

/**
 * The slowest and fastest a lane may step (0.18.0, VANE's Drone: "half note to stutter speed"): steps per whole note,
 * 1 (a whole note) to 128 (a 1/128). Any value between is allowed, not only the named rates, so a rate can glide (Free).
 */
export const LANE_MIN_INTERVAL = 1;
export const LANE_MAX_INTERVAL = 128;
/** A lane's rate: a named rate as it is; any other number in range as it is; anything else the default. */
export function laneInterval(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < LANE_MIN_INTERVAL - 1e-9 || v > LANE_MAX_INTERVAL + 1e-9)
    return normalizeInterval(v, DEFAULT_LANE.interval);
  return normalizeInterval(v, v);
}

/** Clamp every field to its range (unknown input in, usable settings out). */
export function sanitizeLane(raw: Partial<ArpLaneSettings> | null | undefined): ArpLaneSettings {
  const r = raw ?? {};
  const notes = Array.isArray(r.notes)
    ? [...new Set(r.notes.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 127))].slice(0, LANE_MAX_NOTES)
    : [];
  return {
    notes,
    interval: laneInterval(r.interval),
    shape: clamp(r.shape, 0, 1, DEFAULT_LANE.shape),
    shapes: laneShapes(r.shapes),
    density: clamp(r.density, 0, 1, DEFAULT_LANE.density),
    range: clamp(r.range, 1, LANE_MAX_OCTAVES, DEFAULT_LANE.range),
    rotate: clamp(r.rotate, 0, 1, DEFAULT_LANE.rotate),
    gate: clamp(r.gate, 10, 100, DEFAULT_LANE.gate),
    velocity: clamp(r.velocity, 0, 1, DEFAULT_LANE.velocity),
    barBeats: Math.round(clamp(r.barBeats, 1, LANE_MAX_BAR_BEATS, DEFAULT_LANE.barBeats)),
    beatUnit: LANE_BEAT_UNITS.includes(r.beatUnit as number) ? r.beatUnit as number : DEFAULT_LANE.beatUnit,
    accent: clamp(r.accent, 0, 1, DEFAULT_LANE.accent),
  };
}

/** 2–4 known orders (Off and Euclidean left out), else the default. */
function laneShapes(raw: unknown): readonly ArpOrder[] {
  if (!Array.isArray(raw)) return LANE_SHAPES;
  const list = raw.filter((o): o is ArpOrder => typeof o === 'string' && LANE_SHAPE_ORDERS.includes(o as ArpOrder)).slice(0, 4);
  return list.length >= 2 ? list : LANE_SHAPES;
}

/** The pool spread over `octaves` whole octaves, low to high, inside MIDI range. */
function lanePool(notes: readonly number[], octaves: number): number[] {
  const base = [...notes].sort((a, b) => a - b), out: number[] = [];
  for (let o = 0; o < octaves; o++) for (const n of base) {
    const m = n + 12 * o;
    if (m <= 127 && !out.includes(m)) out.push(m);
  }
  return out.sort((a, b) => a - b);
}

export interface ArpLaneOptions {
  /** Randomness for Random, the Shape blend and Range (default: seeded, so a lane repeats). */
  random?: () => number;
  settings?: Partial<ArpLaneSettings>;
}

export class ArpLane {
  private s: ArpLaneSettings;
  private readonly random: () => number;
  /** Steps taken (rests included). Never resets. */
  private taken = 0;
  /** Notes played. Never resets; the pattern reads from it, so thinning with Density keeps the melody's order. */
  private played = 0;
  /** Beat of the next step not handed out yet; null before the first call. */
  private next: number | null = null;
  /** Beat of the last step handed out. */
  private last: number | null = null;
  /** End of the last window handed out: steps before it are the host's already. */
  private covered: number | null = null;

  constructor(options: ArpLaneOptions = {}) {
    this.random = options.random ?? seededRandom(0x5eed);
    this.s = sanitizeLane({ ...DEFAULT_LANE, ...options.settings });
  }

  /** Current settings (a copy). */
  get settings(): ArpLaneSettings { return { ...this.s, notes: [...this.s.notes], shapes: [...this.s.shapes] }; }

  /** Steps taken and notes played so far. */
  get place(): { steps: number; played: number } { return { steps: this.taken, played: this.played }; }

  /** Step length in beats at the current rate. */
  get stepBeats(): number { return 4 / this.s.interval; }

  /**
   * Change any settings. Takes effect from the next step not handed out yet. Nothing restarts. A new rate moves the
   * next step to the first grid line of that rate after the last step.
   */
  set(patch: Partial<ArpLaneSettings>): void {
    const before = this.s.interval;
    this.s = sanitizeLane({ ...this.s, ...patch });
    if (this.s.interval !== before && this.next !== null) {
      // The next line of the new grid after the last step and after the time already handed out.
      const g = this.stepBeats, from = Math.max(this.covered ?? 0, (this.last ?? -Infinity) + EPS);
      this.next = gridLine(from, g);
    }
  }

  /**
   * The host's clock moved to `beat` (a Play from an earlier bar, a jump): the next step is the grid line there.
   * The counts are kept: the lane goes on from where its pattern was, it doesn't start over.
   */
  seek(beat: number): void {
    this.next = gridLine(beat, this.stepBeats);
    this.last = null;
    this.covered = null;
  }

  /**
   * Every step that starts in [fromBeat, toBeat), rests included. Call with windows that move forward. A window that
   * starts past the next step (the host stalled or jumped) skips ahead to the grid there; the skipped steps still count.
   */
  steps(fromBeat: number, toBeat: number): LaneStep[] {
    const g = this.stepBeats, out: LaneStep[] = [];
    if (this.next === null) this.next = gridLine(fromBeat, g);
    if (this.next < fromBeat - EPS) {
      const target = gridLine(fromBeat, g);
      this.taken += Math.max(0, Math.round((target - this.next) / g));
      this.next = target;
    }
    for (let guard = 0; guard < 4096 && this.next < toBeat - EPS; guard++) {
      out.push(this.take(this.next));
      this.last = this.next;
      this.next += g;
    }
    this.covered = Math.max(this.covered ?? toBeat, toBeat);
    return out;
  }

  /**
   * One step at `beat`, clocked by the host instead of the rate grid (0.21.0; VANE, Peter 2026-12-03: a lane that
   * steps on each hi-hat). `spanBeats` is the time to the next step as the host sees it (the last gap between hits):
   * Gate is a share of it. Density is each step's chance to play, so thinning keeps the melody's order. The rate grid
   * is left as it was; after clocked steps, `seek` the grid back to the clock.
   */
  stepAt(beat: number, spanBeats: number): LaneStep {
    const step = this.take(beat, Math.max(1 / 64, spanBeats));
    this.last = beat;
    return step;
  }

  private take(beat: number, clocked?: number): LaneStep {
    const s = this.s, step = this.taken++, g = clocked ?? this.stepBeats;
    const lengthBeats = g * s.gate / 100;
    const order = this.orderFor();
    // The lane's own bar: where this step sits in it, and how many steps it holds at this rate.
    const barLen = laneBarLength(s.barBeats, s.beatUnit);
    const bar = Math.floor(beat / barLen + EPS);
    const inBar = Math.max(0, Math.round((beat - bar * barLen) / g));
    const downbeat = inBar === 0 && Math.abs(beat - bar * barLen) < g / 2;
    const perBar = Math.max(1, Math.min(64, Math.round(barLen / g)));
    const hits = Math.round(s.density * perBar);
    const hit = clocked !== undefined
      ? s.density >= 1 - EPS || (s.density > EPS && this.random() < s.density)
      : hits > 0 && euclidHit({ hits, steps: perBar, rotate: 0 }, inBar);
    const rest = { beat, midi: null, velocity: 0, lengthBeats, step, order, bar, downbeat };
    if (!hit || !s.notes.length) return rest;
    const octaves = Math.ceil(s.range - EPS);
    const pool = lanePool(s.notes, octaves);
    const seq = arpeggioSequence(pool, order);
    const n = seq.length;
    const offset = Math.round(s.rotate * n);
    const k = this.played++;
    let midi = order === 'random' ? seq[Math.min(n - 1, Math.floor(this.random() * n))] : seq[((k + offset) % n + n) % n];
    // Range's fraction: the top octave sounds that often; otherwise its note plays an octave down.
    const frac = s.range - Math.floor(s.range + EPS);
    if (frac > EPS && octaves > 1) {
      const top = Math.min(...s.notes) + 12 * (octaves - 1);
      if (midi >= top && this.random() >= frac) midi -= 12;
    }
    const velocity = downbeat ? s.velocity + s.accent * (1 - s.velocity) : s.velocity;
    return { beat, midi, velocity, lengthBeats, step, order, bar, downbeat };
  }

  /** Shape: the order for this step (between two neighbours, picked by chance). */
  private orderFor(): ArpOrder {
    const shapes = this.s.shapes;
    const pos = this.s.shape * (shapes.length - 1);
    const lo = Math.floor(pos + EPS), frac = pos - lo;
    if (lo >= shapes.length - 1) return shapes[shapes.length - 1];
    if (frac <= EPS) return shapes[lo];
    return this.random() < frac ? shapes[lo + 1] : shapes[lo];
  }
}

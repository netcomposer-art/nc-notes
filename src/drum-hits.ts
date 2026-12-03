/**
 * Drum hits as a modulation source (0.21.0; Peter, 2026-12-03: "make PETRA a modulation source so I can tie a filter
 * open/close to the kick or a note change to the hi hat"; mockup "PETRA — the drums as a modulation source", approved).
 *
 * A drum instrument (PETRA) tells the Studio each hit it is about to play, with its beat, ahead of time (`hits`
 * messages). Every instrument keeps them in a `HitTrack` and reads a value from them on its own clock, so the shape
 * lands on the drum's beat, in phase, with no lag. Pure, and safe on an audio thread: `value` allocates nothing.
 *
 *  - Hit: on each hit the value jumps to the hit's strength (its velocity, weighted by Velocity) and falls back to 0
 *    over Decay beats. 0…1.
 *  - Step: each hit picks a value and holds it to the next hit. Random (the same in every instrument: seeded by the
 *    voice and the beat), Up or Up-down through `steps` values, counted from each bar's first hit. −1…1.
 *
 * Sources are named by the voice, not by an instance or a pad (`hits:kick`), so a sound saved with one keeps working
 * with another kit, pattern or Studio. Every drum instrument in the Studio feeds the same track.
 */

export type DrumVoice =
  | 'kick' | 'rim' | 'snare' | 'clap' | 'hat' | 'tom' | 'hatOpen' | 'crash' | 'ride' | 'metal' | 'shaker';
export type HitVoice = DrumVoice | 'any';

/** PETRA's voices, in its order, with their General MIDI drum notes. */
export const DRUM_VOICES: readonly { id: DrumVoice; label: string; note: number }[] = [
  { id: 'kick', label: 'Kick', note: 36 },
  { id: 'snare', label: 'Snare', note: 38 },
  { id: 'clap', label: 'Clap', note: 39 },
  { id: 'hat', label: 'Hat closed', note: 42 },
  { id: 'hatOpen', label: 'Hat open', note: 46 },
  { id: 'rim', label: 'Rim', note: 37 },
  { id: 'tom', label: 'Tom', note: 45 },
  { id: 'crash', label: 'Crash', note: 49 },
  { id: 'ride', label: 'Ride', note: 51 },
  { id: 'metal', label: 'Metal', note: 56 },
  { id: 'shaker', label: 'Shaker', note: 70 },
];
const VOICE_IDS = new Set<string>(DRUM_VOICES.map(v => v.id));
export const isDrumVoice = (v: unknown): v is DrumVoice => typeof v === 'string' && VOICE_IDS.has(v);
export const isHitVoice = (v: unknown): v is HitVoice => v === 'any' || isDrumVoice(v);

/** A modulation source id for a voice: `hits:kick`, `hits:any`. */
export const HIT_SOURCE_PREFIX = 'hits:';
export const hitSourceId = (voice: HitVoice) => `${HIT_SOURCE_PREFIX}${voice}`;
/** The voice a source id names, or null (not a hits source). */
export function hitSourceVoice(id: unknown): HitVoice | null {
  if (typeof id !== 'string' || !id.startsWith(HIT_SOURCE_PREFIX)) return null;
  const v = id.slice(HIT_SOURCE_PREFIX.length);
  return isHitVoice(v) ? v : null;
}
/** "Kick", "Any hit". */
export const hitVoiceLabel = (voice: HitVoice) =>
  voice === 'any' ? 'Any hit' : DRUM_VOICES.find(v => v.id === voice)?.label ?? voice;
/** How a source list names it: "PETRA · Kick". */
export const hitSourceLabel = (voice: HitVoice) => `PETRA · ${hitVoiceLabel(voice)}`;

export type HitShapeKind = 'hit' | 'step';
export type HitStepMode = 'random' | 'up' | 'up-down';
export interface HitShape {
  shape: HitShapeKind;
  /** Hit: beats to fall back to (about) zero. One of HIT_DECAYS. */
  decay: number;
  /** Hit: 0–1, how much each hit's velocity sets its height (0: every hit full, 1: a soft hit lifts less). */
  velocity: number;
  /** Step: how each hit picks its value. */
  step: HitStepMode;
  /** Step: 2–16 values (Up and Up-down walk through them; Random picks among them). */
  steps: number;
}
export const HIT_DECAYS: readonly { beats: number; label: string }[] = [
  { beats: 1 / 16, label: '1/64' }, { beats: 1 / 8, label: '1/32' }, { beats: 1 / 4, label: '1/16' },
  { beats: 1 / 2, label: '1/8' }, { beats: 1, label: '1/4' }, { beats: 2, label: '1/2' }, { beats: 4, label: '1 bar' },
];
export const HIT_STEP_MODES: readonly { id: HitStepMode; label: string }[] = [
  { id: 'random', label: 'Random' }, { id: 'up', label: 'Up' }, { id: 'up-down', label: 'Up-down' },
];
export const HIT_MIN_STEPS = 2;
export const HIT_MAX_STEPS = 16;
export const DEFAULT_HIT_SHAPE: HitShape = { shape: 'hit', decay: 1 / 2, velocity: 1, step: 'random', steps: 8 };

/** Any input in, a usable shape out. A decay between the named ones snaps to the nearest. */
export function sanitizeHitShape(raw: unknown): HitShape {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_HIT_SHAPE;
  let decay = d.decay;
  if (typeof r.decay === 'number' && Number.isFinite(r.decay) && r.decay > 0) {
    let best = Infinity;
    for (const x of HIT_DECAYS) {
      const dist = Math.abs(Math.log(x.beats / r.decay));
      if (dist < best) { best = dist; decay = x.beats; }
    }
  }
  const steps = typeof r.steps === 'number' && Number.isFinite(r.steps)
    ? Math.max(HIT_MIN_STEPS, Math.min(HIT_MAX_STEPS, Math.round(r.steps))) : d.steps;
  return {
    shape: r.shape === 'step' ? 'step' : 'hit',
    decay,
    velocity: typeof r.velocity === 'number' && Number.isFinite(r.velocity) ? Math.max(0, Math.min(1, r.velocity)) : d.velocity,
    step: HIT_STEP_MODES.some(m => m.id === r.step) ? r.step as HitStepMode : d.step,
    steps,
  };
}
export const hitDecayLabel = (beats: number) => HIT_DECAYS.find(d => d.beats === beats)?.label ?? `${beats} beats`;
/** A shape's value range: Hit 0…1, Step −1…1 (the band a moved slider shows). */
export const hitRange = (s: Pick<HitShape, 'shape'>): [number, number] => (s.shape === 'hit' ? [0, 1] : [-1, 1]);

/** One hit: its beat on the Studio's clock, its voice, its strength 0–1. */
export interface Hit {
  beat: number;
  voice: DrumVoice;
  velocity: number;
}
/**
 * The hits bus's messages (nc-studio `hitsOut` / `onHits`). `hits`: hits about to play, each once (a sender never
 * sends a hit twice). `to`: the sender has told every hit before this beat (it may be absent). `hits-off`: drop the
 * hits from `atBeat` on (else all): the clock stopped or jumped.
 */
export type HitsMessage =
  | { v: 1; kind: 'hits'; events: Hit[]; to?: number }
  | { v: 1; kind: 'hits-off'; atBeat?: number };
export const HITS_MAX_EVENTS = 512;

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** A foreign message checked: a fresh, usable copy, or null. Bad events are dropped, the rest kept. */
export function sanitizeHitsMessage(raw: unknown): HitsMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return null;
  if (r.kind === 'hits-off') {
    if (r.atBeat === undefined) return { v: 1, kind: 'hits-off' };
    return finite(r.atBeat) ? { v: 1, kind: 'hits-off', atBeat: r.atBeat } : null;
  }
  if (r.kind !== 'hits' || !Array.isArray(r.events) || r.events.length > HITS_MAX_EVENTS) return null;
  const events: Hit[] = [];
  for (const e of r.events) {
    if (!e || typeof e !== 'object') continue;
    const x = e as Record<string, unknown>;
    if (!finite(x.beat) || !isDrumVoice(x.voice) || !finite(x.velocity)) continue;
    events.push({ beat: x.beat, voice: x.voice, velocity: Math.max(0, Math.min(1, x.velocity)) });
  }
  return finite(r.to) ? { v: 1, kind: 'hits', events, to: r.to } : { v: 1, kind: 'hits', events };
}

/** The same pseudo-random −1…1 for the same voice and beat, in every instrument. */
function hitRandom(voice: HitVoice, beat: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < voice.length; i++) h = Math.imul(h ^ voice.charCodeAt(i), 0x01000193);
  h = (h ^ Math.imul(Math.round(beat * 96) | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 0xffffffff;
}

/** A Hit's height falls to about 5% over its Decay. */
const FALL = 3;
/** Hits are kept this many beats behind the newest. */
export const HIT_KEEP_BEATS = 32;
const MAX_PER_VOICE = 1024;
const EPS = 1e-6;

/** Every hit heard, by voice (plus "any"), sorted by beat. */
export class HitTrack {
  private readonly lists = new Map<HitVoice, Hit[]>();
  /** Bumped on every change (a UI repaints when it moves). */
  version = 0;

  /** Take a checked message's hits (or an off). */
  take(message: HitsMessage): void {
    if (message.kind === 'hits-off') this.clear(message.atBeat);
    else this.add(message.events);
  }

  /** The newest beat heard. */
  private newest = -Infinity;

  add(events: readonly Hit[]): void {
    if (!events.length) return;
    // A hit far behind the newest: the clock started again from an earlier beat. What was heard is from before.
    if (events.some(e => e.beat < this.newest - HIT_KEEP_BEATS)) this.clear();
    let newest = this.newest;
    for (const e of events) {
      this.insert(e.voice, e);
      this.insert('any', e);
      if (e.beat > newest) newest = e.beat;
    }
    // Forget what is long past.
    for (const list of this.lists.values()) {
      let cut = 0;
      while (cut < list.length && list[cut].beat < newest - HIT_KEEP_BEATS) cut++;
      if (list.length - cut > MAX_PER_VOICE) cut = list.length - MAX_PER_VOICE;
      if (cut) list.splice(0, cut);
    }
    this.newest = newest;
    this.version++;
  }

  /** Drop the hits from `atBeat` on (else all). */
  clear(atBeat?: number): void {
    if (atBeat === undefined) this.newest = -Infinity;
    for (const [voice, list] of this.lists) {
      if (atBeat === undefined) this.lists.delete(voice);
      else {
        let i = list.length;
        while (i > 0 && list[i - 1].beat >= atBeat - EPS) i--;
        list.length = i;
      }
    }
    this.version++;
  }

  private insert(voice: HitVoice, e: Hit): void {
    let list = this.lists.get(voice);
    if (!list) this.lists.set(voice, list = []);
    let i = list.length;
    while (i > 0 && list[i - 1].beat > e.beat + EPS) i--;
    const prev = list[i - 1];
    // The same beat twice (two drums on one step under "any", or a resend): keep the stronger.
    if (prev && Math.abs(prev.beat - e.beat) <= EPS) {
      if (e.velocity > prev.velocity) list[i - 1] = { ...prev, velocity: e.velocity };
      return;
    }
    list.splice(i, 0, { beat: e.beat, voice: e.voice, velocity: e.velocity });
  }

  /** The index of the last hit at or before `beat` in `list`, or −1. */
  private static lastAt(list: readonly Hit[], beat: number): number {
    let lo = 0, hi = list.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].beat <= beat + EPS) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  /** The value of `voice` under `shape` at `beat`: Hit 0…1, Step −1…1; 0 before any hit. */
  value(voice: HitVoice, shape: HitShape, beat: number): number {
    const list = this.lists.get(voice);
    if (!list || !list.length) return 0;
    const i = HitTrack.lastAt(list, beat);
    if (i < 0) return 0;
    const h = list[i];
    if (shape.shape === 'hit') {
      const height = 1 - shape.velocity + shape.velocity * h.velocity;
      const t = (beat - h.beat) / Math.max(1e-3, shape.decay);
      return height * Math.exp(-FALL * t);
    }
    const n = Math.max(HIT_MIN_STEPS, Math.min(HIT_MAX_STEPS, Math.round(shape.steps)));
    let k: number;
    if (shape.step === 'random') k = Math.min(n - 1, Math.floor(hitRandom(voice, h.beat) * n));
    else {
      // Counted from the bar's first hit (4-beat bars from beat 0), so every instrument counts alike.
      const barStart = Math.floor(h.beat / 4 + EPS) * 4;
      let c = 0;
      for (let j = i - 1; j >= 0 && list[j].beat >= barStart - EPS; j--) c++;
      if (shape.step === 'up') k = c % n;
      else {
        const period = 2 * (n - 1);
        const p = c % period;
        k = p < n ? p : period - p;
      }
    }
    return n > 1 ? (k / (n - 1)) * 2 - 1 : 0;
  }

  /** Hits of `voice` in [from, to), for a view. */
  between(voice: HitVoice, from: number, to: number): Hit[] {
    const list = this.lists.get(voice);
    if (!list) return [];
    return list.filter(h => h.beat >= from - EPS && h.beat < to - EPS);
  }

  /** How many hits `voice` had in the 4 beats before `beat` (the source list's "5 / bar"). */
  perBar(voice: HitVoice, beat: number): number {
    return this.between(voice, beat - 4, beat).length;
  }

  /** Every voice heard in the 4 beats before `beat`, in PETRA's order. */
  heard(beat: number): DrumVoice[] {
    return DRUM_VOICES.filter(v => this.perBar(v.id, beat) > 0).map(v => v.id);
  }
}

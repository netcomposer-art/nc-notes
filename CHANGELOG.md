# Changelog

## [0.21.0] - 2026-12-03

Drum hits as a modulation source (Peter, 2026-12-03: "make PETRA a modulation source so I can tie a filter open/close
to the kick or a note change to the hi hat"; mockup "PETRA — the drums as a modulation source", approved). Nothing
else changes.

- `drum-hits.ts`: `DRUM_VOICES` (PETRA's eleven, with their GM notes), source ids `hits:<voice>` and `hits:any`
  (`hitSourceId`, `hitSourceVoice`, `hitSourceLabel`). `HitShape` (Hit: Decay, Velocity; Step: Random / Up /
  Up-down over 2–16 steps), `sanitizeHitShape`, `HIT_DECAYS`, `hitRange`. The hits bus's messages (`hits`,
  `hits-off`), `sanitizeHitsMessage`. `HitTrack`: every hit heard, by voice; `value(voice, shape, beat)` (Hit 0…1,
  Step −1…1; no allocation, so it runs on an audio thread), `perBar`, `heard`, `between`.
- `ArpLane.stepAt(beat, spanBeats)`: a step clocked by the host (VANE: a lane that steps on each hi-hat). Gate is a
  share of the gap; Density is each step's chance. The lane keeps its place.

## [0.20.0] - 2026-12-02

Global LFO Amount and Offset (Peter, 2026-12-02: "Need a way to control the amplitude for each LFO wave"; mockup
"Global LFOs — Amount and Offset", approved). An LFO without them plays exactly as in 0.19.0.

- `GlobalLfo.amount` (0–1, how far it swings) and `offset` (−1…1, where it swings around); `sanitizeGlobalLfos`
  keeps them (absent: 1 and 0). `lfoValue` returns `offset + amount × wave`, held to −1…1. `lfoShape(lfo, v)`,
  `lfoRange(lfo)`. `lfoSummary` adds them when set ("Sine 0.25 Hz · 50% +50%").

## [0.19.0] - 2026-12-02

Global LFOs (Peter, 2026-12-02: "a global LFO source that can be tapped into by every instrument"). Nothing else
changes.

- `GlobalLfos` / `GlobalLfo` (wave, Hz or Sync, Grid), `sanitizeGlobalLfos`, `DEFAULT_GLOBAL_LFOS`, `LFO_WAVES`,
  `LFO_SYNC`, `LFO_GRIDS`. `lfoValue(lfo, index, { beat, seconds, bpm })` (−1…1): every instrument computes the same
  value from the settings and its clock (Hz on audio seconds, Sync on beats, Grid holds on beat steps, random waves
  seeded by LFO and cycle). `waveAt`, `lfoRandom`, `lfoSummary`.

## [0.18.0] - 2026-12-02

For VANE's Drone lane (Peter, 2026-12-02: "tempo adjust … half note to stutter speed"). A lane playing a named rate
plays exactly as in 0.17.0.

- `ArpLane` takes any rate from a whole note to a 1/128 (`interval` 1–128 steps per whole note), not only the named
  rates, so a rate can stutter (1/64, 1/128) or glide (Free). `laneInterval(v)`, `LANE_MIN_INTERVAL`,
  `LANE_MAX_INTERVAL`. Out of range or not a number: the default, as before.

## [0.17.0] - 2026-12-01

For VANE (Peter, 2026-12-01: "let's start trying things"; each lane picks its Shape's orders so Blossom Down and the
rest are reachable). No change to any note stream; a lane without `shapes` plays exactly as in 0.16.0.

- `ArpLaneSettings.shapes`: the 2–4 orders Shape moves through, left to right (default `LANE_SHAPES`).
  `LANE_SHAPE_ORDERS`: the orders allowed (every arp order but Off and Euclidean).
- `ArpLane.seek(beat)`: the host's clock moved (a Play from an earlier bar); the next step is the grid line there and
  the counts are kept.

## [0.16.0] - 2026-12-01

For VANE, the new arp module (Peter, 2026-12-01: "Go with A and start building"): an arp that never restarts. No
change to any existing note stream (the golden test still replays ASTRID's streams exactly); the contract stays v1.

- `ArpLane` (`arp-lane.ts`): a note pool plus continuous settings (Shape 0–1 across Up, Up/Down, Converge, Random;
  Density 0–1 spread evenly over the bar; Range 1–4 octaves with a fractional top octave; Rotate; Gate; Velocity;
  rate) as steps on the host's beat grid. Steps taken and notes played never reset: a setting, a new pool or a new
  rate lands on the next step. A new rate takes the next line of its grid. Seeded by default.
- Time signature per lane (Peter, 2026-12-01: "add time signature as an adjustable param in VANE"): `barBeats`
  (1–16) over `beatUnit` (2, 4, 8, 16), default 4/4. Density spreads over the lane's own bar; `accent` (0–1) lifts
  its first step. Bars count from beat 0, so a 5/4 lane against the Studio's 4/4 meets it again every 5 bars. Each
  step reports its `bar` and `downbeat`.
- `sanitizeLane`, `DEFAULT_LANE`, `laneBarLength`, `LANE_SHAPES`, `LANE_BEAT_UNITS`, `LANE_MAX_BAR_BEATS`,
  `LANE_MAX_NOTES`, `LANE_MAX_OCTAVES`.

## [0.15.0] - 2026-11-27

For LUPA's pattern passes (Peter, 2026-11-27: "one pass per pattern"): PETRA's "Warehouse" has a chance step, so each
lap's hits differ and LUPA made a pass every lap. A pattern note can now name the pattern as written, so a recorder
knows those laps are the same pattern. No change to any note stream; the contract stays v1. A receiver from before
drops the field (and compares notes, as before).

- Contract: `PlayedNote.form` (pattern notes only, 1–`MAX_PATTERN_FORM` (64) characters, opaque: compare only).
  Checked and copied by `parseNotesMessage`.

## [0.14.0] - 2026-11-26

For LUPA's Normalize (Peter, 2026-11-26: "I like your recommendations"): a voice pass can play at the recorder's
Normalize level, every voice pass the same loudness. No change to any note stream; the contract stays v1. A receiver
from before drops the new fields (the take plays as recorded).

- Contract: `TakeEvent.normalize` (controls: true plays the take at its Normalize level, on top of `gain`) and
  `TakeEvent.normalizeDb` (played: the Normalize gain the recorder measured, dB, `MIN_TAKE_NORMALIZE_DB`–
  `MAX_TAKE_NORMALIZE_DB`, −60 to +24). Both checked and copied by `parseNotesMessage`.

## [0.13.0] - 2026-11-24

For the voice pass (Peter, 2026-11-24: "build w your recs"): LUCY's Record, while LUPA jams, records the next whole
loop as a voice pass and LUPA goes back to Play after it; LUPA's "+ Voice" does the same. No change to any note
stream; the contract stays v1. A new control type, which a receiver from before refuses with its message (`bad type`).

- Contract: `VoiceEvent` (`type: 'voice'`, id, beat, `state`: `VOICE_STATES`, with `lengthBeats`, `pass` (1–
  `MAX_VOICE_PASS`), `take` and `peaks` as the state needs). Played from the recorder: `ask`, `cancel`, `recording`,
  `quiet`, `undo`; as a control from LUPA: `armed` (needs `lengthBeats`), `cancel`, `added`, `undone`. `undo` and
  `undone` need their `take`. A `ControlEvent`, so `controlEventError` / `playedEventError` check it and
  `parseNotesMessage` copies it. Never a sound (`playedSound`).
- Docs: `lap` is announced for every lap while LUPA jams (Play or Record); a recorder no longer records a lap by
  itself.

## [0.12.0] - 2026-11-21

For LUPA's Wait start (Peter, 2026-11-21: "Build it"): Jam waits for the first sound from any instrument, and the
Rhythm's and the Bass's patterns become pattern passes. No change to any note stream; the contract stays v1. A
receiver from before drops the new fields and refuses `sound` with its message (`bad type`).

- Contract: `PlayedNote.pattern` (true: the instrument's own pattern played it; on and off; reported at most
  `PATTERN_AHEAD_BEATS` ahead) and `PlayedNote.stopped` (true: played while the Studio's clock was stopped; never with
  `pattern`). `SoundEvent` (`type: 'sound'`, id, beat, optional `stopped`): an instrument began to sound by itself
  (LUCY's mic past its threshold); played only, never a control.
- `playedSound(events)`: a played report's first sound (a note-on or a `sound`), its beat and whether it was stopped
  or from a pattern; null when there is none.

## [0.11.0] - 2026-11-20

For LUPA's knob passes (Peter, 2026-11-20: "build knob passes"; the Song Looper spec's control automation, decision 3).
No change to any note stream; the contract stays v1. A new control type, which a receiver from before refuses with its
message (`bad type`): an instrument sends `param` in a `played` message of its own (never with its notes), and LUPA
sends param controls to that instrument only.

- Contract: `ParamEvent` (`type: 'param'`, id, beat, `param` (the instrument's stable id for a knob, 1–`MAX_PARAM_ID`
  of letters, digits, `.`, `-`, `_`), `value` (0–1 along the knob's travel)). Played: a hand move, with `label` and
  `text` (what the player sees, 1–`MAX_PARAM_LABEL`) and `from` (the value before the move). As a control: set at the
  beat, with an optional `glide` (beats, at most `MAX_PARAM_GLIDE_BEATS`) from the point before. A `ControlEvent`, so
  `controlEventError` / `playedEventError` check it and `parseNotesMessage` copies it.
- `ParamLanes`: an instrument's side of param controls. Idempotent by source and id; `off(source, atBeat)`;
  `hand(param)` drops what waits for a knob moved by hand (your hand wins); `values(beat)` gives each knob's value at
  a beat (glides part-way), only those that changed. `NotesInbox.params` holds one: param controls go there, never to
  `takeControls`; the inbox's `off` and `clear` reach it.

## [0.10.0] - 2026-11-12

For LUPA's Mute and Solo (Peter, 2026-11-12: a long sample from a muted pass kept playing to its end). No change to
any note stream; the contract stays v1. A new message kind, which a receiver from before drops as unknown.

- Contract: `release` (`releaseMessage(source, ids)`, at most `MAX_RELEASE_IDS` ids): release these sounding notes
  now, by event id; the rest of the source keeps playing. `NotesInbox.receive` drops the waiting events with those ids.

## [0.9.0] - 2026-11-11

For LUPA's voice pass rows (v1b). No change to any note stream; the contract stays v1.

- Contract: `TakeEvent.peaks` (at most `MAX_TAKE_PEAKS` values 0–1): a kept take's loudness across it, for display.
  Checked by `controlEventError` / `playedEventError`, copied by `parseNotesMessage`.
- Docs: a take control's `lengthBeats` is the whole take; it plays from `offsetBeats` into it to its end.

## [0.8.0] - 2026-11-11

For LUPA's pass rows (Peter, 2026-11-11: show a NYX pass's sample names). No change to any note stream; the contract
stays v1. A new optional field, which a receiver from before ignores (its checked copy drops it).

- Contract: `PlayedNote.name` (on only, 1–`MAX_SOUND_NAME` characters): the sound's name as the player sees it, a NYX
  pad's sample. For display; nothing needs it to play. `playedEventError` checks it; `parseNotesMessage` keeps it.

## [0.7.0] - 2026-11-11

For LUPA's voice laps (v1b; decision 14 of the Song Looper spec revision 2): LUCY records the mic one lap at a time,
and LUPA plays the laps it kept. No change to any note stream (the golden test still replays ASTRID's 255 streams
exactly). The contract stays v1: a new control type, which a receiver from before refuses with its message (`bad
type`): LUPA sends take controls to LUCY only (the Studio's targeted send), so no other receiver sees one.

- Contract: `TakeEvent` (`type: 'take'`, id, beat, `take` (the audio's name in the recorder's store), `lengthBeats`
  (above 0, at most `MAX_TAKE_BEATS`), and for controls `gain` (0–`MAX_TAKE_GAIN`) and `offsetBeats`). A
  `ControlEvent`, so `played` (LUCY: a lap kept) and `controls` (LUPA: play it) carry it; `controlEventError` checks it.
- Contract: `LapEvent` (`type: 'lap'`, id, beat, `lengthBeats`): LUPA announces each lap ahead, as a control to LUCY
  only, so an armed LUCY records it; an `off` drops the laps not begun.

## [0.6.0] - 2026-11-10

For the Song Looper (step 1 of its build; spec revision 2, approved by Peter 2026-11-10): instruments report what is
played on them by hand, and the Looper plays it back. No change to any note stream (the golden test still replays
ASTRID's 255 streams exactly). The contract stays v1: two new message kinds, which a receiver from before drops as
unknown, and two new optional fields, which it ignores.

- Contract: `played` (`playedMessage(source, events)`), from an instrument to the Studio: `PlayedNote` (`on` and `off`
  with one id, the beat the player heard, MIDI note, velocity, a pad's `slice`), `SlotEvent` (a slot recalled by hand,
  1–`MAX_SLOT`) and `ChordPadEvent` (a CALLIOPE chord pad latched, 1–16, or let go, null). `playedEventError` says what
  is wrong with one.
- Contract: `controls` (`controlsMessage(source, events)`): slot and chord-pad changes to make at their beats, sent
  ahead and idempotent by id like notes. `NotesInbox` keeps them (`controlsSize`, `takeControls(due)`); an `off`
  drops the waiting ones; `prune` drops past ones. `controlEventError` checks one.
- Contract: `NotesRoute.layer` (optional): the source adds to what the instrument plays, so its own generator and keys
  keep playing. `NotesInbox.standsAside` is true only while a route that isn't a layer plays it (`active` is
  unchanged: any route). A receiver from before ignores `layer` and stands aside.
- Pads as notes: `padNote(pad)` and `padOfNote(note)` (pads 1–16 are MIDI 36–51, `PAD_NOTE_BASE`), and
  `WireNote.slice` (optional, 0–`MAX_SLICE`) for a pad's slice.
- `PitchFollower` ignores `played` and `controls` (no pitch in them), even from the source it follows.

## [0.5.0] - 2026-11-05

For CALLIOPE: a pad clicked while the Studio is stopped is heard at once (Peter, 2026-11-05: he clicked a pad, heard
nothing and thought it was broken). No change to any note stream (the golden test still replays ASTRID's 255 streams
exactly). The contract stays v1: one new message kind, which a receiver from before drops as unknown (nothing plays
there, nothing else changes).

- Contract: `audition` (`auditionMessage(source, events, holdSec)`): routed notes played now, once, each held
  `holdSec` (at most `MAX_AUDITION_HOLD_SEC`, 8 s; at most `MAX_AUDITION_NOTES`, 64) and released; `startBeat` and the
  gate are not read. A newer audition from the same source releases the one before; an `off` releases it too.
  `NotesInbox` takes it and keeps nothing.
- `auditionEvents(settings, hit?)`: the chord a pad would play, as one Block hit (the generator's voicing; no arp,
  progression, strum or colour tone), at beat 0. `AUDITION_HOLD_SEC` (1.5 s) is the default hold.

## [0.4.1] - 2026-11-05

- `PitchFollower`: a Stop (`off` 'stop' with no beat) keeps the timeline until the next run (an off for the target
  or a new route still ends it). An instrument's clock stops a moment after the source hears it: a Bass step already
  on its way at the Stop played its own note; now it plays the root at its beat. Found by nc-studio's pitch-timing
  test.

## [0.4.0] - 2026-11-05

For CALLIOPE (stage 4): OLIVE Bass and NYX keep their own rhythm and take the pitch. No change to any note stream (the
golden test still replays ASTRID's 255 streams exactly). The contract stays v1: one new optional field.

- `follow.ts`: `PitchFollower`, the receiving side for an instrument that takes only the pitch: it keeps the followed
  source's chords as a timeline and answers `rootAt(beat)`; `points(fromBeat)` hands the timeline to an audio thread.
  Follows the first route; a newer run replaces the timeline, an older run's events are ignored; `off` 'restart'
  cuts without a gap, any other `off` ends the chord. `followPitch(root, { low, transpose })` places a root's pitch
  class in the octave from `low` and adds the transpose's whole octaves (Bass: E1 to D#2; NYX: a pad's own note −6 …
  +5).
- `routeRole` moved to `route.ts` (still exported from `events.ts` and the index): the contract no longer imports the
  chord tables, so an instrument that imports `follow.ts` or `contract.ts` directly bundles only those (OLIVE Bass:
  about 3 kB gz less).
- `ChordTrack.cut(atBeat)` (a resend from that beat: the chord before it holds, no gap) and `ChordTrack.points()`.
- Contract: `NotesRoute.transpose` (optional, whole semitones, at most ±48: what the source moved this target's notes
  by, CALLIOPE's Octave × 12). A receiver from before ignores it. `runOfId(id)` reads a `noteId`'s run.

## [0.3.0] - 2026-11-04

For CALLIOPE (stage 3): changes heard on the next beat. No change to any note stream (the golden test still replays
ASTRID's 255 streams exactly).

- `NoteGenerator.clone(options?)`: a copy that goes on exactly where the generator is (grid, step counter, progression
  place and pending jump, voicing memory, bar style position, event serials). A host keeps copies as snapshots and plays
  a change from a beat it has already sent: restore the snapshot, play up to the change beat, change, play on (same
  ids for what didn't change, so the resend is safe). `options` may replace the settings source and random functions.
- Contract (docs only, no shape change): an `off` with reason `'restart'` and `atBeat` is a resend from that beat:
  receivers drop what waits from there; notes already sounding keep their length.

## [0.2.0] - 2026-11-04

The notes contract and the Bass rule (CALLIOPE stage 2). No change to any note stream (the golden test still
replays ASTRID's 255 streams exactly).

- `contract.ts`: the notes contract v1 (`NOTES_VERSION`): `WireNote`, `NotesMessage` (`notes`, `off`, `routes`),
  `NotesRoute`; `noteId`, `routeForTarget`; `notesMessage`, `offMessage`, `routesMessage`; `notesMessageError`,
  `parseNotesMessage`; `NotesInbox` (idempotent by id, start order, off, prune).
- `chord-track.ts`: `ChordTrack` (`chordAt`, `pitchAt`, `off`, `prune`), `chordAt` and `pitchAt` on a list, `inOctave`:
  the Bass keeps its rhythm and takes the root of the chord sounding at each of its steps.

## [0.1.0] - 2026-11-04

First release: ASTRID's Note Generator logic, moved out of ASTRID (psemmelhack/NetComposer-Synth at 51adba6)
unchanged, plus the generator as a clock-free state machine.

- `NoteGenerator`: start, the step API (`nextBeat`, `stepHit`, `advance`, `barHits`, …) and `window(toBeat)`.
- `NoteEvent`, `hitEvents`, `placeHit`, `routeRole` (chord, root, top).
- From ASTRID, unchanged: `chords.ts`, `comp.ts`, `chord-pads.ts`, `key-arp.ts`, `rates.ts`, `notes.ts`
  (`generateNotes` now takes `GeneratorSettings`), `chord-pad-timing.ts`.
- `GeneratorSettings`, `DEFAULT_GENERATOR_SETTINGS`, `seededRandom`.
- Golden test: 255 of ASTRID's recorded note streams, replayed exactly.

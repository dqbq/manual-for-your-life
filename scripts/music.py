#!/usr/bin/env python3
"""Original procedural background score for "You Found the Manual for Your Life".

Generates a stereo 44.1 kHz 16-bit WAV with numpy only (no samples, no
borrowed music). The score is composed as fixed motifs / chord progressions
mapped onto the film's shot timings, following the emotional arc:

    title      sparse wonder motif over a soft swell
    shots 1-2  wonder / curiosity      sparse piano, D minor
    shots 3-4  amusement / disbelief   playful plucks, F major
    shots 5-7  obedience montage       gentle steady pulse, brighter
    shot  8    warm cafe romance      warm major pad, melody lifts
    shots 9-10 silence / regret        music thins and drops away
    shot  11   blank-page tension      unresolved, sparse
    shot  12   blank-page tension      thinner still
    shot  13   revelation              wonder returns, first bell hint
    shots 14-15 hopeful pencil/hello   hopeful D major, soft bell motif
    shot  16   comic rush              quick playful plucks
    shot  17   joyful release          full warm resolution
    end card   resolve and fade

Voices: piano-like decaying harmonics, detuned string-pad chords, soft
sine bass, occasional inharmonic bell. Every voice has attack/release
ramps and decays ring across section boundaries, so sections crossfade
naturally with no clicks. Deterministic: a fixed seed drives only tiny
velocity/timing humanisation, so the same timings always render the
same file.

Peak is normalised to 0.5 (-6 dBFS peak, RMS far lower) so the score
sits well below the narration when mixed.

Usage:
    python3 scripts/music.py --timings audio/timings.json --out music.wav

timings.json shape:
    {"title": 2.4, "end": 3.4,
     "shots": [{"id": 1, "start": 0, "duration": 5.5, "caption": "..."},
               ... 17 shots, film body ~82 s ...]}

Total duration = title + film body + end card.
"""

import argparse
import json
import math
import os
import sys
import wave

import numpy as np

SR = 44100
SEED = 20261231
PEAK_TARGET = 0.5


# --------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------

def midi_freq(midi):
    return 440.0 * 2.0 ** ((midi - 69) / 12.0)


def raised_cosine(n):
    """0 -> 1 smooth ramp of length n samples."""
    if n <= 1:
        return np.ones(max(n, 0))
    x = np.linspace(0.0, 1.0, n)
    return 0.5 - 0.5 * np.cos(np.pi * x)


class Score:
    """Stereo float buffer that voices render into additively."""

    def __init__(self, duration, rng):
        self.duration = duration
        self.n = int(round(duration * SR))
        self.buf = np.zeros((self.n, 2), dtype=np.float64)
        self.rng = rng

    def add(self, start, mono, pan=0.0):
        """Add a mono voice at `start` seconds, equal-power panned.

        pan: -1 (left) .. +1 (right). Tails that run past the end of the
        buffer are truncated (the global fade-out covers that edge).
        """
        i0 = int(round(start * SR))
        if i0 >= self.n or len(mono) == 0:
            return
        if i0 < 0:
            mono = mono[-i0:]
            i0 = 0
        i1 = min(self.n, i0 + len(mono))
        seg = mono[: i1 - i0]
        angle = (pan + 1.0) * math.pi / 4.0
        self.buf[i0:i1, 0] += seg * math.cos(angle)
        self.buf[i0:i1, 1] += seg * math.sin(angle)

    def humanise(self, vel):
        """Tiny deterministic velocity jitter (+/-5%)."""
        return vel * float(self.rng.uniform(0.95, 1.05))

    def jitter_time(self, t, amount=0.008):
        return t + float(self.rng.uniform(-amount, amount))


# --------------------------------------------------------------------------
# Voices (all original synthesis; every envelope starts/ends at zero)
# --------------------------------------------------------------------------

def piano_tone(midi, dur, vel):
    """Piano-like tone: decaying harmonics with slight inharmonicity."""
    freq = midi_freq(midi)
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    # Higher notes decay faster, like a real piano.
    tau = min(2.8, max(0.55, 3.2 * (261.6 / freq) ** 0.45))
    sig = np.zeros(n)
    inharmonic_b = 0.0002
    for k in range(1, 7):
        fk = k * freq * math.sqrt(1.0 + inharmonic_b * k * k)
        if fk > SR * 0.45:
            break
        amp = 1.0 / (k ** 1.35)
        sig += amp * np.sin(2.0 * np.pi * fk * t) * np.exp(-t / (tau / (1.0 + 0.55 * (k - 1))))
    # Fast but click-free attack; gentle tail fade so truncation is silent.
    attack = raised_cosine(int(0.004 * SR))
    sig[: len(attack)] *= attack
    tail = min(n, int(0.08 * SR))
    sig[-tail:] *= raised_cosine(tail)[::-1]
    return vel * sig / 1.9


def pluck_tone(midi, dur, vel):
    """Bright, short pluck (pizzicato / muted-string character)."""
    freq = midi_freq(midi)
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    tau = 0.16
    sig = np.zeros(n)
    for k in range(1, 8):
        fk = k * freq
        if fk > SR * 0.45:
            break
        amp = 1.0 / (k ** 0.9)
        sig += amp * np.sin(2.0 * np.pi * fk * t) * np.exp(-t / (tau / (1.0 + 0.8 * (k - 1))))
    attack = raised_cosine(int(0.002 * SR))
    sig[: len(attack)] *= attack
    tail = min(n, int(0.03 * SR))
    sig[-tail:] *= raised_cosine(tail)[::-1]
    return vel * sig / 2.2


def bell_tone(midi, dur, vel):
    """Soft bell: inharmonic partials with a long, quiet decay."""
    freq = midi_freq(midi)
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    partials = [(1.0, 1.0, 2.6), (2.76, 0.45, 1.4), (5.40, 0.22, 0.7), (8.93, 0.10, 0.35)]
    sig = np.zeros(n)
    for ratio, amp, tau in partials:
        fk = ratio * freq
        if fk > SR * 0.45:
            continue
        sig += amp * np.sin(2.0 * np.pi * fk * t) * np.exp(-t / tau)
    attack = raised_cosine(int(0.003 * SR))
    sig[: len(attack)] *= attack
    tail = min(n, int(0.15 * SR))
    sig[-tail:] *= raised_cosine(tail)[::-1]
    return vel * sig / 1.8


def bass_tone(midi, dur, vel):
    """Soft sine bass with a whisper of second harmonic."""
    freq = midi_freq(midi)
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    sig = np.sin(2.0 * np.pi * freq * t) + 0.28 * np.sin(4.0 * np.pi * freq * t)
    # Slow-ish attack, release over the last third: no thump, no click.
    attack = raised_cosine(min(n, int(0.03 * SR)))
    sig[: len(attack)] *= attack
    release = min(n, max(int(0.25 * SR), n // 3))
    sig[-release:] *= raised_cosine(release)[::-1]
    # Gentle overall decay so repeated pulse notes breathe.
    sig *= np.exp(-t / max(dur * 1.4, 0.4))
    return vel * sig / 1.28


def pad_chord(score, start, midis, dur, vel, attack_s=1.1, release_s=1.6):
    """Detuned string-pad chord, rendered straight into the stereo buffer.

    Each note is two slightly detuned harmonic stacks panned a little
    apart; the slow attack/release makes consecutive chords (and
    sections) crossfade into each other.
    """
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    env = np.ones(n)
    a = min(n, int(attack_s * SR))
    r = min(n, int(release_s * SR))
    env[:a] *= raised_cosine(a)
    env[-r:] *= raised_cosine(r)[::-1]
    # Very slow breathing so the pad never feels frozen.
    env *= 0.92 + 0.08 * np.sin(2.0 * np.pi * 0.07 * t + 0.6)
    per_note = vel / max(1, len(midis))
    for idx, midi in enumerate(midis):
        freq = midi_freq(midi)
        pan = -0.45 + 0.9 * (idx / max(1, len(midis) - 1)) if len(midis) > 1 else 0.0
        for detune_cents, side_pan in ((-4.0, pan - 0.12), (4.0, pan + 0.12)):
            f = freq * 2.0 ** (detune_cents / 1200.0)
            sig = np.zeros(n)
            for k in range(1, 6):
                fk = k * f
                if fk > SR * 0.45:
                    break
                # Rolled-off harmonics = warm, string-like, stays under voice.
                sig += (1.0 / (k ** 2.1)) * np.sin(2.0 * np.pi * fk * t + 0.3 * k)
            score.add(start, per_note * 0.5 * env * sig / 1.45,
                      pan=max(-1.0, min(1.0, side_pan)))


# --------------------------------------------------------------------------
# Harmony. Chord = (bass midi, [pad midis], [arpeggio/melody pool midis])
# --------------------------------------------------------------------------

CHORDS = {
    # D minor world (wonder, regret, tension)
    "Dm9":    (38, [57, 60, 64, 65], [62, 65, 69, 72, 76]),
    "Dm7":    (38, [57, 60, 65],     [62, 65, 69, 72]),
    "Dm/C":   (48, [57, 60, 62, 65], [62, 65, 69, 72]),
    "Bbmaj7": (46, [58, 62, 65, 69], [62, 65, 69, 70, 74]),
    "Fmaj7":  (41, [57, 60, 64, 65], [60, 64, 65, 69, 72]),
    "A7":     (45, [57, 61, 64, 67], [61, 64, 67, 69, 73]),
    "A7sus":  (45, [57, 62, 64, 67], [62, 64, 67, 69, 74]),
    "Asus4":  (45, [57, 62, 64, 69], [62, 64, 69, 74]),
    "Cmaj7":  (48, [55, 59, 64, 67], [64, 67, 71, 72, 76]),
    "Gm7":    (43, [58, 62, 65, 67], [62, 65, 67, 70, 74]),
    # Unresolved blank-page colour: E natural grinding against Bb major.
    "Bb#11":  (46, [58, 64, 65, 69], [64, 69, 70, 76]),
    # D major world (hope, hello, release) -- the minor key finally lifts.
    "D":      (38, [57, 62, 66, 69], [62, 66, 69, 74, 78]),
    "Dadd9":  (38, [57, 62, 64, 66], [62, 66, 69, 74, 76]),
    "A/C#":   (49, [57, 61, 64, 69], [61, 64, 69, 73, 76]),
    "Bm":     (47, [59, 62, 66, 69], [62, 66, 71, 74]),
    "G":      (43, [59, 62, 67, 71], [62, 67, 71, 74, 79]),
    "A":      (45, [57, 61, 64, 69], [61, 64, 69, 73, 76]),
}

# --------------------------------------------------------------------------
# Sections. `shots` selects the time window from timings.json (title/end
# are special). `melody` is an explicit motif: (beat in cycle, midi,
# velocity, kind) where one cycle = len(chords) bars of 4 beats; it
# repeats while the section lasts. `gain` ramps (start, end) across the
# section -- that is how 9-10 thin out and 17 swells.
# --------------------------------------------------------------------------

SECTIONS = [
    # Wonder / curious: sparse piano arpeggios, lots of air.
    dict(shots=(1, 2), style="sparse_arp", beat=0.72,
         chords=["Dm9", "Bbmaj7", "Fmaj7", "A7sus"],
         pad=0.16, bass=0.20, note_vel=0.30, gain=(0.9, 1.0),
         melody=[(0.0, 74, 0.34, "piano"), (3.5, 69, 0.26, "piano"),
                 (8.0, 72, 0.30, "piano"), (11.5, 76, 0.28, "piano")]),
    # Amusement / disbelief: playful plucks with rests and octave hops.
    dict(shots=(3, 4), style="pluck", beat=0.46,
         chords=["Fmaj7", "Cmaj7", "Dm7", "Bbmaj7"],
         pad=0.10, bass=0.16, note_vel=0.26, gain=(1.0, 1.0),
         melody=[(0.0, 77, 0.24, "pluck"), (1.5, 72, 0.20, "pluck"),
                 (4.0, 76, 0.24, "pluck"), (5.5, 79, 0.22, "pluck"),
                 (8.0, 74, 0.22, "pluck"), (10.5, 70, 0.20, "pluck")]),
    # Obedience montage: a gentle, regular pulse -- following the book.
    dict(shots=(5, 6, 7), style="pulse", beat=0.52,
         chords=["Fmaj7", "Cmaj7", "Dm7", "Bbmaj7"],
         pad=0.15, bass=0.20, note_vel=0.20, gain=(0.95, 1.05),
         melody=[(0.0, 72, 0.24, "piano"), (4.0, 71, 0.22, "piano"),
                 (8.0, 74, 0.24, "piano"), (12.0, 70, 0.22, "piano")]),
    # Warm cafe romance: full major pad, melody lifts and lingers.
    dict(shots=(8,), style="melody", beat=0.68,
         chords=["Fmaj7", "Dm7", "Bbmaj7", "Cmaj7"],
         pad=0.24, bass=0.20, note_vel=0.22, gain=(1.0, 1.05),
         melody=[(0.0, 69, 0.30, "piano"), (2.0, 72, 0.32, "piano"),
                 (4.0, 74, 0.34, "piano"), (6.5, 72, 0.28, "piano"),
                 (8.0, 70, 0.30, "piano"), (10.0, 74, 0.32, "piano"),
                 (12.0, 76, 0.34, "piano"), (14.0, 72, 0.26, "piano")]),
    # Silence / regret: harmony sinks, gain falls away...
    dict(shots=(9,), style="sparse_arp", beat=0.80,
         chords=["Dm7", "Dm/C", "Bbmaj7", "A7"],
         pad=0.13, bass=0.14, note_vel=0.24, gain=(0.85, 0.45),
         melody=[(0.0, 74, 0.26, "piano"), (6.0, 69, 0.20, "piano")]),
    # ...until shot 10 is nearly empty: two notes and air.
    dict(shots=(10,), style="bare", beat=0.85,
         chords=["Dm7", "A7sus"],
         pad=0.07, bass=0.0, note_vel=0.20, gain=(0.5, 0.3),
         melody=[(0.0, 65, 0.22, "piano"), (5.0, 64, 0.16, "piano")]),
    # Blank-page tension: unresolved colour, pedal-ish, sparse.
    dict(shots=(11,), style="bare", beat=0.78,
         chords=["Asus4", "Bb#11"],
         pad=0.10, bass=0.12, note_vel=0.20, gain=(0.55, 0.7),
         melody=[(0.0, 76, 0.20, "piano"), (4.5, 70, 0.18, "piano")]),
    dict(shots=(12,), style="bare", beat=0.78,
         chords=["Bb#11", "A7sus"],
         pad=0.09, bass=0.10, note_vel=0.20, gain=(0.7, 0.85),
         melody=[(0.0, 70, 0.18, "piano"), (4.0, 73, 0.20, "piano")]),
    # Revelation: wonder returns, rising arpeggio, first bell hint.
    dict(shots=(13,), style="sparse_arp", beat=0.66,
         chords=["Dm9", "Fmaj7"],
         pad=0.17, bass=0.18, note_vel=0.28, gain=(0.85, 1.05),
         melody=[(0.0, 74, 0.30, "piano"), (3.0, 76, 0.28, "piano"),
                 (5.0, 81, 0.20, "bell")]),
    # Hopeful pencil / "hello": D major arrives, soft bell motif.
    dict(shots=(14, 15), style="melody", beat=0.58,
         chords=["D", "A/C#", "Bm", "G"],
         pad=0.20, bass=0.20, note_vel=0.20, gain=(0.95, 1.1),
         melody=[(0.0, 74, 0.30, "piano"), (2.0, 78, 0.30, "piano"),
                 (4.0, 76, 0.28, "piano"), (6.0, 73, 0.26, "piano"),
                 (8.0, 74, 0.30, "piano"), (10.0, 79, 0.28, "piano"),
                 (12.0, 78, 0.22, "bell"), (13.0, 81, 0.22, "bell"),
                 (14.0, 86, 0.24, "bell")]),
    # Comic rush: quick playful plucks, scampering bass.
    dict(shots=(16,), style="rush", beat=0.34,
         chords=["D", "G", "A", "D"],
         pad=0.10, bass=0.16, note_vel=0.24, gain=(1.0, 1.05),
         melody=[(0.0, 86, 0.20, "pluck"), (4.0, 83, 0.20, "pluck"),
                 (8.0, 81, 0.20, "pluck"), (12.0, 86, 0.22, "pluck")]),
    # Joyful release: full warm resolution, arpeggios + bell sparkle.
    dict(shots=(17,), style="full", beat=0.56,
         chords=["D", "G", "A", "Dadd9"],
         pad=0.26, bass=0.24, note_vel=0.26, gain=(1.05, 1.15),
         melody=[(0.0, 78, 0.32, "piano"), (2.0, 81, 0.32, "piano"),
                 (4.0, 79, 0.30, "piano"), (6.0, 74, 0.28, "piano"),
                 (8.0, 76, 0.30, "piano"), (10.0, 81, 0.30, "piano"),
                 (12.0, 86, 0.24, "bell"), (14.0, 78, 0.30, "piano")]),
]

# Arpeggio / pattern shapes: (beat offset in bar, pool index, vel scale).
PATTERNS = {
    "sparse_arp": [(0.0, 0, 0.9), (1.5, 2, 0.8), (3.0, 3, 0.7)],
    "pluck":      [(0.0, 1, 1.0), (0.5, 3, 0.8), (1.5, 2, 0.9),
                   (2.0, 4, 0.7), (3.0, 1, 0.9), (3.5, 2, 0.75)],
    "pulse":      [(0.0, 0, 0.9), (0.5, 2, 0.7), (1.0, 1, 0.8),
                   (1.5, 3, 0.7), (2.0, 0, 0.9), (2.5, 2, 0.7),
                   (3.0, 1, 0.8), (3.5, 3, 0.7)],
    "melody":     [(0.0, 0, 0.55), (2.0, 2, 0.45)],
    "bare":       [(0.0, 0, 0.6)],
    "rush":       [(0.0, 0, 1.0), (0.5, 2, 0.9), (1.0, 3, 1.0),
                   (1.5, 2, 0.9), (2.0, 4, 1.0), (2.5, 3, 0.9),
                   (3.0, 2, 0.95), (3.5, 1, 0.85)],
    "full":       [(0.0, 0, 0.9), (0.5, 2, 0.75), (1.0, 3, 0.85),
                   (1.5, 2, 0.7), (2.0, 1, 0.8), (2.5, 3, 0.75),
                   (3.0, 4, 0.85), (3.5, 2, 0.7)],
}

NOTE_DUR = {"piano": 3.2, "pluck": 0.9, "bell": 3.5}
NOTE_FN = {"piano": piano_tone, "pluck": pluck_tone, "bell": bell_tone}


def section_gain(spec, t, start, end):
    g0, g1 = spec["gain"]
    if end <= start:
        return g1
    frac = min(1.0, max(0.0, (t - start) / (end - start)))
    return g0 + (g1 - g0) * frac


def render_section(score, spec, start, end):
    """Render one emotional section into the score buffer."""
    beat = spec["beat"]
    bar = 4.0 * beat
    chords = spec["chords"]
    pattern = PATTERNS[spec["style"]]
    kind = "pluck" if spec["style"] in ("pluck", "rush") else "piano"

    bar_index = 0
    while True:
        bar_start = start + bar_index * bar
        if bar_start >= end - 0.05:
            break
        bass_midi, pad_midis, pool = CHORDS[chords[bar_index % len(chords)]]
        gain = section_gain(spec, bar_start, start, end)

        # Pad: overlaps the next bar so chords crossfade. First bar of a
        # section attacks a touch slower, easing the section change.
        if spec["pad"] > 0:
            pad_chord(score, bar_start - 0.15, pad_midis, bar + 1.7,
                      spec["pad"] * gain,
                      attack_s=1.3 if bar_index == 0 else 0.9,
                      release_s=1.7)

        # Bass: root on beat 1; pulse/full/rush add a fifth/root bounce.
        if spec["bass"] > 0:
            score.add(bar_start,
                      bass_tone(bass_midi, bar * 0.95,
                                score.humanise(spec["bass"] * gain)),
                      pan=0.0)
            if spec["style"] in ("pulse", "full"):
                score.add(bar_start + 2.0 * beat,
                          bass_tone(bass_midi + 7, bar * 0.45,
                                    score.humanise(spec["bass"] * 0.7 * gain)),
                          pan=0.0)
            elif spec["style"] == "rush":
                for off in (1.0, 2.0, 3.0):
                    score.add(bar_start + off * beat,
                              bass_tone(bass_midi + (7 if off == 2.0 else 12),
                                        beat * 0.9,
                                        score.humanise(spec["bass"] * 0.65 * gain)),
                              pan=0.0)
            elif spec["style"] == "melody":
                score.add(bar_start + 2.0 * beat,
                          bass_tone(bass_midi + 7, bar * 0.45,
                                    score.humanise(spec["bass"] * 0.55 * gain)),
                          pan=0.0)

        # Pattern notes from the chord pool.
        for beat_off, pool_idx, vel_scale in pattern:
            t = bar_start + beat_off * beat
            if t >= end:
                continue
            midi = pool[pool_idx % len(pool)]
            vel = score.humanise(spec["note_vel"] * vel_scale * gain)
            pan = -0.25 + 0.5 * (pool_idx % 3) / 2.0
            score.add(score.jitter_time(t),
                      NOTE_FN[kind](midi, NOTE_DUR[kind], vel), pan=pan)
        bar_index += 1

    # Explicit melody motif, repeated per chord cycle.
    cycle = bar * len(chords)
    cycle_start = start
    while cycle_start < end - 0.05:
        for beat_off, midi, vel, note_kind in spec["melody"]:
            t = cycle_start + beat_off * beat
            if t >= end:
                continue
            gain = section_gain(spec, t, start, end)
            pan = 0.18 if note_kind == "bell" else -0.08
            score.add(score.jitter_time(t),
                      NOTE_FN[note_kind](midi, NOTE_DUR[note_kind],
                                         score.humanise(vel * gain)),
                      pan=pan)
        cycle_start += cycle


def render_title(score, title_dur):
    """Title card: soft Dm9 swell and the wonder motif, very sparse."""
    if title_dur <= 0:
        return
    bass_midi, pad_midis, _ = CHORDS["Dm9"]
    pad_chord(score, 0.0, pad_midis, title_dur + 1.8, 0.15,
              attack_s=min(1.6, title_dur * 0.6), release_s=1.8)
    score.add(0.15, bass_tone(bass_midi, title_dur, 0.16), pan=0.0)
    # Motif that returns in shots 1-2 and, lifted to major, at the end.
    motif = [(0.35, 74, 0.30), (1.15, 69, 0.24), (1.85, 65, 0.22)]
    for t, midi, vel in motif:
        if t < title_dur:
            score.add(t, piano_tone(midi, 3.2, score.humanise(vel)), pan=-0.08)


def render_end(score, start, end_dur):
    """End card: D major resolution chord, bell, long fade (global)."""
    if end_dur <= 0:
        return
    bass_midi, pad_midis, _ = CHORDS["Dadd9"]
    pad_chord(score, start - 0.2, pad_midis, end_dur + 0.4, 0.24,
              attack_s=0.8, release_s=max(1.2, end_dur * 0.7))
    score.add(start, bass_tone(bass_midi, end_dur, 0.20), pan=0.0)
    for t, midi, vel, kind in [(0.1, 74, 0.30, "piano"),
                               (0.9, 78, 0.26, "piano"),
                               (1.5, 86, 0.20, "bell")]:
        if t < end_dur:
            pan = 0.18 if kind == "bell" else -0.08
            score.add(start + t,
                      NOTE_FN[kind](midi, NOTE_DUR[kind],
                                    score.humanise(vel)), pan=pan)


# --------------------------------------------------------------------------
# Timings / main
# --------------------------------------------------------------------------

def load_timings(path):
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    title = float(data.get("title", 0.0))
    end = float(data.get("end", 0.0))
    shots = sorted(data["shots"], key=lambda s: s["start"])
    if not shots:
        raise ValueError("timings.json contains no shots")
    film_dur = max(float(s["start"]) + float(s["duration"]) for s in shots)
    return title, end, shots, film_dur


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Procedural background score (numpy only).")
    parser.add_argument("--timings", required=True,
                        help="path to audio/timings.json")
    parser.add_argument("--out", required=True, help="output WAV path")
    parser.add_argument("--seed", type=int, default=SEED,
                        help="deterministic seed (default %(default)s)")
    args = parser.parse_args(argv)

    try:
        title, end, shots, film_dur = load_timings(args.timings)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"ERROR: cannot read timings {args.timings}: {exc}",
              file=sys.stderr)
        return 2

    total = title + film_dur + end
    by_id = {int(s["id"]): s for s in shots}
    rng = np.random.default_rng(args.seed)
    score = Score(total, rng)

    render_title(score, title)
    for spec in SECTIONS:
        ids = [i for i in spec["shots"] if i in by_id]
        if not ids:
            print(f"WARNING: no shots {spec['shots']} in timings; "
                  "section skipped", file=sys.stderr)
            continue
        start = title + min(float(by_id[i]["start"]) for i in ids)
        stop = title + max(float(by_id[i]["start"]) + float(by_id[i]["duration"])
                           for i in ids)
        render_section(score, spec, start, stop)
    render_end(score, title + film_dur, end)

    buf = score.buf
    # Global click guard + end-card fade-out.
    fade_in = raised_cosine(int(0.01 * SR))
    buf[: len(fade_in)] *= fade_in[:, None]
    fade_out_s = min(total * 0.25, max(1.2, end * 0.55))
    fade_out = raised_cosine(int(fade_out_s * SR))[::-1]
    buf[-len(fade_out):] *= fade_out[:, None]

    peak = float(np.max(np.abs(buf))) if buf.size else 0.0
    if peak <= 0.0:
        print("ERROR: rendered silence; check timings", file=sys.stderr)
        return 2
    buf *= PEAK_TARGET / peak
    peak = float(np.max(np.abs(buf)))
    rms = float(np.sqrt(np.mean(buf ** 2)))

    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)
    pcm = np.clip(np.round(buf * 32767.0), -32768, 32767).astype("<i2")
    with wave.open(args.out, "wb") as wav:
        wav.setnchannels(2)
        wav.setsampwidth(2)
        wav.setframerate(SR)
        wav.writeframes(pcm.tobytes())

    print(f"music: wrote {args.out}")
    print(f"music: duration {total:.2f}s "
          f"(title {title:.2f} + film {film_dur:.2f} + end {end:.2f}), "
          f"{SR} Hz stereo 16-bit")
    print(f"music: peak {peak:.3f} ({20 * math.log10(peak):.1f} dBFS), "
          f"RMS {20 * math.log10(rms):.1f} dBFS "
          "(sits well below narration)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

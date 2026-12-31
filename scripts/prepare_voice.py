#!/usr/bin/env python3
"""Split one batched narration file into 17 lines and align them to shots.

The narration is generated in ONE batch (audio/voice.mp3): 17 lines
separated by long pauses. This script:

  1. runs ffmpeg `silencedetect` to find the pauses and therefore the
     17 speech segments (fails loudly if the count is not exactly 17),
  2. exports each line as voice_lines/line-01.wav .. line-17.wav
     (stereo 44.1 kHz, tiny click-guard fades, nothing else),
  3. builds voice_aligned.wav (stereo 44.1 kHz) with each line placed
     at title + shot.start + 0.35 s, at its natural speed.

Speech is NEVER time-stretched, sped up, or slowed down. If a line is
longer than its shot allows (shot duration - 0.4 s), a clear WARNING is
printed with the shot id and the overflow in seconds, and the line is
still placed at its natural length (the fix is a shorter line or a
longer shot, never faster speech).

Usage:
    python3 scripts/prepare_voice.py --voice audio/voice.mp3 \
        --timings audio/timings.json --out voice_aligned.wav \
        --lines-dir voice_lines

timings.json shape:
    {"title": 2.4, "end": 3.4,
     "shots": [{"id": 1, "start": 0, "duration": 5.5, "caption": "..."},
               ... 17 shots, film body ~82 s ...]}

Requires ffmpeg and ffprobe on PATH (CI installs them).
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys

EXPECTED_LINES = 17
PLACE_OFFSET = 0.35      # seconds after shot start where the line begins
SHOT_TAIL = 0.4          # line should end at least this long before shot end
PAD_BEFORE = 0.06        # keep a breath of audio before each line
PAD_AFTER = 0.12         # keep the natural tail after each line
MIN_SPEECH = 0.15        # ignore sub-150 ms blips between long silences
SR = 44100


def fail(message):
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(2)


def run(cmd):
    """Run a command, returning the CompletedProcess (never raises)."""
    return subprocess.run(cmd, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True)


def probe_duration(path):
    """Media duration in seconds via ffprobe, ffmpeg -i as fallback."""
    proc = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", path])
    if proc.returncode == 0:
        try:
            return float(proc.stdout.strip())
        except ValueError:
            pass
    proc = run(["ffmpeg", "-i", path])
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if match:
        hours, minutes, seconds = match.groups()
        return int(hours) * 3600 + int(minutes) * 60 + float(seconds)
    fail(f"could not determine duration of {path}")


def detect_silences(voice, threshold_db, min_silence):
    """Return [(start, end), ...] silences from ffmpeg silencedetect.

    Robust to: silence starting at 0, a trailing silence with no
    silence_end line (closed at the file duration), and stray or
    out-of-order log lines.
    """
    duration = probe_duration(voice)
    filt = f"silencedetect=noise={threshold_db}dB:d={min_silence}"
    proc = run(["ffmpeg", "-hide_banner", "-nostats", "-i", voice,
                "-af", filt, "-f", "null", "-"])
    if proc.returncode != 0:
        fail(f"ffmpeg silencedetect failed on {voice}:\n"
             f"{proc.stderr.strip()[-2000:]}")

    silences = []
    pending_start = None
    for line in proc.stderr.splitlines():
        start_match = re.search(r"silence_start:\s*(-?[\d.]+)", line)
        end_match = re.search(r"silence_end:\s*(-?[\d.]+)", line)
        if start_match:
            # A second start without an end: close the previous one here.
            if pending_start is not None:
                silences.append((pending_start, float(start_match.group(1))))
            pending_start = float(start_match.group(1))
        elif end_match and pending_start is not None:
            silences.append((pending_start, float(end_match.group(1))))
            pending_start = None
    if pending_start is not None:
        silences.append((pending_start, duration))

    # Clamp to the file and drop degenerate/overlapping entries.
    cleaned = []
    for start, end in sorted(silences):
        start = max(0.0, min(start, duration))
        end = max(start, min(end, duration))
        if end - start < 0.01:
            continue
        if cleaned and start < cleaned[-1][1]:
            cleaned[-1] = (cleaned[-1][0], max(cleaned[-1][1], end))
        else:
            cleaned.append((start, end))
    return cleaned, duration


def speech_segments(silences, duration):
    """Speech = the gaps between silences, padded slightly for safety."""
    raw = []
    cursor = 0.0
    for start, end in silences:
        if start - cursor >= MIN_SPEECH:
            raw.append((cursor, start))
        cursor = max(cursor, end)
    if duration - cursor >= MIN_SPEECH:
        raw.append((cursor, duration))

    # Pad each segment, but never into the neighbouring segment: stay
    # within the surrounding silence (halfway at most).
    padded = []
    for i, (start, end) in enumerate(raw):
        prev_end = raw[i - 1][1] if i > 0 else 0.0
        next_start = raw[i + 1][0] if i + 1 < len(raw) else duration
        lo = max(0.0, start - PAD_BEFORE, (prev_end + start) / 2.0
                 if i > 0 else 0.0)
        hi = min(duration, end + PAD_AFTER,
                 (end + next_start) / 2.0 if i + 1 < len(raw) else duration)
        padded.append((lo, hi))
    return padded


def extract_line(voice, start, end, out_path):
    """Cut one line to stereo 44.1 kHz WAV with click-guard fades.

    Re-encoding (not stream copy) makes the cut sample-accurate; the
    only processing is resample + channel layout + 10/30 ms fades.
    No atempo, no time-stretch, ever.
    """
    dur = end - start
    fade_out_start = max(0.0, dur - 0.03)
    filt = (f"afade=t=in:st=0:d=0.01,"
            f"afade=t=out:st={fade_out_start:.3f}:d=0.03")
    proc = run(["ffmpeg", "-hide_banner", "-nostats", "-y",
                "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", voice,
                "-af", filt, "-ac", "2", "-ar", str(SR),
                "-c:a", "pcm_s16le", out_path])
    if proc.returncode != 0:
        fail(f"ffmpeg failed extracting {out_path} "
             f"({start:.2f}-{end:.2f}s):\n{proc.stderr.strip()[-2000:]}")


def build_aligned(line_paths, placements, total, out_path):
    """Mix the lines onto a silent timeline at their placements.

    adelay positions each line; amix with normalize=0 keeps natural
    levels; a limiter only guards against clipping if an overflowing
    line overlaps the next one. apad+atrim pins the exact duration.
    """
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-y"]
    for path in line_paths:
        cmd += ["-i", path]
    filters = []
    labels = []
    for i, place_at in enumerate(placements):
        delay_ms = int(round(place_at * 1000))
        filters.append(f"[{i}:a]adelay={delay_ms}|{delay_ms}[d{i}]")
        labels.append(f"[d{i}]")
    filters.append(
        "".join(labels)
        + f"amix=inputs={len(line_paths)}:duration=longest:normalize=0,"
          f"alimiter=limit=0.98:level=0,"
          f"apad,atrim=0:{total:.3f},asetpts=N/SR/TB[out]")
    cmd += ["-filter_complex", ";".join(filters), "-map", "[out]",
            "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", out_path]
    proc = run(cmd)
    if proc.returncode != 0:
        fail(f"ffmpeg failed building {out_path}:\n"
             f"{proc.stderr.strip()[-2000:]}")


def load_timings(path):
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        title = float(data.get("title", 0.0))
        end = float(data.get("end", 0.0))
        shots = sorted(data["shots"], key=lambda s: s["start"])
    except (OSError, ValueError, KeyError, TypeError) as exc:
        fail(f"cannot read timings {path}: {exc}")
    if len(shots) != EXPECTED_LINES:
        fail(f"timings {path} has {len(shots)} shots, "
             f"expected {EXPECTED_LINES}")
    film_dur = max(float(s["start"]) + float(s["duration"]) for s in shots)
    return title, end, shots, film_dur


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Split batched narration into 17 lines and align "
                    "them to shot timings (never time-stretches speech).")
    parser.add_argument("--voice", required=True,
                        help="batched narration file, e.g. audio/voice.mp3")
    parser.add_argument("--timings", required=True,
                        help="path to audio/timings.json")
    parser.add_argument("--out", required=True,
                        help="aligned output WAV, e.g. voice_aligned.wav")
    parser.add_argument("--lines-dir", required=True,
                        help="directory for line-01.wav .. line-17.wav")
    parser.add_argument("--silence-threshold-db", type=float, default=-38.0,
                        help="silencedetect noise threshold in dB "
                             "(default %(default)s)")
    parser.add_argument("--segments", default=None,
                        help="optional JSON {\"segments\": [[start,end],...]} "
                             "with measured line boundaries; overrides "
                             "silence detection (internal pauses and short "
                             "line breaks make detection unreliable)")
    parser.add_argument("--min-silence", type=float, default=0.8,
                        help="minimum pause length in seconds that counts "
                             "as a line break (default %(default)s)")
    args = parser.parse_args(argv)

    for tool in ("ffmpeg", "ffprobe"):
        if shutil.which(tool) is None:
            fail(f"{tool} not found on PATH; install ffmpeg first")
    if not os.path.isfile(args.voice):
        fail(f"voice file not found: {args.voice}")

    title, end, shots, film_dur = load_timings(args.timings)
    total = title + film_dur + end

    voice_dur = probe_duration(args.voice)
    if args.segments:
        with open(args.segments, "r", encoding="utf-8") as fh:
            segments = [(float(a), float(b))
                        for a, b in json.load(fh)["segments"]]
        print(f"using {len(segments)} measured segments from {args.segments}")
    else:
        silences, voice_dur = detect_silences(
            args.voice, args.silence_threshold_db, args.min_silence)
        segments = speech_segments(silences, voice_dur)

    if len(segments) != EXPECTED_LINES:
        listing = "\n".join(
            f"  segment {i + 1:2d}: {s:7.2f} - {e:7.2f}s ({e - s:.2f}s)"
            for i, (s, e) in enumerate(segments)) or "  (none)"
        fail(f"expected {EXPECTED_LINES} narration lines, "
             f"found {len(segments)} speech segments in {args.voice} "
             f"({voice_dur:.2f}s, threshold {args.silence_threshold_db} dB, "
             f"min silence {args.min_silence}s).\n{listing}\n"
             "If lines were merged, lower --min-silence or raise "
             "--silence-threshold-db (e.g. -30); if a line was split at "
             "an internal pause, raise --min-silence. Speech is never "
             "time-stretched to compensate.")

    os.makedirs(args.lines_dir, exist_ok=True)
    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)

    line_paths = []
    placements = []
    warnings = []
    print(f"voice: {args.voice} ({voice_dur:.2f}s) -> "
          f"{EXPECTED_LINES} lines; film timeline {total:.2f}s "
          f"(title {title:.2f} + film {film_dur:.2f} + end {end:.2f})")
    for shot, (seg_start, seg_end) in zip(shots, segments):
        shot_id = int(shot["id"])
        shot_start = float(shot["start"])
        shot_dur = float(shot["duration"])
        line_dur = seg_end - seg_start
        place_at = title + shot_start + PLACE_OFFSET

        line_path = os.path.join(args.lines_dir, f"line-{shot_id:02d}.wav")
        extract_line(args.voice, seg_start, seg_end, line_path)
        line_paths.append(line_path)
        placements.append(place_at)

        allowed = shot_dur - SHOT_TAIL
        status = "ok"
        if line_dur > allowed:
            overflow = line_dur - allowed
            status = f"OVERFLOW +{overflow:.2f}s"
            warnings.append(
                f"WARNING: shot {shot_id} line is {line_dur:.2f}s but "
                f"the shot allows {allowed:.2f}s "
                f"(duration {shot_dur:.2f}s - {SHOT_TAIL}s tail); "
                f"overflow {overflow:.2f}s. Placed at natural speed "
                "anyway -- shorten the line or lengthen the shot; "
                "speech was NOT sped up.")
        print(f"  shot {shot_id:2d}: line {line_dur:5.2f}s placed at "
              f"{place_at:6.2f}s (shot {shot_dur:.2f}s) {status}")

    # Never truncate a line: if the last placement runs past the end
    # card, extend the timeline (and say so) instead of cutting speech.
    last_end = max(p + (e - s)
                   for p, (s, e) in zip(placements, segments))
    if last_end > total:
        print(f"WARNING: last line ends at {last_end:.2f}s, past the "
              f"{total:.2f}s timeline; extending output to "
              f"{last_end + 0.1:.2f}s so no speech is cut.",
              file=sys.stderr)
        total = last_end + 0.1

    build_aligned(line_paths, placements, total, args.out)

    for warning in warnings:
        print(warning, file=sys.stderr)
    actual = probe_duration(args.out)
    print(f"voice: wrote {args.out} ({actual:.2f}s, {SR} Hz stereo) and "
          f"{len(line_paths)} lines in {args.lines_dir}/")
    if warnings:
        print(f"voice: {len(warnings)} overflow warning(s) above; "
              "no speech was time-stretched.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())

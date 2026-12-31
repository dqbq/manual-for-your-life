import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { clamp, fmtTime } from "./film/core";
import { FilmEngine, QUALITY_PRESETS, type FilmState, type Quality } from "./film/engine";
import { CHAPTERS, DURATION, END_CARD, FEATURES, SHOTS, TAGLINE, TITLE } from "./film/story";

const INITIAL_STATE: FilmState = {
  ready: false,
  playing: false,
  poster: true,
  ended: false,
  freeLook: false,
  shotIndex: 7,
  quality: { ...QUALITY_PRESETS.cinematic },
  error: null,
  aspect: 9 / 16,
  renderWidth: 0,
  renderHeight: 0,
  captureMode: false,
};

const EXPORT_SIZES = [
  { label: "720 × 1280", width: 720, height: 1280 },
  { label: "1080 × 1920", width: 1080, height: 1920 },
] as const;

type Panel = "none" | "shots" | "craft";

/* ------------------------------------------------------------------ */
/*  Tiny inline icon set                                               */
/* ------------------------------------------------------------------ */

type GlyphName = "play" | "pause" | "prev" | "next" | "orbit" | "list" | "sliders" | "close" | "full" | "arrow" | "check" | "download" | "record" | "camera" | "ratio";

function Glyph({ name, className = "h-4 w-4" }: { name: GlyphName; className?: string }) {
  const stroke = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  switch (name) {
    case "play":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M8.4 5.2v13.6L19 12 8.4 5.2Z" fill="currentColor" />
        </svg>
      );
    case "pause":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="6.6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="13.4" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </svg>
      );
    case "prev":
      return (
        <svg {...stroke}>
          <path d="M6.5 5.5v13" />
          <path d="M19 6.6 10 12l9 5.4V6.6Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "next":
      return (
        <svg {...stroke}>
          <path d="M17.5 5.5v13" />
          <path d="m5 6.6 9 5.4-9 5.4V6.6Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "orbit":
      return (
        <svg {...stroke}>
          <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
          <ellipse cx="12" cy="12" rx="9.2" ry="4.3" transform="rotate(-24 12 12)" />
          <circle cx="19.2" cy="8.1" r="1.15" fill="currentColor" stroke="none" />
        </svg>
      );
    case "list":
      return (
        <svg {...stroke}>
          <path d="M8.5 7h11M8.5 12h11M8.5 17h11" />
          <circle cx="4.6" cy="7" r="1" fill="currentColor" stroke="none" />
          <circle cx="4.6" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="4.6" cy="17" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...stroke}>
          <path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h11M19 17h1" />
          <circle cx="14" cy="7" r="1.9" />
          <circle cx="9" cy="12" r="1.9" />
          <circle cx="17" cy="17" r="1.9" />
        </svg>
      );
    case "close":
      return (
        <svg {...stroke}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "full":
      return (
        <svg {...stroke}>
          <path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...stroke}>
          <path d="M4.5 12h14M13 6.5l5.5 5.5L13 17.5" />
        </svg>
      );
    case "check":
      return (
        <svg {...stroke}>
          <path d="m5 12.5 4.3 4.3L19 7" />
        </svg>
      );
    case "download":
      return (
        <svg {...stroke}>
          <path d="M12 4v11M7.5 11.5 12 16l4.5-4.5M5 20h14" />
        </svg>
      );
    case "record":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="6.5" fill="currentColor" />
        </svg>
      );
    case "camera":
      return (
        <svg {...stroke}>
          <path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3v10H4v-10Z" />
          <circle cx="12" cy="13.2" r="3.1" />
        </svg>
      );
    case "ratio":
      return (
        <svg {...stroke}>
          <rect x="7" y="3.5" width="10" height="17" rx="1.5" />
          <path d="M10 7.5h4" />
        </svg>
      );
  }
}

function Mark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#e4ad52]/60 bg-[#e4ad52]/10 font-display text-lg italic leading-none text-[#e9b65d] ${className}`} aria-hidden="true">
      M
    </span>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-ui text-[10px] font-medium text-white/70">{children}</kbd>;
}

/* ------------------------------------------------------------------ */
/*  App                                                                */
/* ------------------------------------------------------------------ */

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FilmEngine | null>(null);
  const filmRef = useRef<FilmState>(INITIAL_STATE);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const curRef = useRef<HTMLSpanElement>(null);
  const draggingRef = useRef(false);

  const [film, setFilm] = useState<FilmState>(INITIAL_STATE);
  const [fatal, setFatal] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  const [isFs, setIsFs] = useState(false);
  const [exportSize, setExportSize] = useState<(typeof EXPORT_SIZES)[number]>(EXPORT_SIZES[0]);
  const [recording, setRecording] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    filmRef.current = film;
  }, [film]);

  // ---- engine lifecycle ------------------------------------------------
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let engine: FilmEngine | null = null;
    try {
      engine = new FilmEngine(el, (s) => setFilm(s));
      engineRef.current = engine;
      (window as unknown as { __film?: FilmEngine }).__film = engine;
    } catch (err) {
      console.error(err);
      setFatal(err instanceof Error ? err.message : "WebGL could not be started.");
    }
    return () => {
      engine?.dispose();
      engineRef.current = null;
      const w = window as unknown as { __film?: FilmEngine };
      if (w.__film === engine) delete w.__film;
    };
  }, []);

  // ---- smooth timeline chrome ------------------------------------------
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const eng = engineRef.current;
      if (!eng) return;
      const dur = eng.getDuration();
      const t = eng.getTime();
      const pct = `${clamp(t / dur, 0, 1) * 100}%`;
      if (fillRef.current) fillRef.current.style.width = pct;
      if (thumbRef.current) thumbRef.current.style.left = pct;
      if (curRef.current) curRef.current.textContent = fmtTime(t);
      if (barRef.current) barRef.current.setAttribute("aria-valuenow", String(Math.round(t)));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- fullscreen -------------------------------------------------------
  useEffect(() => {
    const onChange = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void el.requestFullscreen?.().catch(() => undefined);
  }, []);

  // ---- keyboard shortcuts ----------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (typing) return;
      if (e.code === "Space" && el?.tagName !== "BUTTON") {
        e.preventDefault();
        eng.togglePlay();
        return;
      }
      if (e.key === "Escape") {
        if (recorderRef.current) {
          try {
            recorderRef.current.stop();
          } catch {
            /* noop */
          }
          return;
        }
        if (panel !== "none") setPanel("none");
        else if (filmRef.current.freeLook) eng.setFreeLook(false);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (filmRef.current.poster && !filmRef.current.freeLook) return;
        if (panel === "shots") return;
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        eng.seek(clamp(eng.getTime() + (e.key === "ArrowRight" ? step : -step), 0, DURATION - 0.05));
        return;
      }
      if (e.key.toLowerCase() === "o") {
        if (panel !== "none") setPanel("none");
        eng.toggleFreeLook();
      }
      if (e.key.toLowerCase() === "f") toggleFullscreen();
      if (e.key.toLowerCase() === "i") setPanel((p) => (p === "shots" ? "none" : "shots"));
      if (e.key.toLowerCase() === "c") setPanel((p) => (p === "craft" ? "none" : "craft"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, toggleFullscreen]);

  // ---- timeline interaction --------------------------------------------
  const seekFromX = useCallback((clientX: number) => {
    const bar = barRef.current;
    const eng = engineRef.current;
    if (!bar || !eng) return;
    const r = bar.getBoundingClientRect();
    const frac = clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
    eng.seek(Math.min(DURATION - 0.04, frac * DURATION));
  }, []);

  const onBarDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    seekFromX(e.clientX);
  };
  const onBarMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) seekFromX(e.clientX);
  };
  const onBarUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  // ---- engine shortcuts ------------------------------------------------
  const eng = () => engineRef.current;
  const startFilm = () => eng()?.startFilm();
  const togglePlay = () => eng()?.togglePlay();
  const stepShot = (d: number) => {
    eng()?.stepShot(d);
    eng()?.play();
  };
  const startChapter = (chapterId: 1 | 2) => {
    const index = SHOTS.findIndex((s) => s.chapter === chapterId);
    if (index < 0) return;
    eng()?.seekShot(index);
    eng()?.play();
  };
  const jumpShot = (index: number) => {
    eng()?.seekShot(index);
    eng()?.play();
    setPanel("none");
  };
  const toggleFreeLook = () => {
    setPanel("none");
    eng()?.toggleFreeLook();
  };
  const backToFilm = () => eng()?.setFreeLook(false);
  const replay = () => eng()?.restart();
  const exploreFinale = () => eng()?.setFreeLook(true);

  const setQuality = (patch: Partial<Quality>) => eng()?.setQuality(patch);
  const applyPreset = (name: "cinematic" | "balanced" | "performance") => eng()?.applyPreset(name);

  // ---- video export (9:16) ---------------------------------------------
  const downloadBlob = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  const takeSnapshot = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    try {
      const dataUrl = e.snapshotPNG();
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `manual-life-${exportSize.width}x${exportSize.height}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setRecError("Snapshot failed — try again after the film has rendered a frame.");
    }
  }, [exportSize]);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        /* noop */
      }
    }
    recorderRef.current = null;
    setRecording(false);
    engineRef.current?.setCaptureMode(false);
    engineRef.current?.setFixedRenderSize(null);
  }, []);

  const startRecording = useCallback(() => {
    const e = engineRef.current;
    if (!e || recording) return;
    setRecError(null);
    const canvas = e.getCanvas();
    const stream = canvas.captureStream(60);
    const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = candidates.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
    if (!mimeType) {
      setRecError("This browser cannot record WebM. Use Capture mode with OBS or another screen recorder instead.");
      return;
    }
    chunksRef.current = [];
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 14_000_000 });
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size > 0) downloadBlob(blob, `manual-for-your-life-${exportSize.width}x${exportSize.height}.webm`);
      chunksRef.current = [];
      recorderRef.current = null;
      setRecording(false);
      e.setCaptureMode(false);
      e.setFixedRenderSize(null);
    };
    recorderRef.current = rec;
    setPanel("none");
    e.setFixedRenderSize({ width: exportSize.width, height: exportSize.height });
    e.setCaptureMode(true);
    setRecording(true);
    e.restart();
    rec.start(250);
  }, [downloadBlob, exportSize, recording]);

  // stop the recorder when the film reaches its final frame
  useEffect(() => {
    if (recording && film.ended) stopRecording();
  }, [film.ended, recording, stopRecording]);

  const toggleCaptureMode = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    setPanel("none");
    e.setFixedRenderSize({ width: exportSize.width, height: exportSize.height });
    e.setCaptureMode(!filmRef.current.captureMode);
  }, [exportSize]);

  // ---- derived UI state ------------------------------------------------
  const shot = SHOTS[film.shotIndex] ?? SHOTS[0];
  const chapter = CHAPTERS[shot.chapter - 1];
  const quality = film.quality;
  const captureMode = film.captureMode;
  // ?render=1 — clean cinematic frame for the CI video render: title/end cards
  // and captions only, no HUD, transport or buttons.
  const renderMode = new URLSearchParams(window.location.search).get("render") === "1";
  const showTitle = film.ready && film.poster && !film.freeLook && !film.ended && !captureMode;
  const showEnd = film.ready && film.ended && !film.freeLook && !captureMode;
  const showHud = film.ready && !showTitle && !showEnd && !captureMode && !renderMode;
  const showCaption = (showHud || renderMode) && film.ready && !film.freeLook && !film.poster && !film.ended;
  const activePreset = (Object.keys(QUALITY_PRESETS) as ("cinematic" | "balanced" | "performance")[]).find((k) => {
    const p = QUALITY_PRESETS[k];
    return (Object.keys(p) as (keyof Quality)[]).every((key) => p[key] === quality[key]);
  });

  const navBtn =
    "pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/35 px-3 py-2 font-ui text-[10px] font-medium uppercase tracking-[0.18em] text-white/75 backdrop-blur-md transition hover:border-white/30 hover:bg-black/50 hover:text-white active:scale-[0.97]";

  return (
    <div ref={rootRef} className={`flex h-[100dvh] w-full select-none items-center justify-center overflow-hidden bg-[#030303] text-[#f4eee1] ${renderMode ? "render-mode" : ""}`}>
      {/* 9:16 vertical stage — the exact frame that gets recorded */}
      <div
        className="stage-frame relative overflow-hidden bg-[#070706] shadow-[0_0_120px_rgba(0,0,0,0.9)]"
        style={{ width: "min(100vw, calc(100dvh * 9 / 16))", height: "min(100dvh, calc(100vw * 16 / 9))" }}
      >
      {/* 3D viewport */}
      <div ref={containerRef} className="absolute inset-0 z-0 touch-none" aria-label="3D film viewport" />

      {/* readability gradients */}
      <div className="pointer-events-none absolute inset-0 z-10 hidden bg-gradient-to-b from-black/45 via-transparent to-transparent md:block" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-56 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

      {recording && (
        <div className="pointer-events-none absolute left-3 top-3 z-[45] flex items-center gap-2 rounded-full border border-red-400/40 bg-black/55 px-3 py-1.5 font-ui text-[9px] font-semibold uppercase tracking-[0.2em] text-red-200 backdrop-blur-md">
          <span className="rec-dot h-2 w-2 rounded-full bg-red-500" />
          Rec · 9:16
        </div>
      )}

      {/* HUD */}
      {showHud && (
        <>
          <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
            <div className="flex min-w-0 items-start gap-3">
              <Mark />
              <div className="min-w-0">
                <p className="type-display truncate text-[16px] leading-tight text-white sm:text-[19px]">{TITLE}</p>
                <p className="mt-1 font-ui text-[8px] font-medium uppercase tracking-[0.2em] text-white/50 sm:text-[9px]">
                  Short film <span className="text-white/25">·</span> 1:32 <span className="text-white/25">·</span> 9:16{" "}
                  <span className="text-white/25">·</span> 17 shots
                </p>
              </div>
            </div>
            <nav className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2" aria-label="Film tools">
              <span className="mr-1 hidden items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-2 font-ui text-[10px] uppercase tracking-[0.18em] text-white/55 backdrop-blur-md lg:inline-flex">
                <span className="text-[#e4ad52]">Ch. {chapter.roman}</span>
                <span className="text-white/25">/</span>
                <span>{chapter.title}</span>
              </span>
              <button type="button" className={navBtn} onClick={() => setPanel("shots")} title="Shot index (I)" aria-label="Open shot index">
                <Glyph name="list" />
              </button>
              <button type="button" className={navBtn} onClick={() => setPanel("craft")} title="Inside the frame (C)" aria-label="Open rendering and rig details">
                <Glyph name="sliders" />
              </button>
              <button
                type="button"
                className={`${navBtn} ${recording ? "!border-red-400/70 !bg-red-500/15 !text-red-200" : ""}`}
                onClick={recording ? stopRecording : () => setPanel("craft")}
                title={recording ? "Stop recording" : "Video export (9:16)"}
                aria-label={recording ? "Stop recording" : "Open video export"}
              >
                <Glyph name={recording ? "record" : "ratio"} />
              </button>
              <button
                type="button"
                className={`${navBtn} ${film.freeLook ? "!border-[#e4ad52]/60 !bg-[#e4ad52]/15 !text-[#f4d393]" : ""}`}
                onClick={toggleFreeLook}
                title="Free look camera (O)"
                aria-pressed={film.freeLook}
                aria-label="Toggle free look camera"
              >
                <Glyph name="orbit" />
              </button>
              <button type="button" className={navBtn} onClick={toggleFullscreen} title="Fullscreen (F)" aria-label={isFs ? "Exit fullscreen" : "Enter fullscreen"}>
                <Glyph name="full" />
              </button>
            </nav>
          </header>

          {/* bottom stack: caption, free-look hint, transport dock */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-3 px-3 pb-3 sm:gap-4 sm:px-6 sm:pb-5">
            {film.freeLook && (
              <div className="anim-fade pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-white/12 bg-black/55 px-4 py-2 font-ui text-[10px] font-medium uppercase tracking-[0.16em] text-white/72 backdrop-blur-xl">
                <Glyph name="orbit" className="h-3.5 w-3.5 text-[#e4ad52]" />
                <span className="hidden sm:inline">Free look · drag to orbit · scroll to zoom · right-drag to pan</span>
                <span className="sm:hidden">Drag to orbit · pinch to zoom</span>
                <button type="button" onClick={backToFilm} className="rounded-full border border-[#e4ad52]/50 bg-[#e4ad52]/10 px-3 py-1 text-[10px] text-[#f1cd8e] transition hover:bg-[#e4ad52]/20">
                  {film.ended ? "Show card" : film.poster ? "Back to title" : "Back to film"}
                </button>
              </div>
            )}

            {showCaption && (
              <div key={shot.id} className="anim-caption mx-auto w-full max-w-full px-1">
                <div className="pointer-events-none rounded-2xl bg-gradient-to-t from-black/75 via-black/40 to-transparent px-3 pb-3 pt-6">
                  <div className="mb-1.5 flex items-center justify-center gap-2 font-ui text-[8px] font-medium uppercase tracking-[0.2em] text-[#e4ad52]/90">
                    <span>Chapter {chapter.roman}</span>
                    <span className="h-1 w-1 rounded-full bg-white/35" />
                    <span className="text-white/55">{chapter.title}</span>
                    <span className="h-1 w-1 rounded-full bg-white/35" />
                    <span className="text-white/55">
                      {String(shot.id).padStart(2, "0")} / 17
                    </span>
                  </div>
                  <p className="type-display text-balance text-center text-[18px] leading-[1.25] text-[#f7f1e5]" aria-live="polite">
                    {shot.caption}
                  </p>
                </div>
              </div>
            )}

            {film.poster && film.freeLook && (
              <div className="anim-fade pointer-events-none mx-auto max-w-xl px-4 text-center">
                <p className="type-display text-[22px] italic leading-snug text-[#f7f1e5] sm:text-[26px]">The café, ten past eight. Stay as long as you like.</p>
                <p className="mt-1 font-ui text-[10px] uppercase tracking-[0.22em] text-white/50">Press play in the dock to begin from the booklet</p>
              </div>
            )}

            {/* transport dock */}
            <div className="pointer-events-auto w-full max-w-full">
              <div className="rounded-[20px] border border-white/10 bg-[#0c0b09]/85 p-2.5 shadow-[0_28px_90px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl">
                <div className="mb-1.5 flex items-center justify-between px-1 font-ui text-[8px] font-medium uppercase tracking-[0.18em] text-white/45">
                  <span>
                    <span className="text-[#e4ad52]">I</span> · {CHAPTERS[0].title}
                    <span className="ml-1.5 text-white/30">{fmtTime(0)}–{fmtTime(CHAPTERS[0].end)}</span>
                  </span>
                  <span>
                    <span className="text-[#e4ad52]">II</span> · {CHAPTERS[1].title}
                    <span className="ml-1.5 text-white/30">{fmtTime(CHAPTERS[1].start)}–{fmtTime(DURATION)}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-4">
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepShot(-1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white active:scale-95"
                      title="Previous shot (Shift + ← jumps 5 seconds)"
                      aria-label="Previous shot"
                    >
                      <Glyph name="prev" className="h-[18px] w-[18px]" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e4ad52] text-[#1a130b] shadow-[0_8px_30px_-8px_rgba(228,173,82,0.7)] transition hover:bg-[#f0bd66] active:scale-95"
                      title={film.playing ? "Pause (Space)" : "Play (Space)"}
                      aria-label={film.playing ? "Pause film" : "Play film"}
                    >
                      <Glyph name={film.playing ? "pause" : "play"} className="h-[18px] w-[18px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepShot(1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white active:scale-95"
                      title="Next shot"
                      aria-label="Next shot"
                    >
                      <Glyph name="next" className="h-[18px] w-[18px]" />
                    </button>
                  </div>

                  {/* timeline */}
                  <div
                    ref={barRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="Film timeline"
                    aria-valuemin={0}
                    aria-valuemax={DURATION}
                    aria-valuenow={0}
                    aria-valuetext="Film timeline, use arrow keys to scrub"
                    onPointerDown={onBarDown}
                    onPointerMove={onBarMove}
                    onPointerUp={onBarUp}
                    onPointerCancel={onBarUp}
                    className="group relative h-11 flex-1 cursor-pointer touch-none outline-none"
                    title="Drag to scrub"
                  >
                    <div className="absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 overflow-hidden rounded-full bg-white/[0.11] transition group-hover:h-[7px]">
                      <div className="absolute inset-y-0 left-0 bg-white/[0.07]" style={{ width: `${(CHAPTERS[0].end / DURATION) * 100}%` }} />
                      <div
                        ref={fillRef}
                        className="absolute inset-y-0 left-0 w-0 rounded-full bg-gradient-to-r from-[#d99a3e] via-[#efc472] to-[#f7ead0]"
                        style={{ width: "0%" }}
                      />
                    </div>
                    {/* chapter + shot ticks */}
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
                      <span className="absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-white/45" style={{ left: `${(CHAPTERS[1].start / DURATION) * 100}%` }} />
                      {SHOTS.slice(1).map((s) => (
                        <span
                          key={s.id}
                          className="absolute top-1/2 h-[9px] w-px -translate-y-1/2 bg-black/55"
                          style={{ left: `${(s.start / DURATION) * 100}%` }}
                        />
                      ))}
                      <span
                        ref={thumbRef}
                        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1a130b]/30 bg-[#fbf1dc] opacity-95 shadow-[0_2px_10px_rgba(0,0,0,0.6)] transition group-hover:scale-110"
                        style={{ left: "0%" }}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-baseline gap-1 font-ui text-[12px] tabular-nums tracking-tight sm:text-[13px]">
                    <span ref={curRef} className="font-medium text-white/95">
                      0:00
                    </span>
                    <span className="text-white/35">/ {fmtTime(DURATION)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* render-mode caption (video burn-in) */}
      {renderMode && showCaption && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-5 pb-10">
          <div key={shot.id} className="anim-caption mx-auto w-full max-w-full">
            <div className="rounded-2xl bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 pb-4 pt-8">
              <div className="mb-2 flex items-center justify-center gap-2 font-ui text-[9px] font-medium uppercase tracking-[0.22em] text-[#e4ad52]/90">
                <span>Chapter {chapter.roman}</span>
                <span className="h-1 w-1 rounded-full bg-white/35" />
                <span className="text-white/55">{chapter.title}</span>
              </div>
              <p className="type-display text-balance text-center text-[21px] leading-[1.28] text-[#f7f1e5]">{shot.caption}</p>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Title card ---------------- */}
      {showTitle && (
        <div className="anim-fade absolute inset-0 z-40 overflow-y-auto bg-gradient-to-b from-[#060605]/96 via-[#070706]/88 to-[#070706]/70">
          <div className="flex min-h-full flex-col">
            <div className="flex items-center justify-between gap-3 px-5 pt-5">
              <div className="flex items-center gap-3">
                <Mark />
                <div>
                  <p className="font-ui text-[8px] font-medium uppercase tracking-[0.24em] text-white/55">A real-time 3D short film</p>
                  <p className="mt-0.5 font-ui text-[8px] uppercase tracking-[0.24em] text-[#e4ad52]/85">9:16 vertical · played live</p>
                </div>
              </div>
              <button type="button" onClick={() => setPanel("craft")} className={navBtn} aria-label="Open rendering and rig details">
                <Glyph name="sliders" />
              </button>
            </div>

            <div className="flex flex-1 items-center px-5 py-6">
              <div className="w-full max-w-full">
                <p className="flex items-center gap-3 font-ui text-[9px] font-medium uppercase tracking-[0.26em] text-[#e4ad52]">
                  <span className="inline-block h-px w-8 bg-[#e4ad52]/70" />
                  A life, fully annotated
                </p>

                <h1 className="type-display mt-3 text-[#f6efe3]">
                  <span className="block text-[26px] leading-none tracking-[-0.01em] text-[#f6efe3]/90">You Found the</span>
                  <span className="block text-[68px] italic leading-[0.86] tracking-[-0.02em] text-[#e4ad52]">Manual</span>
                  <span className="block text-[42px] leading-[0.95] tracking-[-0.025em]">for Your Life</span>
                </h1>

                <p className="type-display mt-4 text-[20px] italic leading-snug text-[#e9c88f]">{TAGLINE}</p>
                <p className="mt-3 max-w-full font-ui text-[12.5px] leading-relaxed text-white/65">
                  A booklet under your bed knows your name, your date of birth, and exactly what happens at ten past eight. Follow it and the world
                  rearranges itself. Until you turn the page and find it blank.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={startFilm}
                    className="group inline-flex items-center gap-3 rounded-full bg-[#e4ad52] px-6 py-3.5 font-ui text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1a130b] shadow-[0_16px_50px_-14px_rgba(228,173,82,0.65)] transition hover:bg-[#f0bd66] active:scale-[0.98]"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1a130b]/90 text-[#e4ad52]">
                      <Glyph name="play" className="h-3 w-3" />
                    </span>
                    Play the film
                    <span className="font-ui text-[10px] tracking-normal text-[#1a130b]/55">1:32</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => eng()?.setFreeLook(true)}
                    className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/[0.04] px-5 py-3.5 font-ui text-[11px] font-medium uppercase tracking-[0.2em] text-white/85 backdrop-blur-sm transition hover:border-white/35 hover:bg-white/[0.09] active:scale-[0.98]"
                  >
                    <Glyph name="orbit" />
                    Step inside the café
                  </button>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-2 font-ui text-[9px] font-medium uppercase tracking-[0.18em] text-white/50">
                  <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white/70">Short film</span>
                  <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white/70">About 1:32</span>
                  <span className="rounded-full border border-[#e4ad52]/40 bg-[#e4ad52]/10 px-3 py-1.5 text-[#f0cc8b]">9:16 vertical</span>
                  <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white/70">2 chapters</span>
                  <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white/70">17 shots</span>
                </div>

                <div className="mt-6 grid gap-3">
                  {CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => startChapter(ch.id)}
                      className="group rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left backdrop-blur-sm transition hover:border-[#e4ad52]/45 hover:bg-white/[0.06]"
                      aria-label={`Start from Chapter ${ch.roman}: ${ch.title}`}
                    >
                      <div className="flex items-center justify-between font-ui text-[9px] font-medium uppercase tracking-[0.22em] text-white/45">
                        <span>
                          <span className="mr-2 text-[#e4ad52]">Chapter {ch.roman}</span>
                          {fmtTime(ch.start)} – {fmtTime(ch.end)}
                        </span>
                        <span className="text-white/35 transition group-hover:text-[#e4ad52]">
                          <Glyph name="arrow" className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="type-display mt-2 text-[23px] leading-tight text-[#f5eee2] sm:text-[26px]">{ch.title}</p>
                      <p className="mt-1.5 hidden font-ui text-[12px] leading-relaxed text-white/50 sm:block">{ch.quote}</p>
                      <p className="mt-2 font-ui text-[10px] uppercase tracking-[0.18em] text-white/35">
                        {SHOTS.filter((s) => s.chapter === ch.id).length} shots
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pb-5 font-ui text-[9px] uppercase tracking-[0.16em] text-white/35">
              <span>Real-time 3D · 9:16 · IK & FABRIK</span>
              <span className="flex items-center gap-2">
                <Kbd>Space</Kbd> play <span className="text-white/20">·</span> <Kbd>O</Kbd> look <span className="text-white/20">·</span> <Kbd>I</Kbd> index
              </span>
            </footer>
          </div>
        </div>
      )}

      {/* ---------------- End card ---------------- */}
      {showEnd && (
        <div className="anim-fade end-paper absolute inset-0 z-[60] overflow-y-auto">
          <div className="flex min-h-full flex-col">
            <div className="flex items-center justify-between gap-4 px-5 pt-5 font-ui text-[9px] font-medium uppercase tracking-[0.22em] text-[#3a2c1e]/60">
              <span className="flex items-center gap-3">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#3a2c1e]/45 font-display text-base italic text-[#3a2c1e]">M</span>
                The manual · last page
              </span>
              <span className="tabular-nums">{fmtTime(DURATION)}</span>
            </div>

            <div className="flex flex-1 items-center">
              <div className="mx-auto w-full max-w-full px-5 py-8">
                <div className="grid gap-8">
                  <div>
                    <p className="font-ui text-[9px] font-semibold uppercase tracking-[0.26em] text-[#a4512f]">{END_CARD.kicker}</p>
                    <h2 className="type-display mt-3 text-[52px] leading-[0.9] tracking-[-0.025em] text-[#241b12]">
                      The rest is <span className="italic text-[#a4512f]">yours.</span>
                    </h2>
                    <p className="mt-5 max-w-full font-ui text-[13.5px] leading-relaxed text-[#3b2e21]/80">{END_CARD.body}</p>

                    <div className="mt-8 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={replay}
                        className="inline-flex items-center gap-2.5 rounded-full bg-[#241b12] px-6 py-3.5 font-ui text-[11px] font-semibold uppercase tracking-[0.2em] text-[#f6ecdc] transition hover:bg-[#3a2c1e] active:scale-[0.98]"
                      >
                        <Glyph name="play" className="h-3.5 w-3.5" />
                        Watch again
                      </button>
                      <button
                        type="button"
                        onClick={exploreFinale}
                        className="inline-flex items-center gap-2.5 rounded-full border border-[#241b12]/25 px-5 py-3.5 font-ui text-[11px] font-medium uppercase tracking-[0.2em] text-[#241b12]/80 transition hover:border-[#241b12]/50 hover:bg-[#241b12]/5 active:scale-[0.98]"
                      >
                        <Glyph name="orbit" />
                        Look around the café
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-[#241b12]/15 pt-5">
                    <p className="font-ui text-[9px] font-semibold uppercase tracking-[0.24em] text-[#3a2c1e]/55">What you just saw</p>
                    <dl className="mt-4 grid grid-cols-4 gap-3">
                      {[
                        ["01:32", "runtime"],
                        ["9:16", "vertical"],
                        ["17", "shots"],
                        ["02", "chapters"],
                      ].map(([n, label]) => (
                        <div key={label}>
                          <dt className="sr-only">{label}</dt>
                          <dd className="type-display text-[34px] leading-none text-[#241b12]">{n}</dd>
                          <dd className="mt-1 font-ui text-[10px] uppercase tracking-[0.18em] text-[#3a2c1e]/50">{label}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-6 max-w-[24rem] font-serif text-[15px] italic leading-relaxed text-[#3b2e21]/70">
                      “He says nothing” was the last thing anyone had written for him. “Hello” was the first thing he wrote himself.
                    </p>
                    <p className="mt-5 font-ui text-[11px] leading-relaxed text-[#3a2c1e]/55">{END_CARD.footer}</p>
                  </div>
                </div>

                <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#241b12]/15 pt-5 font-ui text-[10px] font-medium uppercase tracking-[0.2em] text-[#3a2c1e]/50">
                  <span>{TITLE}</span>
                  <span>Free will · a pencil · a blank page</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Shot index drawer ---------------- */}
      {panel === "shots" && !captureMode && (
        <div className="absolute inset-0 z-50 flex justify-end">
          <button type="button" aria-label="Close shot index" className="anim-fade absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]" onClick={() => setPanel("none")} />
          <aside className="panel-right relative flex h-full w-full max-w-[460px] flex-col border-l border-white/10 bg-[#0c0b09]/96 shadow-[-30px_0_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 pb-5 pt-6">
              <div>
                <p className="font-ui text-[10px] font-medium uppercase tracking-[0.26em] text-[#e4ad52]">Scene by scene</p>
                <h2 className="type-display mt-1 text-[36px] leading-none text-white">Shot index</h2>
                <p className="mt-2 font-ui text-[10px] uppercase tracking-[0.18em] text-white/40">17 shots · 2 chapters · about 1:32</p>
              </div>
              <button type="button" onClick={() => setPanel("none")} className={navBtn} aria-label="Close shot index">
                <Glyph name="close" />
              </button>
            </div>
            <div className="scroll-slim flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
              {CHAPTERS.map((ch) => (
                <section key={ch.id} className="mb-7 last:mb-2">
                  <div className="mb-2 flex items-baseline justify-between px-2">
                    <h3 className="type-display text-[21px] text-[#f2e8d8]">
                      <span className="mr-2 font-ui text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e4ad52]">Chapter {ch.roman}</span>
                      {ch.title}
                    </h3>
                    <span className="font-ui text-[10px] tabular-nums tracking-wide text-white/35">
                      {fmtTime(ch.start)} – {fmtTime(ch.end)}
                    </span>
                  </div>
                  <p className="mb-3 px-2 font-serif text-[13px] italic leading-relaxed text-white/45">{ch.quote}</p>
                  <ol className="space-y-1.5">
                    {SHOTS.filter((s) => s.chapter === ch.id).map((s) => {
                      const active = film.shotIndex === s.id - 1;
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => jumpShot(s.id - 1)}
                            className={`group flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                              active ? "border-[#e4ad52]/45 bg-[#e4ad52]/[0.08]" : "border-transparent bg-white/[0.025] hover:border-white/10 hover:bg-white/[0.055]"
                            }`}
                            aria-current={active ? "true" : undefined}
                          >
                            <span className={`mt-0.5 w-6 shrink-0 font-ui text-[11px] font-semibold tabular-nums ${active ? "text-[#e4ad52]" : "text-white/35 group-hover:text-[#e4ad52]/80"}`}>
                              {String(s.id).padStart(2, "0")}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-3">
                                <span className={`type-display text-[19px] leading-tight ${active ? "text-white" : "text-white/85"}`}>{s.title}</span>
                                <span className="shrink-0 font-ui text-[10px] tabular-nums tracking-wide text-white/35">{fmtTime(s.start)}</span>
                              </span>
                              <span className="mt-1 block font-ui text-[11.5px] leading-relaxed text-white/45">{s.caption}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
            <div className="border-t border-white/10 px-6 py-4 font-ui text-[10px] uppercase tracking-[0.18em] text-white/35">
              Click a shot to jump there · <Kbd>Esc</Kbd> to close
            </div>
          </aside>
        </div>
      )}

      {/* ---------------- Craft modal ---------------- */}
      {panel === "craft" && !captureMode && (
        <div className="absolute inset-0 z-50 flex items-end justify-center p-0">
          <button type="button" aria-label="Close details" className="anim-fade absolute inset-0 cursor-default bg-black/65 backdrop-blur-sm" onClick={() => setPanel("none")} />
          <div className="panel-center relative flex max-h-[94%] w-full max-w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#11100e]/97 shadow-2xl backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 pb-4 pt-5">
              <div>
                <p className="font-ui text-[9px] font-medium uppercase tracking-[0.24em] text-[#e4ad52]">Inside the frame</p>
                <h2 className="type-display mt-1 text-[28px] leading-none text-white">Played live, not rendered to video</h2>
                <p className="mt-2 max-w-full font-ui text-[12px] leading-relaxed text-white/50">
                  Every shot is a real-time Three.js scene. Tune the image, export it, or read the rig and lighting notes below.
                </p>
              </div>
              <button type="button" onClick={() => setPanel("none")} className={navBtn} aria-label="Close details">
                <Glyph name="close" />
              </button>
            </div>

            <div className="scroll-slim flex-1 overflow-y-auto overscroll-contain px-5 py-5">
              <section aria-labelledby="quality-title">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 id="quality-title" className="font-ui text-[10px] font-semibold uppercase tracking-[0.24em] text-white/45">
                      Look · real-time settings
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {(["cinematic", "balanced", "performance"] as const).map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => applyPreset(name)}
                          className={`rounded-full border px-4 py-2 font-ui text-[10px] font-medium uppercase tracking-[0.18em] transition active:scale-95 ${
                            activePreset === name ? "border-[#e4ad52]/70 bg-[#e4ad52]/15 text-[#f0cc8b]" : "border-white/12 bg-white/[0.03] text-white/55 hover:border-white/25 hover:text-white/80"
                          }`}
                          aria-pressed={activePreset === name}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="max-w-[19rem] font-ui text-[11px] leading-relaxed text-white/40">
                    Film grain and the colour grade are always on in Cinematic. Lower presets turn expensive passes off — useful on laptops and phones.
                  </p>
                </div>

                <div className="mt-4 grid gap-2">
                  {(
                    [
                      ["dof", "Depth of field", "Focus tracks the subject on every cut"],
                      ["ao", "Ambient occlusion", "GTAO pass — contact shading in the café and bedroom"],
                      ["ssr", "Screen-space reflections", "Real reflections on the café terrazzo and marble"],
                      ["bloom", "Bloom", "Glow around lamps, windows and the sky"],
                      ["motionBlur", "Motion trails", "Shutter-style afterimage on moving shots"],
                      ["grain", "Film grain", "Fine procedural grain in the grade"],
                    ] as [keyof Quality, string, string][]
                  ).map(([key, label, hint]) => {
                    const checked = Boolean(quality[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() => setQuality({ [key]: !checked } as Partial<Quality>)}
                        className={`flex items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition active:scale-[0.995] ${
                          checked ? "border-[#e4ad52]/30 bg-[#e4ad52]/[0.06]" : "border-white/10 bg-white/[0.02] hover:border-white/20"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className={`block font-ui text-[12px] font-medium ${checked ? "text-white" : "text-white/65"}`}>{label}</span>
                          <span className="mt-0.5 block font-ui text-[10.5px] leading-relaxed text-white/38">{hint}</span>
                        </span>
                        <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${checked ? "bg-[#e4ad52]" : "bg-white/15"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#15110c] transition-all ${checked ? "left-[1.1rem]" : "left-0.5"}`} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
                  <label htmlFor="res-scale" className="shrink-0 font-ui text-[11px] font-medium text-white/70">
                    Render scale
                  </label>
                  <input
                    id="res-scale"
                    type="range"
                    min={0.6}
                    max={1}
                    step={0.02}
                    value={quality.scale}
                    onChange={(e) => setQuality({ scale: Number(e.target.value) })}
                    className="h-1.5 w-full flex-1 cursor-pointer accent-[#e4ad52]"
                  />
                  <span className="w-12 shrink-0 text-right font-ui text-[11px] tabular-nums text-white/55">{Math.round(quality.scale * 100)}%</span>
                </div>
              </section>

              <section aria-labelledby="export-title" className="mt-7 border-t border-white/10 pt-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 id="export-title" className="font-ui text-[10px] font-semibold uppercase tracking-[0.24em] text-white/45">
                    Video export · 9:16
                  </h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e4ad52]/40 bg-[#e4ad52]/10 px-2.5 py-1 font-ui text-[9px] font-medium uppercase tracking-[0.16em] text-[#f0cc8b]">
                    <Glyph name="ratio" className="h-3 w-3" />
                    {exportSize.width}×{exportSize.height}
                  </span>
                </div>
                <p className="mt-2 font-ui text-[11.5px] leading-relaxed text-white/45">
                  The stage is locked to 9:16. Record WebM straight from the canvas, grab a still, or turn on Capture mode and record the clean frame
                  with OBS or your phone screen recorder.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {EXPORT_SIZES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setExportSize(s)}
                      className={`rounded-full border px-3.5 py-2 font-ui text-[10px] font-medium uppercase tracking-[0.16em] transition active:scale-95 ${
                        exportSize.label === s.label ? "border-[#e4ad52]/70 bg-[#e4ad52]/15 text-[#f0cc8b]" : "border-white/12 bg-white/[0.03] text-white/55 hover:border-white/25 hover:text-white/80"
                      }`}
                      aria-pressed={exportSize.label === s.label}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid gap-2">
                  <button
                    type="button"
                    onClick={recording ? stopRecording : startRecording}
                    className={`inline-flex items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 font-ui text-[11px] font-semibold uppercase tracking-[0.18em] transition active:scale-[0.99] ${
                      recording ? "bg-red-500/90 text-white" : "bg-[#e4ad52] text-[#1a130b] hover:bg-[#f0bd66]"
                    }`}
                  >
                    <Glyph name="record" className="h-3.5 w-3.5" />
                    {recording ? "Stop recording" : "Record WebM from the start"}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={takeSnapshot}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-3 font-ui text-[10px] font-medium uppercase tracking-[0.16em] text-white/80 transition hover:border-white/30 hover:bg-white/[0.08] active:scale-[0.99]"
                    >
                      <Glyph name="camera" />
                      Snapshot PNG
                    </button>
                    <button
                      type="button"
                      onClick={toggleCaptureMode}
                      className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 font-ui text-[10px] font-medium uppercase tracking-[0.16em] transition active:scale-[0.99] ${
                        captureMode ? "border-[#e4ad52]/60 bg-[#e4ad52]/15 text-[#f0cc8b]" : "border-white/15 bg-white/[0.04] text-white/80 hover:border-white/30 hover:bg-white/[0.08]"
                      }`}
                      aria-pressed={captureMode}
                    >
                      <Glyph name="download" />
                      {captureMode ? "Exit capture" : "Capture mode"}
                    </button>
                  </div>
                </div>
                {recError && <p className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 font-ui text-[11px] leading-relaxed text-red-200">{recError}</p>}
                <p className="mt-3 font-ui text-[10.5px] leading-relaxed text-white/35">
                  WebM records the 3D canvas only (no interface). It starts at 0:00, plays the full 1:32, then downloads automatically. For a clean
                  screen recording, use Capture mode — every overlay hides and only the 9:16 film remains.
                </p>
              </section>

              <section aria-labelledby="craft-title" className="mt-7 border-t border-white/10 pt-6">
                <h3 id="craft-title" className="font-ui text-[10px] font-semibold uppercase tracking-[0.24em] text-white/45">
                  The craft · rig, motion & light
                </h3>
                <div className="mt-4 grid gap-6">
                  {FEATURES.map((group) => (
                    <div key={group.group}>
                      <p className="type-display text-[21px] leading-tight text-[#f1e7d7]">{group.group}</p>
                      <ul className="mt-3 space-y-2">
                        {group.items.map((item) => (
                          <li key={item} className="flex gap-2.5 font-ui text-[11.5px] leading-relaxed text-white/55">
                            <Glyph name="check" className="mt-[3px] h-3 w-3 shrink-0 text-[#e4ad52]/85" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-7 border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-ui text-[10px] uppercase tracking-[0.16em] text-white/40">
                  <span className="flex items-center gap-2">
                    <Kbd>Space</Kbd> play / pause
                  </span>
                  <span className="flex items-center gap-2">
                    <Kbd>←</Kbd> <Kbd>→</Kbd> ±1s
                  </span>
                  <span className="flex items-center gap-2">
                    <Kbd>Shift</Kbd> + <Kbd>←</Kbd> ±5s
                  </span>
                  <span className="flex items-center gap-2">
                    <Kbd>O</Kbd> free look
                  </span>
                  <span className="flex items-center gap-2">
                    <Kbd>I</Kbd> shot index
                  </span>
                  <span className="flex items-center gap-2">
                    <Kbd>F</Kbd> fullscreen
                  </span>
                </div>
                <p className="mt-4 font-ui text-[11px] leading-relaxed text-white/35">
                  The manual, its handwritten pages and every texture are drawn procedurally at runtime. Two skinned rigs share the same baked walk and idle
                  clips through motion retargeting; one manual is redrawn as it is read, smudged, erased and written in.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Loading / fatal ---------------- */}
      {!film.ready && !fatal && (
        <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-[#070706]">
          <Mark className="h-10 w-10 text-xl" />
          <p className="type-display text-[24px] italic text-[#f2e8d8]">Setting the table…</p>
          <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/10">
            <div className="loader-bar h-full w-1/2 rounded-full bg-[#e4ad52]" />
          </div>
          <p className="font-ui text-[10px] uppercase tracking-[0.24em] text-white/35">Building the manual, the set and the cast</p>
        </div>
      )}

      {fatal && (
        <div className="absolute inset-0 z-[70] flex items-center justify-center bg-[#070706] p-6">
          <div className="max-w-lg rounded-3xl border border-white/10 bg-white/[0.03] p-7">
            <Mark className="h-10 w-10 text-xl" />
            <h1 className="type-display mt-4 text-[34px] leading-tight text-white">The projector needs WebGL 2.</h1>
            <p className="mt-3 font-ui text-[13px] leading-relaxed text-white/55">
              This short film renders live in the browser with Three.js. Your browser or device did not allow a WebGL 2 context.
            </p>
            <p className="mt-3 break-words rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-[11px] text-white/40">{fatal}</p>
            <p className="mt-4 font-ui text-[12px] leading-relaxed text-white/45">
              Try a current desktop browser with hardware acceleration enabled, or open the page in a new tab.
            </p>
          </div>
        </div>
      )}

      {/* tiny corner credit while playing */}
      {showCaption && (
        <div className="pointer-events-none absolute bottom-5 left-6 z-20 hidden font-ui text-[9px] font-medium uppercase tracking-[0.24em] text-white/25 lg:block">
          A real-time 3D short · Three.js
        </div>
      )}
      </div>
    </div>
  );
}

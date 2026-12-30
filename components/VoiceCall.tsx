"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Square, X, PhoneOff, Languages } from "lucide-react";
import { getSpecialty, SPECIALTIES, type SpecialtyId } from "@/lib/specialties";
import type { Lang } from "./Voice";

export type VoicePhase =
  | "idle"
  | "listening"
  | "waiting"
  | "streaming"
  | "speaking";

export function VoiceCall({
  l,
  phase,
  specialty,
  transcript,
  replyText,
  stepText,
  error,
  chips,
  paused,
  onSpecialty,
  onLanguage,
  onInterrupt,
  onTogglePause,
  onChip,
  onEnd,
}: {
  l: Lang;
  phase: VoicePhase;
  specialty: SpecialtyId;
  transcript: string;
  replyText: string;
  stepText: string;
  error: string;
  chips: string[];
  paused: boolean;
  onSpecialty: (s: SpecialtyId) => void;
  onLanguage: (n: Lang) => void;
  onInterrupt: () => void;
  onTogglePause: () => void;
  onChip: (text: string) => void;
  onEnd: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [captions, setCaptions] = useState(true);
  const orbRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Optional real mic energy meter driving --level CSS variable at 60fps.
  useEffect(() => {
    if (phase !== "listening" || paused) {
      orbRef.current?.style.setProperty("--level", "0");
      return;
    }
    let alive = true;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;

    async function startMeter() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!alive) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const level = Math.min(1, Math.max(0, (avg - 8) / 70));
          orbRef.current?.style.setProperty("--level", level.toFixed(3));
          rafId = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // Fallback silently to CSS breathing animation.
      }
    }
    void startMeter();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      orbRef.current?.style.setProperty("--level", "0");
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
    };
  }, [phase, paused]);

  const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const secs = String(elapsed % 60).padStart(2, "0");
  const spec = getSpecialty(specialty);

  const label = paused
    ? l
      ? "विराम — बोलने के लिए टैप करें"
      : "Paused — tap to resume"
    : {
        listening: l ? "सुन रहा हूँ…" : "Listening…",
        waiting: stepText || (l ? "समझ रहा हूँ…" : "Understanding…"),
        streaming: l ? "जवाब बन रहा है…" : "Responding…",
        speaking: l ? "बोल रहा हूँ — रोकने के लिए टैप करें" : "Speaking — tap to interrupt",
        idle: l ? "तैयार" : "Ready",
      }[phase];

  const liveCaption =
    phase === "listening"
      ? transcript
      : phase === "speaking" || phase === "streaming"
        ? replyText
        : stepText || "";

  return (
    <div
      className="voice-stage"
      data-phase={paused ? "paused" : phase}
      role="dialog"
      aria-modal="true"
      aria-label={l ? "आवाज़ परामर्श" : "Live voice consultation"}
    >
      <div className="vc-top">
        <div className="vc-meta">
          <span className="vc-dot" aria-hidden="true" />
          <span className="vc-timer">
            {mins}:{secs}
          </span>
          <span className="vc-mode">{spec.label[l]}</span>
        </div>
        <div className="vc-top-btns">
          <button
            type="button"
            className="vc-pill"
            onClick={() => onLanguage(l ? 0 : 1)}
            aria-label={l ? "भाषा बदलें" : "Switch language"}
          >
            <Languages />
            {l ? "हिन्दी" : "EN"}
          </button>
          <button
            type="button"
            className="vc-pill"
            aria-pressed={captions}
            onClick={() => setCaptions((v) => !v)}
          >
            CC
          </button>
          <button
            type="button"
            className="vc-icon-close"
            onClick={onEnd}
            aria-label={l ? "बंद करें" : "Close voice view"}
          >
            <X />
          </button>
        </div>
      </div>

      <div className="vc-specs" role="tablist" aria-label={l ? "विशेषता" : "Specialty"}>
        {SPECIALTIES.map((s) => (
          <button
            type="button"
            key={s.id}
            role="tab"
            aria-selected={specialty === s.id}
            onClick={() => onSpecialty(s.id)}
          >
            {s.label[l]}
          </button>
        ))}
      </div>

      <div className="vc-center">
        <button
          ref={orbRef}
          type="button"
          className="vc-orb"
          onClick={onInterrupt}
          aria-label={
            phase === "speaking" || phase === "streaming" || phase === "waiting"
              ? l
                ? "रोकें और बोलें"
                : "Interrupt and speak"
              : l
                ? "बोलना शुरू करें"
                : "Speak now"
          }
        >
          <span className="vc-ring r1" aria-hidden="true" />
          <span className="vc-ring r2" aria-hidden="true" />
          <span className="vc-core" aria-hidden="true">
            {phase === "speaking" ? (
              <span className="vc-bars">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : phase === "listening" && !paused ? (
              <Mic />
            ) : phase === "waiting" || phase === "streaming" ? (
              <Square />
            ) : (
              <MicOff />
            )}
          </span>
        </button>

        <p className="vc-state" role="status">
          {label}
        </p>

        {captions && (
          <div className="vc-caption" aria-live="polite">
            {error ? (
              <span className="vc-error">{error}</span>
            ) : liveCaption ? (
              <p lang={l ? "hi" : "en"}>{liveCaption}</p>
            ) : (
              <span className="vc-hint">
                {l
                  ? "अपने लक्षण आराम से बोलें — जैसे “दो दिन से हल्का बुखार है”"
                  : "Speak naturally — e.g. “I have had a mild fever for two days”"}
              </span>
            )}
          </div>
        )}

        {!error && chips.length > 0 && phase === "listening" && (
          <div className="vc-chips">
            {chips.map((c) => (
              <button type="button" key={c} onClick={() => onChip(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="vc-controls">
        <button
          type="button"
          className="vc-ctrl"
          onClick={onTogglePause}
          aria-pressed={paused}
        >
          {paused ? <Mic /> : <MicOff />}
          <span>{paused ? (l ? "जारी रखें" : "Resume") : l ? "रोकें" : "Mute"}</span>
        </button>
        <button type="button" className="vc-end" onClick={onEnd}>
          <PhoneOff />
          <span>{l ? "बात समाप्त करें" : "End call"}</span>
        </button>
      </div>

      <small className="vc-note">
        {l
          ? "बोलते समय या जवाब के बीच में ऑर्ब दबाकर तुरंत बोल सकते हैं। यह एआई मार्गदर्शन है, असली डॉक्टर का विकल्प नहीं।"
          : "Tap the orb anytime to interrupt and speak. AI health guidance — not a licensed doctor."}
      </small>
    </div>
  );
}

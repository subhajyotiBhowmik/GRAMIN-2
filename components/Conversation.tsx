"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Sparkles,
  ArrowRight,
  Mic,
  Square,
  ExternalLink,
  RotateCcw,
  AudioLines,
  BookOpen,
  Landmark,
  Globe,
  Pill,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import {
  records,
  type ClarifyPrompt,
  type Confidence,
  type Explainability,
  type MedicineCard,
  type Packet,
  type PatientProfile,
  type Source,
  type SpecialistHint,
  type SpecialtyId,
  type Turn,
} from "@/lib/stream";
import { getSpecialty, SPECIALTIES } from "@/lib/specialties";
import { cleanForSpeech, popSpeakableSentence } from "@/lib/voiceFormat";
import { classify, hindiText } from "@/lib/assistant";
import { topics, type Topic } from "@/lib/guides";
import { ConnectDoctor } from "./ConnectDoctor";
import { VoiceCall } from "./VoiceCall";
import {
  Listen,
  locale,
  playPreparedSpeech,
  prefetchSpeechUrl,
  stopAudio,
  type Lang,
  type Recognizer,
  type SpeechBrowser,
} from "./Voice";

type State = "loading" | "ready" | "missing" | "offline";
const unavailable = {
  offline: [
    "Start Ollama to connect the local assistant.",
    "स्थानीय सहायक के लिए Ollama चालू करें।",
  ],
  missing: [
    "Install the local model with npm run setup:ai.",
    "मॉडल के लिए npm run setup:ai चलाएँ।",
  ],
  incomplete: [
    "Reply interrupted. Check Ollama and retry.",
    "जवाब पूरा नहीं हुआ। Ollama जाँचें और फिर कोशिश करें।",
  ],
  timeout: [
    "The local model timed out. Retry when ready.",
    "जवाब आने में बहुत समय लगा। फिर कोशिश करें।",
  ],
};

function post(data: unknown, signal: AbortSignal) {
  return fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
}

function Favicon({ src }: { src?: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return <Globe className="fav-fallback" aria-hidden="true" />;
  return (
    <img
      src={src}
      alt=""
      width={14}
      height={14}
      className="fav"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

function inlineFormat(text: string, streaming = false): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    const clean = streaming ? part.replace(/\*{1,2}(?=[^*]*$)/, "") : part;
    return <span key={idx}>{clean}</span>;
  });
}

function FormattedReply({
  text,
  lang,
  streaming,
}: {
  text: string;
  lang: Lang;
  streaming: boolean;
}) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (key: number) => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={"ul-" + key}>
        {bullets.map((item, i) => (
          <li key={i}>{inlineFormat(item, streaming)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }
    const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bulletMatch) {
      bullets.push(bulletMatch[1]);
      return;
    }
    flushBullets(idx);
    const cleaned = line.replace(/^#{1,4}\s+/, "");
    blocks.push(<p key={"p-" + idx}>{inlineFormat(cleaned, streaming)}</p>);
  });
  flushBullets(lines.length);

  return (
    <div
      className={"replytext formatted " + (streaming ? "ink" : "")}
      lang={lang ? "hi" : "en"}
    >
      {blocks}
    </div>
  );
}

export function Starters({
  l,
  specialty = "general",
  send,
}: {
  l: Lang;
  specialty?: SpecialtyId;
  send: (v: string) => void;
}) {
  const [state, set] = useState<State>("loading"),
    [items, change] = useState<string[]>([]),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal;
    change([]);
    set("loading");
    async function load() {
      try {
        const r = await fetch("/api/chat", { cache: "no-store", signal });
        const { state } = await r.json();
        if (signal.aborted) return;
        if (state !== "ready") {
          set(state);
          return;
        }
        const response = await post(
          { lang: l, mode: "suggest", specialty },
          signal,
        );
        if (!response.ok) throw Error();
        const { suggestions } = await response.json();
        if (!signal.aborted) {
          change(suggestions);
          set("ready");
        }
      } catch {
        if (!signal.aborted) set("offline");
      }
    }
    const timer = setTimeout(load, 180);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [l, specialty, attempt]);
  return (
    <div className="prompts dynamic" aria-live="polite">
      {state === "loading" ? (
        <span className="shimmer">
          {["Finding suggestions…", "सुझाव तैयार हो रहे हैं…"][l]}
        </span>
      ) : state === "ready" && items.length ? (
        items.map((t) => (
          <button key={t} onClick={() => send(t)}>
            {t}
          </button>
        ))
      ) : (
        <>
          <span>
            {state === "ready"
              ? ["No suggestions returned", "सुझाव नहीं मिले"][l]
              : unavailable[state][l]}
          </span>
          <button onClick={() => retry((x) => x + 1)}>
            <RotateCcw />
            {["Retry", "फिर कोशिश करें"][l]}
          </button>
        </>
      )}
    </div>
  );
}

type Pair = {
  q: string;
  a: string;
  lang: Lang;
  step?: string;
  source?: Source;
  sources?: Source[];
  medicines?: MedicineCard[];
  confidence?: Confidence;
  specialistHint?: SpecialistHint;
  explain?: Explainability;
  clarify?: ClarifyPrompt;
  clarifyDone?: boolean;
  warning?: string;
  ok?: boolean;
  stopped?: boolean;
};

function ClarifyCard({
  l,
  prompt,
  onSubmit,
  onSkip,
}: {
  l: Lang;
  prompt: ClarifyPrompt;
  onSubmit: (summary: string) => void;
  onSkip: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const hasAny =
    Object.values(answers).some(Boolean) || note.trim().length > 0;
  return (
    <div className="clarify-card">
      <strong>{prompt.title}</strong>
      {prompt.questions.map((q) => (
        <div className="clarify-q" key={q.id}>
          <span className="clarify-label">{q.label}</span>
          <div className="clarify-opts">
            {q.options.map((opt) => (
              <button
                type="button"
                key={opt}
                aria-pressed={answers[q.id] === opt}
                onClick={() =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: prev[q.id] === opt ? "" : opt,
                  }))
                }
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ))}
      <input
        className="clarify-input"
        maxLength={140}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={
          l
            ? "कोई और बात लिखें (वैकल्पिक)…"
            : "Add extra detail if you wish (optional)…"
        }
        aria-label={l ? "अतिरिक्त जानकारी" : "Additional detail"}
      />
      <div className="row clarify-actions">
        <button
          type="button"
          className="primary clarify-go"
          disabled={!hasAny}
          onClick={() => {
            const parts = prompt.questions
              .filter((q) => answers[q.id])
              .map((q) => `${q.label} ${answers[q.id]}`);
            if (note.trim()) parts.push(note.trim());
            onSubmit(parts.join("; "));
          }}
        >
          {l ? "विस्तार से सलाह लें" : "Continue"}
        </button>
        <button type="button" className="more" onClick={onSkip}>
          {l ? "अभी सीधे जवाब दें" : "Skip & answer now"}
        </button>
      </div>
    </div>
  );
}
type Props = {
  l: Lang;
  initial: string;
  handsFree: boolean;
  readAloud: boolean;
  language: (n: Lang) => void;
  emergency: () => void;
  openGuide: (v: Topic) => void;
  openSchemes: (v: string) => void;
};
type Phase = "idle" | "listening" | "waiting" | "streaming" | "speaking";

export function Conversation({
  l,
  initial,
  handsFree,
  readAloud,
  language,
  emergency,
  openGuide,
  openSchemes,
}: Props) {
  const [turns, display] = useState<Pair[]>([]),
    [value, write] = useState(""),
    [phase, show] = useState<Phase>("idle"),
    [error, warn] = useState(""),
    [chips, suggest] = useState<string[]>([]),
    [auto, toggle] = useState(handsFree),
    [away, setAway] = useState(false),
    [specialty, setSpecialty] = useState<SpecialtyId>("general"),
    [showConnect, setShowConnect] = useState(false),
    [connectDisease, setConnectDisease] = useState(""),
    [connectSpec, setConnectSpec] = useState<SpecialtyId>("general"),
    [showProfile, setShowProfile] = useState(false),
    [voicePaused, setVoicePaused] = useState(false),
    [voiceStep, setVoiceStep] = useState(""),
    [voiceReply, setVoiceReply] = useState(""),
    [profile, setProfile] = useState<PatientProfile>({
      name: "",
      age: undefined,
      sex: "",
      conditions: "",
    });
  const profileRef = useRef<PatientProfile>(profile);
  profileRef.current = profile;
  const specialtyRef = useRef<SpecialtyId>(specialty);
  specialtyRef.current = specialty;
  const silenceCount = useRef(0);
  const pauseRef = useRef(false);
  pauseRef.current = voicePaused;
  const transcript = useRef<Pair[]>([]),
    controller = useRef<AbortController | null>(null),
    rec = useRef<Recognizer | null>(null),
    epoch = useRef(0),
    talk = useRef(handsFree),
    watch = useRef<number>(0),
    panel = useRef<HTMLDivElement>(null),
    inner = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    mounted = useRef(true),
    raf = useRef<number>(0);

  function render(next: Pair[]) {
    transcript.current = next;
    if (mounted.current) display(next);
  }
  function updateLast(edit: Partial<Pair>) {
    const all = transcript.current;
    if (all.length) render([...all.slice(0, -1), { ...all.at(-1)!, ...edit }]);
  }
  function scrollToBottom(smooth = false) {
    if (!panel.current) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = panel.current;
      if (!el) return;
      if (smooth) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      else el.scrollTop = el.scrollHeight;
    });
  }
  function release() {
    ++epoch.current;
    clearTimeout(watch.current);
    cancelAnimationFrame(raf.current);
    controller.current?.abort();
    controller.current = null;
    const r = rec.current;
    rec.current = null;
    r?.abort();
    stopAudio();
  }
  function end(skipMark = false) {
    release();
    silenceCount.current = 0;
    if (mounted.current) {
      show("idle");
      toggle(false);
      setVoicePaused(false);
      setVoiceStep("");
      setVoiceReply("");
    }
    talk.current = false;
    pauseRef.current = false;
    if (!skipMark && transcript.current.length && !transcript.current.at(-1)?.ok) {
      updateLast({ stopped: true, step: undefined });
    }
  }
  function fail(msg: string) {
    if (!mounted.current) return;
    end();
    warn(msg);
  }
  useEffect(() => {
    mounted.current = true;
    // Defer the first request until React has finished mounting in development.
    const timer = setTimeout(() => {
      if (initial) void send(initial, readAloud);
      else if (handsFree) void hear(l);
    }, 50);
    const hide = () => {
      if (document.hidden && talk.current) end();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      mounted.current = false;
      clearTimeout(timer);
      release();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  const previous = useRef(l);
  useEffect(() => {
    if (previous.current !== l) {
      previous.current = l;
      end();
      suggest([]);
      warn("");
    }
  }, [l]);
  useEffect(() => {
    if (follow.current) scrollToBottom();
  }, [turns, phase]);
  useEffect(() => {
    const content = inner.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (follow.current) scrollToBottom();
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  function voiceFail(n: Lang) {
    fail(
      [
        "Voice unavailable. Check microphone permissions, speech voices and your connection, or type below.",
        "आवाज़ उपलब्ध नहीं है। माइक्रोफ़ोन की अनुमति, डिवाइस की आवाज़ और इंटरनेट जाँचें या नीचे लिखें।",
      ][n],
    );
  }
  async function hear(n: Lang) {
    release();
    warn("");
    write("");
    setVoiceStep("");
    setVoiceReply("");
    if (pauseRef.current) return;
    const id = epoch.current;
    const w = window as SpeechBrowser,
      API = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!API || !window.isSecureContext) {
      voiceFail(n);
      return;
    }
    try {
      const r = (rec.current = new API());
      r.lang = locale[n];
      r.continuous = true;
      r.interimResults = true;
      let captured = "";
      let endTimer = 0;
      let softError = "";

      const commit = () => {
        if (id !== epoch.current) return;
        window.clearTimeout(endTimer);
        clearTimeout(watch.current);
        const finalClean = captured.trim();
        rec.current = null;
        try {
          r.onend = () => {};
          r.onerror = () => {};
          r.onresult = () => {};
          r.stop();
        } catch {}
        if (!finalClean) {
          if (talk.current && silenceCount.current < 2) {
            silenceCount.current++;
            warn(
              n
                ? "मैं सुन रहा हूँ — आराम से बोलें।"
                : "I'm listening — take your time.",
            );
            watch.current = window.setTimeout(() => {
              if (id === epoch.current && talk.current && !pauseRef.current) {
                void hear(n);
              }
            }, 350);
            return;
          }
          if (talk.current) {
            setVoicePaused(true);
            pauseRef.current = true;
            show("idle");
            warn(
              n
                ? "आवाज़ नहीं मिली। फिर बोलने के लिए ऑर्ब टैप करें।"
                : "No speech heard. Tap the orb when ready to speak.",
            );
            return;
          }
          fail(
            ["Check the transcript or try again.", "लिखा हुआ जाँचें या दोबारा बोलें।"][n],
          );
          return;
        }
        silenceCount.current = 0;
        const detectedLang: Lang = hindiText(finalClean) ? 1 : n;
        void send(finalClean, true, { voiceMode: talk.current, langOverride: detectedLang });
      };

      r.onresult = (e) => {
        if (epoch.current !== id) return;
        const rows = Array.from(e.results);
        const raw = rows
          .map((row) => row[0].transcript)
          .join(" ")
          .trim()
          .slice(0, 600);
        captured = raw;
        write(raw);
        window.clearTimeout(endTimer);
        if (raw) {
          const allFinal = rows.every((row) => row.isFinal);
          // Adaptive end-pointer: quick 900ms after finalized phrase, 1450ms after interim pause.
          endTimer = window.setTimeout(commit, allFinal ? 900 : 1450);
        }
      };
      r.onerror = (e) => {
        if (id !== epoch.current) return;
        window.clearTimeout(endTimer);
        if (e.error === "no-speech" || e.error === "aborted") {
          softError = e.error;
          return;
        }
        voiceFail(n);
      };
      r.onend = () => {
        if (id !== epoch.current) return;
        window.clearTimeout(endTimer);
        if (softError === "aborted") return;
        commit();
      };
      show("listening");
      r.start();
      watch.current = window.setTimeout(() => {
        if (id === epoch.current) commit();
      }, 25000);
    } catch {
      voiceFail(n);
    }
  }
  function begin() {
    end(true);
    talk.current = true;
    pauseRef.current = false;
    silenceCount.current = 0;
    setVoicePaused(false);
    toggle(true);
    void hear(l);
  }
  function interruptVoice() {
    if (!talk.current) return;
    release();
    silenceCount.current = 0;
    setVoicePaused(false);
    pauseRef.current = false;
    void hear(l);
  }
  function togglePauseVoice() {
    if (!talk.current) return;
    if (pauseRef.current) {
      pauseRef.current = false;
      setVoicePaused(false);
      silenceCount.current = 0;
      void hear(l);
    } else {
      release();
      pauseRef.current = true;
      setVoicePaused(true);
      show("idle");
    }
  }
  function retryLast() {
    const last = transcript.current.at(-1);
    if (!last) return;
    const q = last.q;
    render(transcript.current.slice(0, -1));
    void send(q, auto);
  }
  async function send(
    raw: string,
    speak = false,
    opts?: {
      skipClarify?: boolean;
      replaceLast?: boolean;
      voiceMode?: boolean;
      langOverride?: Lang;
    },
  ) {
    const q = raw.trim();
    if (!q) return;
    const lang = opts?.langOverride ?? (hindiText(q) ? 1 : l);
    if (lang !== l) {
      previous.current = lang;
      language(lang);
    }
    const isVoiceTurn = Boolean(opts?.voiceMode || (speak && talk.current));
    release();
    if (classify(q) === "emergency") {
      end(true);
      emergency();
      return;
    }
    const id = epoch.current;
    const c = (controller.current = new AbortController());
    const baseTurns = opts?.replaceLast
      ? transcript.current.slice(0, -1)
      : transcript.current;
    const messages: Turn[] = baseTurns
      .filter((t) => t.ok && !t.clarify)
      .slice(-4)
      .flatMap<Turn>((t) => [
        { role: "user", content: t.q },
        { role: "assistant", content: t.a },
      ]);
    messages.push({ role: "user", content: q });
    const a: Pair = { q, a: "", lang };
    follow.current = true;
    setAway(false);
    setVoiceStep("");
    setVoiceReply("");
    render([...baseTurns.slice(-15), a]);
    warn("");
    suggest([]);
    write("");
    show("waiting");
    let answer = "",
      speechBuffer = "",
      done = false,
      playing = false;

    const queue: Array<{ text: string; urlPromise: Promise<string | null> | null }> = [];

    function speechError() {
      if (id !== epoch.current || !speak || !mounted.current) return;
      clearTimeout(watch.current);
      speak = false;
      queue.length = 0;
      playing = false;
      talk.current = false;
      toggle(false);
      stopAudio();
      warn(
        [
          "Audio unavailable. The text reply is still available.",
          "आवाज़ उपलब्ध नहीं है। आप जवाब पढ़ सकते हैं।",
        ][lang],
      );
      show("idle");
    }

    function pumpSpeech() {
      if (!speak || id !== epoch.current || playing) return;
      const next = queue.shift();
      if (!next) {
        if (done) {
          show("idle");
          if (talk.current && !pauseRef.current) {
            // Brief 280ms guard prevents reopening the mic during speaker tail echo.
            watch.current = window.setTimeout(() => {
              if (epoch.current === id && talk.current && !pauseRef.current) {
                void hear(lang);
              }
            }, 280);
          }
        }
        return;
      }
      playing = true;
      show("speaking");
      watch.current = window.setTimeout(speechError, 35000);
      playPreparedSpeech(next.text, lang, next.urlPromise, {
        onDone: () => {
          if (id !== epoch.current) return;
          clearTimeout(watch.current);
          playing = false;
          pumpSpeech();
        },
        onFail: speechError,
      });
    }

    function enqueueSentence(text: string) {
      const cleaned = cleanForSpeech(text);
      if (!cleaned || !speak || id !== epoch.current) return;
      // Prefetch TTS immediately while earlier audio plays or later tokens stream!
      const urlPromise = prefetchSpeechUrl(cleaned, lang, c.signal);
      queue.push({ text: cleaned, urlPromise });
      pumpSpeech();
    }

    function drainSpeech(flush: boolean) {
      if (!speak) return;
      for (;;) {
        const { sentence, rest } = popSpeakableSentence(speechBuffer, flush);
        if (!sentence) {
          speechBuffer = rest;
          break;
        }
        speechBuffer = rest;
        enqueueSentence(sentence);
        if (flush) break;
      }
    }

    const p = profileRef.current;
    const payloadProfile =
      p.name || p.age !== undefined || p.sex || p.conditions
        ? {
            ...(p.name?.trim() ? { name: p.name.trim() } : {}),
            ...(p.age !== undefined ? { age: p.age } : {}),
            ...(p.sex ? { sex: p.sex } : {}),
            ...(p.conditions?.trim() ? { conditions: p.conditions.trim() } : {}),
          }
        : undefined;
    try {
      const r = await post(
        {
          messages,
          lang,
          specialty: specialtyRef.current,
          ...(payloadProfile ? { profile: payloadProfile } : {}),
          ...(opts?.skipClarify ? { skipClarify: true } : {}),
          ...(isVoiceTurn ? { voiceMode: true } : {}),
        },
        c.signal,
      );
      if (!r.ok || !r.body) {
        const err = (await r.json()).error;
        if (id !== epoch.current) return;
        if (err === "emergency") {
          end(true);
          emergency();
          return;
        }
        throw Error(err);
      }
      for await (const packet of records<Packet>(r.body)) {
        if (epoch.current !== id) return;
        if (packet.error) throw Error(packet.error);
        if (packet.step) {
          setVoiceStep(packet.step);
          updateLast({ step: packet.step });
        }
        const meta: Partial<Pair> = {};
        if (packet.source !== undefined) meta.source = packet.source;
        if (packet.sources !== undefined) meta.sources = packet.sources;
        if (packet.medicines !== undefined) meta.medicines = packet.medicines;
        if (packet.confidence !== undefined) meta.confidence = packet.confidence;
        if (packet.specialistHint !== undefined)
          meta.specialistHint = packet.specialistHint;
        if (packet.explain !== undefined) meta.explain = packet.explain;
        if (packet.clarify !== undefined) meta.clarify = packet.clarify;
        if (packet.warning !== undefined) meta.warning = packet.warning;
        if (Object.keys(meta).length) updateLast(meta);
        if (packet.text) {
          answer += packet.text;
          speechBuffer += packet.text;
          setVoiceReply(cleanForSpeech(answer));
          setVoiceStep("");
          updateLast({ a: answer, step: undefined });
          if (!playing) show("streaming");
          if (speak) drainSpeech(false);
        }
        if (packet.done) {
          done = true;
          setVoiceStep("");
          updateLast({ ok: true, step: undefined });
          if (speak) {
            drainSpeech(true);
            pumpSpeech();
          } else {
            show("idle");
          }
        }
        if (packet.suggestions) suggest(packet.suggestions);
      }
      if (!done) throw Error("incomplete");
    } catch (e) {
      if (id !== epoch.current || done || !mounted.current) return;
      const code = (e as Error).message;
      fail(
        (Object.hasOwn(unavailable, code)
          ? unavailable[code as keyof typeof unavailable]
          : unavailable.offline)[lang],
      );
    }
  }
  const busy = phase !== "idle";
  const prompt = ["Ask a follow-up…", "अगला सवाल पूछें…"][l];
  const status = {
    waiting: ["Searching…", "खोज जारी है…"],
    listening: ["Listening…", "सुन रहे हैं…"],
    speaking: ["Speaking…", "बोल रहे हैं…"],
    streaming: ["Replying…", "जवाब आ रहा है…"],
    idle: ["GRAMIN Assistant", "ग्रामीन सहायक"],
  }[phase][l];

  const activeSpec = getSpecialty(specialty);
  const hasProfile = Boolean(
    profile.name?.trim() ||
      profile.age !== undefined ||
      profile.sex ||
      profile.conditions?.trim(),
  );
  return (
    <div className="narrow dialogpage">
      <div className="row spread chat-top">
        <div className="eyebrow">
          <Sparkles /> GRAMIN AI · {activeSpec.label[l]}
        </div>
        <div className="row chat-actions">
          <button
            className={"soft connect-toggle " + (showProfile ? "active" : "")}
            onClick={() => setShowProfile((v) => !v)}
          >
            {hasProfile
              ? l
                ? profile.name?.trim() || "जानकारी दर्ज"
                : profile.name?.trim() || "Intake set"
              : l
                ? "मेरी जानकारी"
                : "Patient info"}
          </button>
          <button
            className={"soft connect-toggle " + (showConnect ? "active" : "")}
            onClick={() => {
              const next = !showConnect;
              if (next) {
                const lastHealth = transcript.current
                  .slice()
                  .reverse()
                  .find((t) => classify(t.q) !== "schemes");
                setConnectSpec(lastHealth?.specialistHint?.specialty || specialty);
                setConnectDisease(lastHealth?.q || "");
              }
              setShowConnect(next);
            }}
          >
            <Stethoscope />
            {["Connect Doctor", "डॉक्टर से जुड़ें"][l]}
          </button>
          <button
            className="more"
            onClick={() => {
              end(true);
              warn("");
              render([]);
              suggest([]);
              write("");
              setAway(false);
              setShowConnect(false);
              setProfile({ name: "", age: undefined, sex: "", conditions: "" });
              follow.current = true;
            }}
          >
            <RotateCcw />
            {["New chat", "नई बातचीत"][l]}
          </button>
        </div>
      </div>

      {showProfile && (
        <div className="intake-bar">
          <div className="intake-grid">
            <input
              maxLength={40}
              value={profile.name || ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, name: e.target.value }))
              }
              placeholder={l ? "नाम (वैकल्पिक)" : "First name (optional)"}
              aria-label={l ? "नाम" : "First name"}
            />
            <input
              type="number"
              min={0}
              max={120}
              value={profile.age ?? ""}
              onChange={(e) =>
                setProfile((p) => ({
                  ...p,
                  age: e.target.value === "" ? undefined : Number(e.target.value),
                }))
              }
              placeholder={l ? "उम्र" : "Age"}
              aria-label={l ? "उम्र" : "Age"}
            />
            <select
              className="intake-select"
              value={profile.sex || ""}
              onChange={(e) =>
                setProfile((p) => ({
                  ...p,
                  sex: e.target.value as PatientProfile["sex"],
                }))
              }
              aria-label={l ? "लिंग" : "Sex"}
            >
              <option value="">{l ? "लिंग (वैकल्पिक)" : "Sex (optional)"}</option>
              <option value="female">{l ? "महिला" : "Female"}</option>
              <option value="male">{l ? "पुरुष" : "Male"}</option>
              <option value="other">{l ? "अन्य" : "Other"}</option>
            </select>
            <input
              maxLength={160}
              value={profile.conditions || ""}
              onChange={(e) =>
                setProfile((p) => ({ ...p, conditions: e.target.value }))
              }
              placeholder={
                l
                  ? "एलर्जी या पुरानी बीमारी (जैसे अस्थमा)"
                  : "Allergies / conditions (optional)"
              }
              aria-label={l ? "एलर्जी या बीमारी" : "Allergies or conditions"}
            />
          </div>
          <div className="row spread intake-foot">
            <small>
              {l
                ? "वैकल्पिक — केवल इस बातचीत की मेमोरी में रहता है, कहीं सेव नहीं होता।"
                : "Optional — kept only in memory for this chat, never saved."}
            </small>
            <button
              type="button"
              className="more"
              onClick={() => setShowProfile(false)}
            >
              {l ? "हो गया" : "Done"}
            </button>
          </div>
        </div>
      )}

      <div
        className="spec-strip"
        role="tablist"
        aria-label={l ? "विशेषता चुनें" : "Health specialty mode"}
      >
        {SPECIALTIES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={specialty === s.id}
            aria-pressed={specialty === s.id}
            onClick={() => {
              setSpecialty(s.id);
              setConnectSpec(s.id);
              suggest([]);
            }}
          >
            {s.label[l]}
          </button>
        ))}
      </div>

      <div className="thread-wrap">
        <div
          className="thread"
          ref={panel}
          onScroll={(e) => {
            const div = e.currentTarget;
            const atBottom =
              div.scrollHeight - div.scrollTop - div.clientHeight < 90;
            follow.current = atBottom;
            setAway(!atBottom && div.scrollHeight - div.clientHeight > 120);
          }}
        >
          <div className="thread-inner" ref={inner}>
            {showConnect ? (
              <ConnectDoctor
                l={l}
                initialSpecialty={connectSpec}
                initialDisease={connectDisease}
                onClose={() => setShowConnect(false)}
              />
            ) : turns.length === 0 ? (
              <div className="chat-empty">
                <div className="empty-badge" aria-hidden="true">
                  <Sparkles />
                </div>
                <h2>
                  {["How can I help today?", "मैं आज आपकी क्या मदद करूँ?"][l]}
                </h2>
                <p>
                  {l
                    ? `${activeSpec.label[1]} मोड — लक्षण, बीमारी की पूरी जानकारी, देखभाल, ओटीसी विकल्प या सरकारी योजना पूछें। यह एआई मार्गदर्शन है, डॉक्टर का विकल्प नहीं।`
                    : `${activeSpec.label[0]} guidance — ask about symptoms, detailed conditions, home care, OTC options, or schemes. AI education, not a licensed doctor.`}
                </p>
                <Starters
                  l={l}
                  specialty={specialty}
                  send={(t) => void send(t, auto)}
                />
              </div>
            ) : (
              turns.map((t, i) => {
                const intent = classify(t.q);
                const allSources =
                  t.sources && t.sources.length
                    ? t.sources
                    : t.source
                      ? [t.source]
                      : [];
                const isStreaming = i === turns.length - 1 && !t.ok && !t.stopped;
                return (
                  <div key={i} className="exchange">
                    <div className="bubble">{t.q}</div>
                    <div className="reply">
                      <div className="reply-avatar" aria-hidden="true">
                        <Sparkles />
                      </div>
                      <div className="reply-card">
                        {t.warning && <div className="caution">{t.warning}</div>}
                        {t.a ? (
                          <FormattedReply
                            text={t.a}
                            lang={t.lang}
                            streaming={isStreaming}
                          />
                        ) : !t.stopped ? (
                          <div className="agent-wait">
                            <div className="thinking">
                              <i />
                              <i />
                              <i />
                            </div>
                            {t.step && <span className="shimmer">{t.step}</span>}
                          </div>
                        ) : null}
                        {t.stopped && (
                          <small className="stopped-note">
                            {["Reply stopped", "जवाब रोका गया"][l]}
                          </small>
                        )}

                        {t.clarify && !t.clarifyDone && (
                          <ClarifyCard
                            l={t.lang}
                            prompt={t.clarify}
                            onSubmit={(summary) => {
                              const all = transcript.current.map((item, idx) =>
                                idx === i ? { ...item, clarifyDone: true } : item,
                              );
                              render(all);
                              void send(`${t.q} (${summary})`, auto, {
                                skipClarify: true,
                              });
                            }}
                            onSkip={() => {
                              const all = transcript.current.map((item, idx) =>
                                idx === i ? { ...item, clarifyDone: true } : item,
                              );
                              render(all);
                              void send(t.q, auto, {
                                skipClarify: true,
                                replaceLast: i === all.length - 1,
                              });
                            }}
                          />
                        )}

                        {t.medicines && t.medicines.length > 0 && (
                          <div className="meds">
                            {t.medicines.map((m) => (
                              <article className="medcard" key={m.name}>
                                <div className="medhead">
                                  <span className="medname">
                                    <Pill />
                                    <strong>{m.name}</strong>
                                    <span className="otctag">OTC</span>
                                  </span>
                                  <span
                                    className={
                                      "matchpill " + m.level.toLowerCase()
                                    }
                                  >
                                    <ShieldCheck />
                                    {l
                                      ? `स्रोत पुष्टि ${m.confidence}%`
                                      : `${m.confidence}% source match`}
                                  </span>
                                </div>
                                <div className="matchbar" aria-hidden="true">
                                  <i style={{ width: `${m.confidence}%` }} />
                                </div>
                                <p className="medpurpose">{m.purpose}</p>
                                <p className="medwarn">{m.warnings}</p>
                                <div className="medfoot">
                                  <small>{m.basis}</small>
                                  {m.sourceUrl && (
                                    <a
                                      href={m.sourceUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <Favicon src={m.favicon} />
                                      {m.sourceDomain || ["Label", "स्रोत"][l]}
                                      <ExternalLink />
                                    </a>
                                  )}
                                </div>
                              </article>
                            ))}
                          </div>
                        )}

                        {allSources.length > 0 && (
                          <div className="source-block">
                            <div className="source-chips">
                              {allSources.map((s) => (
                                <a
                                  key={s.url}
                                  className="source-chip"
                                  href={s.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={s.title}
                                >
                                  <Favicon src={s.favicon} />
                                  <span>
                                    {s.title.length > 34
                                      ? s.title.slice(0, 32) + "…"
                                      : s.title}
                                  </span>
                                </a>
                              ))}
                            </div>
                            {t.confidence && (
                              <small className="source-meta">
                                {l
                                  ? `${allSources.length} स्रोत जाँचे गए · पुष्टि ${t.confidence.score}% (${t.confidence.basis})`
                                  : `${allSources.length} ${allSources.length === 1 ? "source" : "sources"} checked · ${t.confidence.score}% match (${t.confidence.basis})`}
                              </small>
                            )}
                          </div>
                        )}

                        {t.explain && (
                          <details className="explain-box">
                            <summary>
                              {l
                                ? "यह सलाह क्यों दी गई? (Explainable AI)"
                                : "Why this guidance?"}
                            </summary>
                            <div className="explain-pills">
                              {t.explain.factors.map((f) => (
                                <span key={f}>{f}</span>
                              ))}
                              {t.explain.safetyChecks.map((s) => (
                                <span className="safety" key={s}>
                                  {s}
                                </span>
                              ))}
                            </div>
                          </details>
                        )}

                        {t.source?.excerpt && (
                          <details
                            className="original"
                            open={!!t.source.catalogue}
                          >
                            <summary>
                              {["Source excerpt", "मूल स्रोत का अंश"][l]}
                            </summary>
                            <p>{t.source.excerpt}</p>
                          </details>
                        )}

                        {(topics.includes(intent as Topic) ||
                          intent === "schemes" ||
                          Boolean(t.specialistHint) ||
                          (t.ok && !busy && !auto && i === turns.length - 1)) && (
                          <div className="row refs">
                            {t.specialistHint && intent !== "schemes" && (
                              <button
                                className="more connect-inline"
                                onClick={() => {
                                  setConnectSpec(t.specialistHint!.specialty);
                                  setConnectDisease(t.q);
                                  setShowConnect(true);
                                }}
                              >
                                <Stethoscope />
                                {l
                                  ? `${t.specialistHint.designation[1].split(" (")[0]} खोजें`
                                  : `Find ${t.specialistHint.designation[0].split(" (")[0]}`}
                              </button>
                            )}
                            {topics.includes(intent as Topic) && (
                              <button
                                className="more"
                                onClick={() => openGuide(intent as Topic)}
                              >
                                <BookOpen />
                                {["Read guide", "गाइड पढ़ें"][l]}
                              </button>
                            )}
                            {intent === "schemes" && (
                              <button
                                className="more"
                                onClick={() => openSchemes(t.q)}
                              >
                                <Landmark />
                                {["Search catalogue", "योजना खोजें"][l]}
                              </button>
                            )}
                            {t.ok && !busy && !auto && i === turns.length - 1 && (
                              <Listen
                                l={t.lang}
                                text={(t.warning ? t.warning + " " : "") + t.a}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        {away && (
          <button
            type="button"
            className="jump-latest"
            onClick={() => {
              follow.current = true;
              setAway(false);
              scrollToBottom(true);
            }}
          >
            {["↓ Latest", "↓ नीचे जाएँ"][l]}
          </button>
        )}
      </div>

      <div className="composer">
        {error && (
          <div className="chatError" role="alert">
            <span>{error}</span>
            {turns.at(-1)?.stopped && (
              <button className="more" onClick={retryLast}>
                {["Retry", "फिर कोशिश करें"][l]}
              </button>
            )}
          </div>
        )}
        {!busy && chips.length > 0 && (
          <div className="prompts dynamic followups">
            {chips.map((t) => (
              <button key={t} onClick={() => void send(t, auto)}>
                {t}
              </button>
            ))}
          </div>
        )}
        <div className="row spread chatctrl">
          <span role="status" className={busy ? "shimmer" : "idle-status"}>
            {status}
          </span>
          <button
            className={"soft " + (auto ? "activevoice" : "")}
            onClick={auto ? () => end() : begin}
          >
            <AudioLines />
            {auto
              ? ["End voice", "बातचीत रोकें"][l]
              : ["Talk hands-free", "आवाज़ से बात करें"][l]}
          </button>
        </div>
        <div className="ask-aura" data-phase={phase}>
          <form
            className="ask"
            onSubmit={(e) => {
              e.preventDefault();
              const typed = value.trim();
              if (!typed) return;
              if (busy) {
                const lastQ = transcript.current.at(-1)?.q;
                const combined = lastQ ? `${lastQ} — ${typed}` : typed;
                void send(combined, auto, { skipClarify: true });
              } else {
                void send(typed, auto);
              }
            }}
          >
            <button
              className="mic"
              type="button"
              aria-label={["Speak", "बोलें"][l]}
              disabled={busy}
              onClick={() => hear(l)}
            >
              <Mic />
            </button>
            <input
              maxLength={600}
              value={value}
              onChange={(e) => write(e.target.value)}
              readOnly={phase === "listening"}
              placeholder={
                busy
                  ? l
                    ? "चलते जवाब में अतिरिक्त जानकारी जोड़ें…"
                    : "Add extra detail mid-reply…"
                  : prompt
              }
              aria-label={prompt}
            />
            {busy && value.trim() ? (
              <button
                key="refine"
                className="submit"
                aria-label={["Send update", "जानकारी जोड़ें"][l]}
              >
                <ArrowRight />
              </button>
            ) : busy ? (
              <button
                key="stop"
                className="submit"
                aria-label={["Stop", "रोकें"][l]}
                type="button"
                onClick={() => end()}
              >
                <Square />
              </button>
            ) : (
              <button
                key="send"
                className="submit"
                aria-label={["Send", "भेजें"][l]}
                disabled={!value.trim()}
              >
                <ArrowRight />
              </button>
            )}
          </form>
        </div>
        <p className="muted chat-note">
          {
            [
              "AI can make mistakes. Verify sources and confirm any medicine with a doctor or pharmacist. Do not share private details.",
              "एआई गलत हो सकता है। स्रोत जाँचें और कोई भी दवा लेने से पहले डॉक्टर या फार्मासिस्ट से सलाह लें। निजी जानकारी न दें।",
            ][l]
          }
        </p>
      </div>

      {auto && (
        <VoiceCall
          l={l}
          phase={phase}
          specialty={specialty}
          transcript={value}
          replyText={voiceReply}
          stepText={voiceStep}
          error={error}
          chips={chips}
          paused={voicePaused}
          onSpecialty={(s) => {
            setSpecialty(s);
            specialtyRef.current = s;
            setConnectSpec(s);
            suggest([]);
          }}
          onLanguage={(n) => {
            previous.current = n;
            language(n);
            if (!voicePaused && phase === "listening") void hear(n);
          }}
          onInterrupt={interruptVoice}
          onTogglePause={togglePauseVoice}
          onChip={(text) => {
            setVoicePaused(false);
            pauseRef.current = false;
            void send(text, true, { voiceMode: true });
          }}
          onEnd={() => end()}
        />
      )}
    </div>
  );
}

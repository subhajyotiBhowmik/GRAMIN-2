"use client";
import { useState, useRef, useEffect } from "react";
import { Mic, Square, Volume2, X, ArrowRight } from "lucide-react";

export type Lang = 0 | 1;
export const locale = ["en-IN", "hi-IN"];

let activeAudio: HTMLAudioElement | null = null;
let activeFetch: AbortController | null = null;
let activeSession = 0;
const audioCache = new Map<string, string>();
const MAX_CACHE = 16;

function cacheAudio(key: string, url: string) {
  if (audioCache.has(key)) audioCache.delete(key);
  audioCache.set(key, url);
  if (audioCache.size > MAX_CACHE) {
    const oldest = audioCache.keys().next().value;
    if (oldest) {
      const oldUrl = audioCache.get(oldest);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      audioCache.delete(oldest);
    }
  }
}

export function stopAudio() {
  activeSession++;
  if (activeFetch) {
    activeFetch.abort();
    activeFetch = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

function browserSpeak(
  text: string,
  l: Lang,
  sessionId: number,
  onDone: () => void,
  onFail: () => void,
) {
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) {
    onFail();
    return;
  }
  const cleanText = text.replace(/[*_`#>]/g, " ").replace(/\s+/g, " ").trim();
  const parts = cleanText.split(/(?<=[।.!?])\s+/).filter(Boolean);
  const voices = synth
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(l ? "hi" : "en"));
  const voice =
    voices.find(
      (v) => v.lang.replace("_", "-").toLowerCase() === locale[l].toLowerCase(),
    ) || voices[0];
  if (!voice && synth.getVoices().length) {
    onFail();
    return;
  }
  function next() {
    if (activeSession !== sessionId) return;
    if (!parts.length) {
      onDone();
      return;
    }
    const u = new SpeechSynthesisUtterance(parts.shift());
    u.lang = locale[l];
    u.rate = 0.94;
    if (voice) u.voice = voice;
    u.onend = next;
    u.onerror = () => {
      if (activeSession === sessionId) onFail();
    };
    synth.speak(u);
  }
  next();
}

export function getSpeechSession() {
  return activeSession;
}

export async function prefetchSpeechUrl(
  text: string,
  l: Lang,
  signal?: AbortSignal,
): Promise<string | null> {
  const cleaned = text.replace(/[*_`#>]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  const cacheKey = `${l}:${cleaned.slice(0, 1500)}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleaned.slice(0, 1500), lang: l }),
      signal,
    });
    if (!res.ok || !res.headers.get("content-type")?.includes("audio")) {
      return null;
    }
    const blob = await res.blob();
    if (signal?.aborted) return null;
    const url = URL.createObjectURL(blob);
    cacheAudio(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

export function playPreparedSpeech(
  text: string,
  l: Lang,
  preparedUrlPromise: Promise<string | null> | null,
  handlers: {
    onDone: () => void;
    onFail: () => void;
  },
): number {
  stopAudio();
  const sessionId = activeSession;
  const cleaned = text.replace(/[*_`#>]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    handlers.onDone();
    return sessionId;
  }
  const run = async () => {
    const url = preparedUrlPromise
      ? await preparedUrlPromise
      : await prefetchSpeechUrl(cleaned, l);
    if (activeSession !== sessionId) return;
    if (url) {
      const played = await new Promise<boolean>((resolve) => {
        if (activeSession !== sessionId) {
          resolve(true);
          return;
        }
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = () => {
          if (activeAudio === audio) activeAudio = null;
          if (activeSession === sessionId) handlers.onDone();
          resolve(true);
        };
        audio.onerror = () => {
          if (activeAudio === audio) activeAudio = null;
          resolve(false);
        };
        audio.play().catch(() => {
          if (activeAudio === audio) activeAudio = null;
          resolve(false);
        });
      });
      if (played || activeSession !== sessionId) return;
    }
    browserSpeak(cleaned, l, sessionId, handlers.onDone, handlers.onFail);
  };
  void run();
  return sessionId;
}

export async function speakText(
  text: string,
  l: Lang,
  handlers: {
    onStart?: () => void;
    onDone: () => void;
    onFail: () => void;
  },
) {
  stopAudio();
  const sessionId = activeSession;
  const cleaned = text.replace(/[*_`#>]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    handlers.onDone();
    return;
  }
  const cacheKey = `${l}:${cleaned.slice(0, 1500)}`;
  handlers.onStart?.();

  const playUrl = (url: string) =>
    new Promise<boolean>((resolve) => {
      if (activeSession !== sessionId) {
        resolve(true);
        return;
      }
      const audio = new Audio(url);
      activeAudio = audio;
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        if (activeSession === sessionId) handlers.onDone();
        resolve(true);
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        resolve(false);
      };
      audio.play().catch(() => {
        if (activeAudio === audio) activeAudio = null;
        resolve(false);
      });
    });

  const cached = audioCache.get(cacheKey);
  if (cached) {
    const ok = await playUrl(cached);
    if (ok || activeSession !== sessionId) return;
  }

  try {
    const c = (activeFetch = new AbortController());
    const res = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleaned.slice(0, 1500), lang: l }),
      signal: c.signal,
    });
    if (activeFetch === c) activeFetch = null;
    if (activeSession !== sessionId) return;
    if (res.ok && res.headers.get("content-type")?.includes("audio")) {
      const blob = await res.blob();
      if (activeSession !== sessionId) return;
      const url = URL.createObjectURL(blob);
      cacheAudio(cacheKey, url);
      const ok = await playUrl(url);
      if (ok || activeSession !== sessionId) return;
    }
  } catch {
    if (activeSession !== sessionId) return;
  }

  browserSpeak(cleaned, l, sessionId, handlers.onDone, handlers.onFail);
}

export function Listen({ text, l }: { text: string; l: Lang }) {
  const [speaking, set] = useState(false),
    [failed, error] = useState(false);
  const token = useRef(0);
  useEffect(() => {
    error(false);
    set(false);
    return () => {
      token.current++;
      stopAudio();
    };
  }, [text, l]);
  function play() {
    const id = ++token.current;
    error(false);
    if (speaking) {
      stopAudio();
      set(false);
      return;
    }
    void speakText(text, l, {
      onStart: () => {
        if (token.current === id) set(true);
      },
      onDone: () => {
        if (token.current === id) set(false);
      },
      onFail: () => {
        if (token.current === id) {
          set(false);
          error(true);
        }
      },
    });
  }
  return (
    <div>
      <button className="soft" onClick={play}>
        {speaking ? <Square /> : <Volume2 />}
        {speaking ? ["Stop audio", "रोकें"][l] : ["Listen", "सुनें"][l]}
      </button>
      {failed && (
        <p role="status">
          {
            [
              "Speech unavailable. Install an English voice on this device and try again.",
              "आवाज़ उपलब्ध नहीं है। डिवाइस पर हिन्दी की आवाज़ इंस्टॉल करके दोबारा कोशिश करें।",
            ][l]
          }
        </p>
      )}
    </div>
  );
}

export type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (e: {
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
};
export type SpeechBrowser = Window & {
  SpeechRecognition?: new () => Recognizer;
  webkitSpeechRecognition?: new () => Recognizer;
};
export function Voice({
  l,
  language,
  close,
  send,
  talk,
}: {
  l: Lang;
  language: (v: Lang) => void;
  close: () => void;
  talk?: () => void;
  send: (value: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    rec = useRef<Recognizer | null>(null);
  const [live, setLive] = useState(false),
    [msg, setMsg] = useState(""),
    [value, setValue] = useState("");
  function cancel() {
    const current = rec.current;
    rec.current = null;
    current?.abort();
  }
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => {
      cancel();
      d.close();
    };
  }, []);
  // Some browsers never issue an end event after a network or permission failure.
  // Release the transcript regardless, including when the user stops manually.
  useEffect(() => {
    if (!live) return;
    const timeout = window.setTimeout(() => {
      cancel();
      setLive(false);
      setMsg(
        [
          "Recording ended. Check the text or use your keyboard.",
          "रिकॉर्डिंग समाप्त। लिखा वाक्य जाँचें या टाइप करें।",
        ][l],
      );
    }, 20000);
    return () => window.clearTimeout(timeout);
  }, [live, l]);
  function start() {
    if (rec.current) {
      const active = rec.current;
      try {
        active.stop();
      } catch {
        cancel();
        setLive(false);
        return;
      }
      window.setTimeout(() => {
        if (rec.current !== active) return;
        cancel();
        setLive(false);
      }, 700);
      return;
    }
    const win = window as SpeechBrowser,
      API = win.SpeechRecognition || win.webkitSpeechRecognition;
    const unsupported = [
      "Speech input unavailable. Try Chrome on HTTPS or localhost, or type below.",
      "आवाज़ से लिखने की सुविधा उपलब्ध नहीं है। HTTPS या localhost पर Chrome आज़माएँ या नीचे लिखें।",
    ][l];
    if (!API || !window.isSecureContext) {
      setMsg(unsupported);
      return;
    }
    setMsg("");
    setValue("");
    try {
      const r = (rec.current = new API());
      r.lang = locale[l];
      r.interimResults = true;
      r.continuous = false;
      let heard = false,
        failed = false;
      r.onresult = (e) => {
        if (rec.current !== r) return;
        const t = Array.from(e.results)
          .map((x) => x[0].transcript)
          .join(" ")
          .trim();
        heard = !!t;
        setValue(t.slice(0, 200));
      };
      r.onerror = (e) => {
        if (rec.current !== r) return;
        failed = true;
        setMsg(
          e.error.includes("not-allowed")
            ? [
                "Microphone blocked. Allow access in site settings or type below.",
                "माइक्रोफ़ोन की अनुमति दें या नीचे लिखें।",
              ][l]
            : e.error === "network"
              ? [
                  "Speech service is offline. Check your connection or type below.",
                  "आवाज़ सेवा से संपर्क नहीं हुआ। इंटरनेट जाँचें या नीचे लिखें।",
                ][l]
              : [
                  "Could not hear you. Check your microphone or type below.",
                  "आवाज़ समझ नहीं आई। माइक्रोफ़ोन जाँचें या नीचे लिखें।",
                ][l],
        );
        rec.current = null;
        setLive(false);
      };
      r.onend = () => {
        if (rec.current !== r) return;
        if (!failed && !heard)
          setMsg(
            ["No speech detected. Try again.", "आवाज़ नहीं मिली। दोबारा बोलें।"][l],
          );
        rec.current = null;
        setLive(false);
      };
      r.start();
      setLive(true);
    } catch {
      rec.current = null;
      setLive(false);
      setMsg(unsupported);
    }
  }
  return (
    <dialog
      className="voice"
      aria-labelledby="voice-label"
      ref={ref}
      onCancel={close}
    >
      <button
        className="close"
        onClick={close}
        aria-label={["Close", "बंद करें"][l]}
      >
        <X />
      </button>
      <h2 id="voice-label">{["Voice assistant", "आवाज़ से पूछें"][l]}</h2>
      <div className="filters">
        {["English", "हिन्दी"].map((n, i) => (
          <button
            key={n}
            disabled={live}
            aria-pressed={l === i}
            onClick={() => {
              setMsg("");
              language(i as Lang);
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <button className={"orb " + (live ? "pulse" : "")} onClick={start}>
        {live ? <Square /> : <Mic />}
        {live ? ["Stop", "रोकें"][l] : ["Start speaking", "बोलना शुरू करें"][l]}
      </button>
      <p role="status">
        {live
          ? ["Listening…", "सुन रहे हैं…"][l]
          : msg ||
            [
              "Your browser may send audio to its speech service. Review the text before sending.",
              "ब्राउज़र ऑडियो अपनी आवाज़ सेवा को भेज सकता है। भेजने से पहले नीचे लिखा वाक्य जाँचें।",
            ][l]}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!live && value.trim()) send(value);
        }}
      >
        <textarea
          aria-label={["Your question", "आपका सवाल"][l]}
          disabled={live}
          maxLength={200}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={["Try “I have a headache”", "जैसे “मेरे सिर में दर्द है”"][l]}
        />
        <button className="primary" disabled={live || !value.trim()}>
          {["Ask GRAMIN", "ग्रामीन से पूछें"][l]}
          <ArrowRight />
        </button>
      </form>
      {talk && (
        <>
          <button className="soft hands" disabled={live} onClick={talk}>
            <Mic />
            {["Talk hands-free", "लगातार बात करें"][l]}
          </button>
          <small>
            {
              [
                "Automatically sends each phrase and listens again after the reply. Your browser may process speech online.",
                "हर वाक्य अपने आप भेजा जाएगा और जवाब के बाद माइक्रोफ़ोन फिर चालू होगा। ब्राउज़र आवाज़ ऑनलाइन संसाधित कर सकता है।",
              ][l]
            }
          </small>
        </>
      )}
    </dialog>
  );
}

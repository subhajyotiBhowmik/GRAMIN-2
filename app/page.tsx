"use client";
import { useState, useEffect } from "react";
import {
  House,
  Stethoscope,
  Landmark,
  Languages,
  ChevronDown,
  PhoneCall,
  Mic,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Flame,
  Thermometer,
  Wind,
  Droplets,
  Bandage,
  Brain,
  ExternalLink,
  TriangleAlert,
  BookOpen,
} from "lucide-react";
import { Conversation, Starters } from "@/components/Conversation";
import { Voice, Listen, stopAudio, type Lang } from "@/components/Voice";
import { Emergency } from "@/components/Emergency";
import { Schemes } from "@/components/Schemes";
import { classify, hindiText } from "@/lib/assistant";
import { guides, topics, type Topic } from "@/lib/guides";
const labels = [
  ["Home", "होम"],
  ["Health guides", "स्वास्थ्य गाइड"],
  ["Schemes", "योजनाएँ"],
  ["Emergency", "आपातकाल"],
];
const icons = [House, Stethoscope, Landmark, PhoneCall];
const routes = ["home", "health", "schemes", "emergency"] as const;
const pictos = [Thermometer, Wind, Brain, Flame, Bandage, Droplets];
const cards = [
  [
    "Health assistant",
    "स्वास्थ्य सहायक",
    "Check symptoms and first aid",
    "लक्षण और प्राथमिक उपचार",
  ],
  [
    "Voice assistant",
    "आवाज़ से पूछें",
    "Speak in Hindi or English",
    "हिन्दी या अंग्रेज़ी में बात करें",
  ],
  [
    "Govt. schemes",
    "सरकारी योजनाएँ",
    "Explore benefits and eligibility",
    "लाभ और पात्रता जानें",
  ],
  [
    "Emergency help",
    "आपात सहायता",
    "Call 112 or share your location",
    "112 पर कॉल करें या स्थान भेजें",
  ],
];
const kinds = ["health", "voice", "schemes", "emergency"] as const;
type Page = (typeof routes)[number] | Topic | "chat";
function route() {
  const s = location.hash.slice(1);
  return [...routes, ...topics, "chat"].includes(s) ? (s as Page) : "home";
}
function Logo() {
  return (
    <a href="#home" className="brand" aria-label="GRAMIN home">
      <img src="/icon.svg" width="43" height="43" alt="" />
      GRAMIN
    </a>
  );
}
export default function Home() {
  const [compact, small] = useState(false);
  const [l, setLang] = useState<Lang>(0),
    [page, setPage] = useState<Page>("home"),
    [voice, mic] = useState(false);
  const [handsFree, hands] = useState(false),
    [readAloud, aloud] = useState(false);
  const [input, write] = useState(""),
    [question, asked] = useState(""),
    [scheme, setScheme] = useState(""),
    [session, newSession] = useState(0);
  function language(v: Lang) {
    setLang(v);
    document.documentElement.lang = v ? "hi" : "en";
    try {
      localStorage.setItem("gramin.language", String(v));
    } catch {}
  }
  useEffect(() => {
    try {
      language(localStorage.getItem("gramin.language") === "1" ? 1 : 0);
    } catch {}
    const media = window.matchMedia("(max-width: 1050px)");
    const size = () => small(media.matches);
    size();
    media.addEventListener("change", size);
    function hash() {
      if (route() !== "chat") {
        hands(false);
        aloud(false);
        asked("");
      }
      setPage(route());
      mic(false);
      stopAudio();
      window.scrollTo(0, 0);
    }
    hash();
    window.addEventListener("hashchange", hash);
    window.speechSynthesis?.getVoices();
    return () => {
      media.removeEventListener("change", size);
      window.removeEventListener("hashchange", hash);
      stopAudio();
    };
  }, []);
  function go(p: Page) {
    setPage(p);
    location.hash = p;
    mic(false);
    stopAudio();
    window.scrollTo(0, 0);
  }
  function ask(raw: string) {
    const q = raw.trim();
    if (!q) return;
    if (hindiText(q)) language(1);
    if (classify(q) === "emergency") {
      write("");
      go("emergency");
      return;
    }
    if (page === "schemes" && voice) {
      setScheme(q);
      newSession((s) => s + 1);
      mic(false);
      return;
    }
    hands(false);
    aloud(voice);
    asked(q);
    write("");
    newSession((s) => s + 1);
    go("chat");
  }
  function startTalk() {
    hands(true);
    aloud(true);
    asked("");
    newSession((s) => s + 1);
    go("chat");
  }
  function speak() {
    stopAudio();
    mic(true);
  }
  function navigate(p: Page) {
    setScheme("");
    newSession((s) => s + 1);
    asked("");
    write("");
    go(p);
  }
  const active =
    page === "chat"
      ? "home"
      : page === "home" || page === "schemes" || page === "emergency"
        ? page
        : "health";
  const askBox = (
    <form
      className="ask"
      onSubmit={(e) => {
        e.preventDefault();
        ask(input);
      }}
    >
      <button
        type="button"
        className="mic"
        onClick={speak}
        title={["Voice assistant", "आवाज़ से पूछें"][l]}
        aria-label={["Voice assistant", "आवाज़ से पूछें"][l]}
      >
        <Mic />
      </button>
      <input
        maxLength={600}
        enterKeyHint="send"
        value={input}
        onChange={(e) => write(e.target.value)}
        placeholder={
          compact
            ? ["Ask GRAMIN…", "अपना सवाल पूछें…"][l]
            : [
                "Ask about symptoms, first aid or schemes…",
                "लक्षण, प्राथमिक उपचार या योजनाओं के बारे में पूछें…",
              ][l]
        }
        aria-label={["Ask GRAMIN", "ग्रामीन से पूछें"][l]}
      />
      <button
        className="submit"
        aria-label={["Send question", "सवाल भेजें"][l]}
        disabled={!input.trim()}
      >
        <ArrowRight />
      </button>
    </form>
  );
  const tiles = (
    <div className="tiles">
      {topics.map((topic, i) => {
        const Icon = pictos[i];
        return (
          <button key={topic} onClick={() => navigate(topic)}>
            <span className={"symbol sym" + i}>
              <Icon />
            </span>
            {guides[topic].name[l]}
          </button>
        );
      })}
    </div>
  );
  const nav = routes.slice(0, 3).map((r, i) => {
    const Icon = icons[i];
    return (
      <button
        aria-current={active === r ? "page" : undefined}
        key={r}
        onClick={() => navigate(r)}
      >
        <Icon />
        {labels[i][l]}
      </button>
    );
  });
  return (
    <>
      <header>
        <div className="shell toolbar">
          <Logo />
          <nav>{nav}</nav>
          <div className="tools">
            <label className="language">
              <Languages />
              <span>{l ? "हिन्दी" : "English"}</span>
              <ChevronDown />
              <select
                value={l}
                onChange={(e) => language(Number(e.target.value) as Lang)}
                aria-label="Language / भाषा"
              >
                <option value={0}>English</option>
                <option value={1}>हिन्दी</option>
              </select>
            </label>
            <button className="sos" onClick={() => navigate("emergency")}>
              <PhoneCall />
              {labels[3][l]}
            </button>
          </div>
        </div>
      </header>
      <main className={page === "chat" ? "shell chat-shell" : "shell"}>
        {page === "home" ? (
          <>
            <section className="hero">
              <div className="scene" />
              <div className="intro">
                <div className="eyebrow">
                  <Sparkles /> {["GRAMIN AI ASSISTANT", "ग्रामीन एआई सहायक"][l]}
                </div>
                <h1>
                  {l ? (
                    <>
                      नमस्ते! मैं आपकी
                      <br />
                      <em>क्या मदद करूँ?</em>
                    </>
                  ) : (
                    <>
                      Namaste! How can I<br />
                      <em>help you today?</em>
                    </>
                  )}
                </h1>
                {askBox}
                <Starters l={l} send={ask} />
              </div>
            </section>
            <section className="block">
              <h2>{["Quick access", "मुख्य सेवाएँ"][l]}</h2>
              <div className="services">
                {cards.map((a, i) => {
                  const k = kinds[i];
                  return (
                    <button
                      className={"service c" + i}
                      key={k}
                      onClick={() => (k === "voice" ? speak() : navigate(k))}
                    >
                      <img src={"/service-" + i + ".webp"} alt="" />
                      <ArrowUpRight />
                      <strong>{a[l]}</strong>
                      <span>{a[l + 2]}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            <section className="block">
              <div className="row spread">
                <h2>{labels[1][l]}</h2>
                <button className="more" onClick={() => navigate("health")}>
                  {["View guides", "गाइड देखें"][l]} <ArrowRight />
                </button>
              </div>
              {tiles}
            </section>
          </>
        ) : (
          <>
            <button className="back" onClick={() => navigate("home")}>
              <ArrowLeft />
              {labels[0][l]}
            </button>
            {page === "chat" ? (
              <Conversation
                key={session}
                l={l}
                initial={question}
                readAloud={readAloud}
                handsFree={handsFree}
                language={language}
                emergency={() => navigate("emergency")}
                openGuide={navigate}
                openSchemes={(q) => {
                  setScheme(q);
                  go("schemes");
                }}
              />
            ) : page === "emergency" ? (
              <Emergency l={l} />
            ) : page === "schemes" ? (
              <Schemes key={session} initial={scheme} l={l} mic={speak} />
            ) : (
              <div className="narrow">
                <div className="eyebrow">
                  <Sparkles />
                  {cards[0][l]}
                </div>
                {page === "health" ? (
                  <>
                    <h1>
                      {
                        [
                          "What do you need help with?",
                          "आपको किस विषय पर मदद चाहिए?",
                        ][l]
                      }
                    </h1>
                    <p>
                      {
                        [
                          "Describe a symptom or choose an adult health guide below. Leave out names and personal details.",
                          "लक्षण लिखें या नीचे वयस्कों के लिए गाइड चुनें। नाम या निजी जानकारी न लिखें।",
                        ][l]
                      }
                    </p>
                  </>
                ) : (
                  <Answer
                    page={page}
                    key={page + session}
                    l={l}
                    emergency={() => navigate("emergency")}
                    query={question}
                  />
                )}
                {askBox}
                <h2 className="gap">
                  {["Adult health guides", "वयस्कों के लिए स्वास्थ्य गाइड"][l]}
                </h2>
                {tiles}
                <p className="muted">
                  {
                    [
                      "The assistant provides general information. It cannot diagnose illness, prescribe medicine or rule out an emergency. For personal advice, contact a clinician.",
                      "ग्रामीन आपके शब्दों से सामान्य जानकारी खोजता है। यह बीमारी का निदान, दवा का सुझाव या खतरे का सही आकलन नहीं कर सकता। व्यक्तिगत सलाह के लिए डॉक्टर से संपर्क करें।",
                    ][l]
                  }
                </p>
                <button className="sos" onClick={() => navigate("emergency")}>
                  <PhoneCall />
                  {["Emergency help · 112", "आपात सहायता · 112"][l]}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <footer className="shell">
        <div className="row">
          <ShieldCheck />
          {
            [
              "General information only. For emergencies in India, call 112.",
              "केवल सामान्य जानकारी। भारत में आपात स्थिति में 112 पर कॉल करें।",
            ][l]
          }
        </div>
        <b>GRAMIN · MICAS</b>
      </footer>
      <nav className="mobile">{nav}</nav>
      {voice && (
        <Voice
          l={l}
          talk={page === "schemes" ? undefined : startTalk}
          language={language}
          close={() => mic(false)}
          send={ask}
        />
      )}
    </>
  );
}
function Answer({
  page,
  l,
  query,
  emergency,
}: {
  page: Topic;
  l: Lang;
  query: string;
  emergency: () => void;
}) {
  const g = guides[page];
  return (
    <article className="response">
      <h1>{g.name[l]}</h1>
      {query && classify(query) === page && (
        <p className="muted">
          {["Guide matched to", "इस सवाल पर मिली गाइड"][l]} “{query}”
        </p>
      )}
      <div className="warning">
        <h3>
          <TriangleAlert />
          {["When to get help", "कब मदद लें"][l]}
        </h3>
        <p>{g.warning[l]}</p>
        <button className="more" onClick={emergency}>
          <PhoneCall />
          {["Emergency help · 112", "आपात सहायता · 112"][l]}
        </button>
      </div>
      <h3>
        <BookOpen />
        {["General care for adults", "वयस्कों के लिए सामान्य देखभाल"][l]}
      </h3>
      <p>{g.steps[l]}</p>
      <div className="row">
        <Listen
          l={l}
          text={g.name[l] + (l ? "। " : ". ") + g.warning[l] + " " + g.steps[l]}
        />
        <a
          target="_blank"
          rel="noreferrer"
          href={"https://www.nhs.uk/" + g.link + "/"}
        >
          {["NHS source (UK)", "NHS स्रोत (ब्रिटेन)"][l]} <ExternalLink />
        </a>
      </div>
    </article>
  );
}

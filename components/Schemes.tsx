import { useState, useEffect } from "react";
import type { Scheme } from "@/lib/axiom/csvDatasetEngine";
import {
  Search,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Mic,
} from "lucide-react";
import { Listen, type Lang } from "./Voice";
type Data = {
  schemes: Scheme[];
  source: string;
  total: number;
  count: number;
  pages: number;
};
export function Schemes({
  l,
  initial,
  mic,
}: {
  l: Lang;
  initial: string;
  mic: () => void;
}) {
  const [q, query] = useState(initial),
    [level, filter] = useState(""),
    [page, jump] = useState(0);
  const [data, set] = useState<Data>(),
    [err, fail] = useState(false),
    [attempt, retry] = useState(0);
  const [db, isDb] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    set(undefined);
    fail(false);
    const timer = setTimeout(
      async () => {
        try {
          const r = await fetch(
            "/api/schemes?" +
              new URLSearchParams({ q, level, page: String(page) }),
            { signal: abort.signal },
          );
          if (!r.ok) throw Error();
          const d: Data = await r.json();
          if (!abort.signal.aborted) {
            set(d);
            isDb(d.source === "Supabase");
          }
        } catch {
          if (!abort.signal.aborted) fail(true);
        }
      },
      q ? 240 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q, page, level, attempt]);
  function update(v: string) {
    query(v);
    jump(0);
  }
  const first = data?.schemes[0];
  const knownName = first?.link.endsWith("/ab-pmjay")
    ? "आयुष्मान भारत, प्रधानमंत्री जन आरोग्य योजना"
    : first?.link.endsWith("/pm-kisan")
      ? "प्रधानमंत्री किसान सम्मान निधि"
      : "";
  const summary = data
    ? l
      ? data.count +
        " योजनाएँ मिलीं। " +
        (knownName ? "इस पेज का पहला परिणाम है " + knownName + "। " : "") +
        "विवरण पढ़ने के लिए योजना चुनें।"
      : data.count +
        " matching schemes. " +
        (first ? "First on this page, " + first.title + ". " : "") +
        "Select a title to read the details."
    : "";
  return (
    <div className="narrow">
      <h1>{["Government schemes", "सरकारी योजनाएँ"][l]}</h1>
      <p>
        {
          [
            "Search by name or topic. Confirm eligibility and current benefits on the official portal.",
            "नाम या विषय से खोजें। पात्रता और मौजूदा लाभ की पुष्टि सरकारी पोर्टल पर करें। मूल विवरण अंग्रेज़ी में हैं।",
          ][l]
        }
      </p>
      <div className="ask search">
        <Search />
        <input
          type="search"
          maxLength={200}
          value={q}
          onChange={(e) => update(e.target.value)}
          aria-label={["Search schemes", "योजना खोजें"][l]}
          placeholder={
            [
              "Search Ayushman, PM Kisan, housing…",
              "आयुष्मान, पीएम किसान, आवास…",
            ][l]
          }
        />
        <button className="mic" onClick={mic} aria-label={["Speak", "बोलें"][l]}>
          <Mic />
        </button>
      </div>
      <div className="filters">
        {!db &&
          ["", "Central", "State"].map((v, i) => (
            <button
              key={v}
              aria-pressed={v === level}
              onClick={() => {
                filter(v);
                jump(0);
              }}
            >
              {
                [
                  ["All levels", "सभी"],
                  ["Central", "केंद्र"],
                  ["State", "राज्य"],
                ][i][l]
              }
            </button>
          ))}
        {["Health", "Education", "Agriculture"].map((v, i) => (
          <button
            key={v}
            aria-pressed={q === v}
            onClick={() => update(v === q ? "" : v)}
          >
            {l ? ["स्वास्थ्य", "शिक्षा", "कृषि"][i] : v}
          </button>
        ))}
        {(q || level) && (
          <button
            onClick={() => {
              update("");
              filter("");
            }}
          >
            {["Clear", "हटाएँ"][l]}
          </button>
        )}
      </div>
      {err ? (
        <div role="alert" className="panel">
          {
            [
              "Could not load the scheme source. Check your connection and server configuration.",
              "डेटा नहीं मिला। कनेक्शन और सर्वर की सेटिंग जाँचें।",
            ][l]
          }{" "}
          <button className="soft" onClick={() => retry(attempt + 1)}>
            {["Retry", "फिर कोशिश करें"][l]}
          </button>
        </div>
      ) : !data ? (
        <p role="status">{["Searching…", "खोज जारी है…"][l]}</p>
      ) : (
        <>
          <div className="row spread">
            <p role="status">
              {data.count.toLocaleString("en-IN")} /{" "}
              {data.total.toLocaleString("en-IN")} {["schemes", "योजनाएँ"][l]} ·{" "}
              {data.source}
            </p>
            <Listen text={summary} l={l} />
          </div>
          {!data.count && (
            <p className="panel">
              {data.total
                ? [
                    "No matches. Try a shorter name or a topic in English.",
                    "कोई परिणाम नहीं। छोटा नाम या अंग्रेज़ी शब्द आज़माएँ।",
                  ][l]
                : [
                    "The selected source has no readable records.",
                    "चुने हुए स्रोत से कोई रिकॉर्ड उपलब्ध नहीं है।",
                  ][l]}
            </p>
          )}
          {data.schemes.map((s) => (
            <details className="scheme" key={s.id}>
              <summary>
                <span>
                  <small>
                    {(s.level
                      ? (l
                          ? s.level === "Central"
                            ? "केंद्र"
                            : "राज्य"
                          : s.level) + " · "
                      : "") + s.category}
                  </small>
                  <strong lang="en">{s.title}</strong>
                  {l === 1 && s.id === first?.id && knownName && (
                    <div>{knownName}</div>
                  )}
                </span>
                <ChevronDown />
              </summary>
              {(
                [
                  ["description", "Overview", "परिचय"],
                  ["benefits", "Benefits", "लाभ"],
                  ["eligibility", "Eligibility", "पात्रता"],
                  ["application", "How to apply", "आवेदन"],
                  ["documents", "Documents", "दस्तावेज़"],
                ] as const
              ).map(
                ([k, en, hi]) =>
                  s[k] && (
                    <section key={k}>
                      <h3>{l ? hi : en}</h3>
                      <p lang="en">{s[k]}</p>
                    </section>
                  ),
              )}
              {s.link && (
                <a
                  className="soft"
                  href={s.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  {["Check source", "स्रोत देखें"][l]} <ExternalLink />
                </a>
              )}
            </details>
          ))}
          {data.pages > 1 && (
            <div className="row pager">
              <button
                className="soft"
                disabled={!page}
                onClick={() => {
                  jump(page - 1);
                  window.scrollTo(0, 0);
                }}
              >
                <ChevronLeft />
                {["Previous", "पीछे"][l]}
              </button>
              {page + 1} / {data.pages}
              <button
                className="soft"
                disabled={page + 1 >= data.pages}
                onClick={() => {
                  jump(page + 1);
                  window.scrollTo(0, 0);
                }}
              >
                {["Next", "आगे"][l]}
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

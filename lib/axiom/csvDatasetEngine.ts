import fs from "node:fs";
import path from "node:path";
export type Scheme = {
  id: string;
  title: string;
  description: string;
  benefits: string;
  eligibility: string;
  application: string;
  documents: string;
  level: string;
  category: string;
  tags: string;
  link: string;
};
// Same quoting rules as ONEVILLAGE. Slice each field once instead of growing
// a string per character across the entire 13 MB snapshot.
function parseCSV(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    start = 0,
    quoted = false;
  const delimiters = /"|,|\r\n|\n|\r/g;
  for (const m of text.matchAll(delimiters)) {
    if (m[0] === '"') {
      quoted = !quoted;
      continue;
    }
    if (quoted) continue;
    let field = text.slice(start, m.index);
    if (field.startsWith('"')) field = field.slice(1, -1).replace(/""/g, '"');
    row.push(field);
    if (m[0] !== ",") {
      if (row.length > 1) rows.push(row);
      row = [];
    }
    start = m.index! + m[0].length;
  }
  if (quoted) throw Error("Unterminated field");
  if (start < text.length || row.length) {
    let field = text.slice(start);
    row.push(
      field.startsWith('"') ? field.slice(1, -1).replace(/""/g, '"') : field,
    );
    rows.push(row);
  }
  return rows;
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
function index(s: Scheme) {
  return {
    s,
    name: normalize(s.title),
    tags: normalize(s.category + " " + s.tags + " " + s.level),
    description: normalize(s.description),
  };
}
type Row = ReturnType<typeof index>;
let cached: Row[] | undefined;
export function loadCsvDataset() {
  if (cached) return cached;
  const rows = parseCSV(
    fs.readFileSync(path.join(process.cwd(), "updated_data.csv"), "utf8"),
  );
  if (rows.shift()?.[0] !== "scheme_name" || !rows.length)
    throw Error("Invalid dataset");
  cached = rows.map((r, i) => {
    if (r.length !== 11 || !r[0]) throw Error("Invalid scheme record");
    const [
      title,
      slug,
      description,
      benefits,
      eligibility,
      application,
      documents,
      level,
      category,
      ,
      tags,
    ] = r.map((v) => v.trim());
    return index({
      id: "csv-" + i,
      title,
      description,
      benefits,
      eligibility,
      application,
      documents,
      level,
      category,
      tags,
      link: "https://www.myscheme.gov.in/schemes/" + encodeURIComponent(slug),
    });
  });
  return cached;
}
const translations: Record<string, string> = {
  आयुष्मान: "ayushman",
  भारत: "bharat",
  आयुषमान: "ayushman",
  स्वास्थ्य: "health",
  स्वास्थ: "health",
  चिकित्सा: "medical",
  इलाज: "health",
  बीमा: "insurance",
  किसान: "kisan",
  किसानों: "farmer",
  खेती: "agriculture",
  कृषि: "agriculture",
  फसल: "crop",
  किसानो: "farmer",
  महिलाओं: "women",
  महिला: "women",
  मातृत्व: "maternity",
  गर्भवती: "pregnant",
  पेंशन: "pension",
  शिक्षा: "education",
  छात्रवृत्ति: "scholarship",
  छात्र: "student",
  आवास: "housing",
  ऋण: "loan",
  लोन: "loan",
  रोजगार: "employment",
  वृद्ध: "old",
  दिव्यांग: "disability",
  सम्मान: "samman",
  निधि: "nidhi",
  बेटी: "beti",
  गरीब: "poor",
  बच्चों: "children",
  मध्य: "madhya",
  प्रदेश: "pradesh",
  केंद्र: "central",
  केंद्रीय: "central",
  राज्य: "state",
  बिहार: "bihar",
  राजस्थान: "rajasthan",
  उत्तर: "uttar",
  महाराष्ट्र: "maharashtra",
  students: "student",
  kisanon: "farmer",
  pensions: "pension",
  bima: "insurance",
  swasthya: "health",
  mahila: "women",
  shiksha: "education",
  farmers: "farmer",
  scholarships: "scholarship",
  schools: "school",
  healthcare: "health",
};
const ignore = new Set(
  "a the for by me show tell i need about what is which find are list open search please available schemes scheme yojana yojna government govt sarkari ke liye batao mujhe ki hai kya ka aur प्राप्त दें बताए बताइए चहिए मिलती मिल सकती मिलता मिलता जानना कर हूँ सूचना जानकारी मदद से चुने मुझे इंडिया वाले help benefits eligibility apply to how do can get and on all my in india indian योजनाएं योजनाएँ योजना योजनाओं सरकारी की के का से हैं है क्या कौन सी मुझे बताओ बताएं बताइए दिखाओ दिखाएं लिए में पर और चाहिए बारे कुछ खोजें लाभ कैसे करें".split(
    " ",
  ),
);
export function terms(query: string) {
  let q = normalize(query)
    .replace(/पी एम|पीएम|प्रधान मंत्री|प्रधानमंत्री|\bpm\b/g, " pradhan mantri ")
    .replace(/\b(pmjay|pm jay|ayushmaan)\b|जन आरोग्य/g, " ayushman ")
    .replace(/किसान सम्मान निधि/g, "kisan samman nidhi");
  if (/आयुष्मान|आयुषमान|ayushman/.test(q))
    q = q.replace(/आयुषमान/g, "ayushman").replace(/कार्ड|card|की जानकारी/g, " ");
  return Array.from(
    new Set(
      q
        .trim()
        .split(/ +/)
        .filter((w) => w && !ignore.has(w))
        .map((w) => translations[w] || w),
    ),
  );
}
export function search(
  rows: Row[],
  query: string,
  level: string,
  page: number,
) {
  const words = terms(query);
  const matches = rows
    .filter((r) => !level || r.s.level === level)
    .map((row) => {
      let score = 0;
      for (const word of words) {
        if (row.name.includes(word)) score += 10;
        else if (row.tags.includes(word)) score += 5;
        else if (row.description.includes(word)) score += 1;
        else return { row, score: -1 };
      }
      if (row.s.level === "Central") score += 0.5;
      if (
        row.s.link.endsWith("/ab-pmjay") &&
        words.some((w) => w === "ayushman" || w === "health")
      )
        score += 8;
      return { row, score };
    })
    .filter((m) => m.score >= 0)
    .sort((a, b) => b.score - a.score);
  const size = 6;
  return {
    total: rows.length,
    count: matches.length,
    page,
    pages: Math.ceil(matches.length / size),
    schemes: matches
      .slice(page * size, (page + 1) * size)
      .map(({ row }) => row.s),
  };
}

// Opt-in, read-only PostgREST. Never use a service role key or modify RLS.
// The original SQL seeds are archived separately from application data.
const seedIds = new Set([
  "b2c3d4e5-f6a1-4b2c-9d3e-4f5a6b7c8d9e",
  "c3d4e5f6-a1b2-4c3d-ae4f-5a6b7c8d9e0f",
  "d4e5f6a1-b2c3-4d4e-bf5a-6b7c8d9e0f1a",
]);
let remote: { until: number; rows: Row[] } | undefined;
export async function database() {
  if (remote && remote.until > Date.now()) return remote.rows;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url?.startsWith("https://") || !key)
    throw Error("Missing configuration");
  const endpoint = new URL("/rest/v1/government_information", url);
  endpoint.searchParams.set(
    "select",
    "id,title,description,category,benefits,eligibility,source_url",
  );
  endpoint.searchParams.set("is_active", "eq.true");
  endpoint.searchParams.set("order", "id");
  const rows: Row[] = [];
  const signal = AbortSignal.timeout(8000);
  for (let offset = 0; ;) {
    endpoint.searchParams.set("offset", String(offset));
    endpoint.searchParams.set("limit", "500");
    const headers: Record<string, string> = {
      apikey: key,
      Prefer: "count=exact",
    };
    if (!key.startsWith("sb_publishable_"))
      headers.Authorization = "Bearer " + key;
    const res = await fetch(endpoint, { headers, cache: "no-store", signal });
    if (!res.ok) throw Error("Database unavailable");
    const batch = await res.json();
    if (!Array.isArray(batch)) throw Error("Invalid response");
    for (const item of batch) {
      if (seedIds.has(item.id)) continue;
      rows.push(
        index({
          id: item.id,
          title: item.title,
          description: item.description,
          benefits: item.benefits || "",
          eligibility: item.eligibility || "",
          application: "",
          documents: "",
          tags: "",
          category: item.category,
          level: "",
          link: /^https:\/\//i.test(item.source_url) ? item.source_url : "",
        }),
      );
    }
    offset += batch.length;
    if (
      !batch.length ||
      offset >= Number(res.headers.get("content-range")?.split("/")[1])
    )
      break;
  }
  remote = { until: Date.now() + 60000, rows };
  return rows;
}

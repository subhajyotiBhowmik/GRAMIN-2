import { classify, clean } from "./assistant.ts";
import { guides, topics, type Topic } from "./guides.ts";
import type {
  Confidence,
  EvidenceLevel,
  Explainability,
  MedicineCard,
  PatientProfile,
  Source,
  SourceKind,
  Turn,
} from "./stream.ts";
import {
  database,
  loadCsvDataset,
  search,
  terms,
} from "./axiom/csvDatasetEngine.ts";
import {
  buildExplainability,
  getSpecialty,
  mapDiseaseToSpecialist,
  type SpecialistHint,
  type SpecialtyId,
} from "./specialties.ts";

type L = 0 | 1;

export type SearchPlan = {
  mode: "emergency" | "schemes" | "health" | "medicine" | "general";
  subject: string;
  searchQuery: string;
  drugTerms: string[];
  guideTopic?: Topic;
  sensitiveMedicine: boolean;
  focus: "benefits" | "eligibility" | "application" | "documents";
};

export type AgenticResult = {
  contextText: string;
  source?: Source;
  sources: Source[];
  medicines: MedicineCard[];
  confidence?: Confidence;
  specialistHint?: SpecialistHint;
  explain?: Explainability;
  warning?: string;
  steps: string[];
};

const safeHttps = (raw: string) => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
};

export function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function faviconFor(url: string) {
  const host = domainOf(url);
  if (!host) return "";
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
}

export function makeSource(
  raw: Omit<Source, "domain" | "favicon"> & { kind: SourceKind },
): Source | null {
  const url = safeHttps(raw.url);
  if (!url) return null;
  const domain = domainOf(url);
  return {
    ...raw,
    url,
    domain,
    favicon: faviconFor(url),
    verified: raw.verified ?? true,
  };
}

export function dedupeSources(list: Array<Source | null | undefined>): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const item of list) {
    if (!item) continue;
    const url = safeHttps(item.url);
    if (!url) continue;
    const key = url.replace(/\/+$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      ...item,
      url,
      domain: item.domain || domainOf(url),
      favicon: item.favicon || faviconFor(url),
    });
  }
  return out;
}

const stripTags = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const trimText = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return t.slice(0, max).replace(/\s+\S*$/, "") + "…";
};

const MEDICINE_RE =
  /\b(medicine|medicines|medication|med|meds|tablet|tablets|pill|pills|syrup|capsule|ointment|cream|drops|otc|paracetamol|acetaminophen|ibuprofen|aspirin|cetirizine|loratadine|ors|oral rehydration|antacid|omeprazole|pantoprazole|painkiller|cough syrup|lozenge|dawa|dawai|dava|goli|dawaiya|dawaiyan|antibiotic|antibiotics|dosage|dose)\b|दवा|दवाई|दवाइयाँ|गोली|टेबलेट|सिरप|मलहम|पैरासिटामोल|पेरासिटामोल|इबुप्रोफेन|ओआरएस|एंटासिड|एंटीबायोटिक|खुराक|दर्द की दवा/i;

const SENSITIVE_MED_RE =
  /\b(pregnant|pregnancy|breastfeed|breastfeeding|baby|babies|infant|newborn|toddler|child|children|kid|kids|bacha|bachcha|bacche|bleeding|blood|vomiting blood|coughing blood|chest|breath|unconscious|seizure|stroke|overdose|poison|allergy|allergic|anaphylaxis|kidney|liver|heart disease|severe|unbearable|antibiotic|antibiotics|steroid|steroids|opioid|prescription|inject|injection|dose|dosage)\b|गर्भ|स्तनपान|बच्च|शिशु|खून|रक्त|असहनीय|गंभीर|एंटीबायोटिक|स्टेरॉयड|इंजेक्शन|सीने|सांस|साँस|बेहोश|किडनी|गुर्दा|लिवर|यकृत|खुराक/i;

const SYMPTOM_TERM_MAP: Array<[RegExp, string, string[]]> = [
  [/\b(fever|feverish|bukhar|bukhaar|feaver|temperature)\b|बुखार|बुख़ार|फीवर/i, "fever", ["acetaminophen"]],
  [/\b(headache|head ache|sir dard|sar dard|sardard|migraine)\b|सिरदर्द|सिर में दर्द|सर दर्द/i, "headache", ["acetaminophen", "ibuprofen"]],
  [/\b(cough|coughing|khansi|khaansi|khasi)\b|खांसी|खाँसी|खासी/i, "cough", ["dextromethorphan"]],
  [/\b(dehydration|dehydrated|thirsty|pani ki kami|paani ki kami|ors)\b|पानी की कमी|निर्जलीकरण|ओआरएस/i, "dehydration", ["oral rehydration"]],
  [/\b(burn|burns|scald|jal gaya|jal gayi|haath jala)\b|जलना|जल गया|जल गई|हल्का जलना/i, "minor burn", ["aloe", "silver sulfadiazine"]],
  [/\b(cut|cuts|scrape|graze|wound|kat gaya|ungli kat)\b|कट गया|कट गई|मामूली कट|छोटा घाव|खरोंच/i, "minor cut", ["antiseptic"]],
  [/\b(cold|runny nose|sneezing|zukam|jukam|sardi)\b|जुकाम|सर्दी|छींक/i, "common cold", ["cetirizine", "acetaminophen"]],
  [/\b(acidity|heartburn|acid reflux|gas|indigestion|pet jalan)\b|एसिडिटी|अम्लता|गैस|सीने में जलन/i, "heartburn", ["calcium carbonate", "famotidine"]],
  [/\b(allergy|itch|itching|hives|khujli)\b|एलर्जी|खुजली/i, "allergy", ["cetirizine"]],
  [/\b(diarrhea|diarrhoea|loose motion|dast)\b|दस्त/i, "diarrhea", ["oral rehydration", "loperamide"]],
  [/\b(sore throat|throat pain|gale mein dard|gala dard)\b|गले में दर्द|गला खराब/i, "sore throat", ["acetaminophen"]],
  [/\b(body pain|body ache|muscle pain|back pain|lower back|badan dard|kamar dard)\b|बदन दर्द|कमर दर्द/i, "back pain", ["acetaminophen", "ibuprofen"]],
  [/\b(knee pain|joint pain|arthritis|sprain|twisted ankle|moch|jodon ka dard)\b|मोच|जोड़ों का दर्द|घुटने में दर्द|गठिया/i, "joint pain sprain", ["ibuprofen"]],
  [/\b(period pain|menstrual cramps?|dysmenorrhea|period|missed period)\b|मासिक धर्म|पीरियड/i, "menstrual cramps", ["ibuprofen"]],
  [/\b(pcos|pcod|polycystic ovary)\b|पीसीओएस/i, "polycystic ovary syndrome", []],
  [/\b(vaginal discharge|white discharge|safed pani)\b|सफेद पानी/i, "vaginal discharge", []],
  [/\b(fungal|ringworm|daad|tinea)\b|फंगल|दाद/i, "fungal skin infection", []],
  [/\b(rash|heat rash|eczema|skin infection|daane)\b|दाने|घमौरिया|त्वचा पर दाने/i, "skin rash", ["cetirizine"]],
  [/\b(ear pain|earache|kaan dard)\b|कान दर्द|कान में दर्द/i, "earache", []],
  [/\b(red eye|eye irritation|conjunctivitis|pink eye|aankh lal)\b|आँखों में जलन|आंख लाल/i, "conjunctivitis", []],
  [/\b(anxiety|panic|stress|overthinking|tension|ghabrahat)\b|तनाव|चिंता|घबराहट/i, "anxiety stress", []],
  [/\b(insomnia|trouble sleeping|cannot sleep|neend nahi)\b|नींद नहीं आती/i, "insomnia", []],
  [/\b(sinus|sinusitis|blocked nose)\b|साइनस|नाक बंद/i, "sinusitis", ["acetaminophen"]],
  [/\b(diabetes|high sugar|blood sugar)\b|मधुमेह|शुगर/i, "diabetes", []],
  [/\b(blood pressure|hypertension|high bp)\b|ब्लड प्रेशर|बीपी/i, "high blood pressure", []],
];

const DRUG_NAME_MAP: Array<[RegExp, string]> = [
  [/paracetamol|acetaminophen|dolo|crocin|calpol|tylenol|पैरासिटामोल|पेरासिटामोल/i, "acetaminophen"],
  [/ibuprofen|brufen|advil|motrin|इबुप्रोफेन/i, "ibuprofen"],
  [/aspirin|disprin|एस्पिरिन/i, "aspirin"],
  [/cetirizine|zyrtec|okacet|सिट्रिज़िन|सेटीरिज़िन/i, "cetirizine"],
  [/loratadine|claritin|लॉराटाडीन/i, "loratadine"],
  [/famotidine|pepcid|फैमोटिडाइन/i, "famotidine"],
  [/antacid|eno|digene|gelusil|calcium carbonate|एंटासिड|डाइजीन/i, "calcium carbonate"],
  [/ors|oral rehydration|electral|ओआरएस/i, "oral rehydration"],
  [/dextromethorphan|डेक्सट्रोमेथॉर्फन/i, "dextromethorphan"],
  [/loperamide|imodium|लोपेरामाइड/i, "loperamide"],
  [/omeprazole|pantoprazole|ओमेप्राज़ोल|पैंटोप्राज़ोल/i, "omeprazole"],
];

// Conservative adult OTC reference map used only to guide OpenFDA queries
// and anchor warnings when live data is temporarily sparse.
const OTC_FALLBACKS: Record<
  string,
  { name: string; generic: string; purpose: [string, string]; warnings: [string, string] }
> = {
  acetaminophen: {
    name: "Paracetamol (Acetaminophen)",
    generic: "ACETAMINOPHEN",
    purpose: [
      "Common OTC option for mild-to-moderate pain and fever in adults.",
      "वयस्कों में हल्के से मध्यम दर्द और बुखार के लिए सामान्य ओवर-द-काउंटर विकल्प।",
    ],
    warnings: [
      "Avoid exceeding the pack limit; do not combine with other paracetamol products. Consult a doctor if you have liver disease or drink alcohol regularly.",
      "पैकेट पर लिखी सीमा से अधिक न लें और पैरासिटामोल वाली अन्य दवाओं के साथ न मिलाएँ। लिवर की बीमारी हो तो डॉक्टर से पूछें।",
    ],
  },
  ibuprofen: {
    name: "Ibuprofen",
    generic: "IBUPROFEN",
    purpose: [
      "Common OTC NSAID for mild adult pain, headache, or inflammation.",
      "वयस्कों में हल्के दर्द, सिरदर्द या सूजन के लिए सामान्य विकल्प।",
    ],
    warnings: [
      "Avoid with stomach ulcers, kidney disease, dehydration, or pregnancy without medical advice. Take with food/water and confirm with a pharmacist.",
      "पेट में अल्सर, किडनी की समस्या, पानी की कमी या गर्भावस्था में डॉक्टर की सलाह के बिना न लें। भोजन के साथ और फार्मासिस्ट से पुष्टि करके लें।",
    ],
  },
  "oral rehydration": {
    name: "Oral Rehydration Salts (ORS)",
    generic: "ORAL REHYDRATION SALTS",
    purpose: [
      "First-line OTC fluid and electrolyte replacement for mild dehydration.",
      "हल्की पानी की कमी में तरल और इलेक्ट्रोलाइट की पूर्ति के लिए प्राथमिक विकल्प।",
    ],
    warnings: [
      "Mix strictly with clean drinking water as directed on the packet. Seek urgent care for persistent dizziness, very little urine, confusion, or inability to keep fluids down.",
      "पैकेट के निर्देशानुसार साफ़ पानी में ही घोलें। लगातार चक्कर, बहुत कम पेशाब, भ्रम या उल्टी न रुकने पर तुरंत डॉक्टर से मिलें।",
    ],
  },
  cetirizine: {
    name: "Cetirizine",
    generic: "CETIRIZINE",
    purpose: [
      "Common OTC antihistamine for mild allergic symptoms like sneezing or itching.",
      "छींक या खुजली जैसे हल्के एलर्जी लक्षणों के लिए सामान्य एंटीहिस्टामाइन।",
    ],
    warnings: [
      "May cause drowsiness; avoid driving if affected. Check with a doctor or pharmacist if pregnant, breastfeeding, or having kidney issues.",
      "इससे नींद आ सकती है। गर्भावस्था, स्तनपान या किडनी की समस्या होने पर डॉक्टर या फार्मासिस्ट से पूछें।",
    ],
  },
  "calcium carbonate": {
    name: "Antacid (Calcium Carbonate)",
    generic: "CALCIUM CARBONATE",
    purpose: [
      "Common OTC option for occasional mild heartburn or acidity.",
      "कभी-कभार हल्की एसिडिटी या जलन के लिए सामान्य एंटासिड।",
    ],
    warnings: [
      "Chest pain can mimic heartburn — call 112 for sudden, severe, or spreading chest pain. Avoid long-term self-use without medical review.",
      "सीने का दर्द एसिडिटी जैसा लग सकता है — अचानक या तेज़ सीने के दर्द में 112 पर कॉल करें। लंबे समय तक बिना सलाह न लें।",
    ],
  },
};

export function planSearch(history: Turn[]): SearchPlan {
  const latest = history.at(-1)?.content || "";
  let subject = latest;
  let kind = classify(latest);

  const followup =
    /^(what about|what else|what documents|which documents|which papers|what is the eligibility|can you|दस्तावेज|कागज़|पात्रता|आवेदन|when|where|who|why|how|can i|tell me more|and |is it|in hindi|in english|explain|more|what medicine|which medicine|any tablet|aur |aur kya|और|कैसे|कब|कौन|क्या|फिर|इसके|इसमें|बताओ|हिंदी|हिन्दी|कौन सी दवा|दवा बताओ)/i.test(
      latest.trim(),
    );

  if (
    ((kind === "unknown" || MEDICINE_RE.test(latest)) && followup) ||
    (kind === "schemes" &&
      /^(this scheme|the scheme|इस योजना|यह योजना|what documents|please explain the scheme|how to apply for this)/i.test(
        latest.trim(),
      ))
  ) {
    for (const prior of history.slice(0, -1).reverse()) {
      if (prior.role !== "user") continue;
      const k = classify(prior.content);
      if (k === "schemes" || topics.includes(k as Topic)) {
        kind = k;
        subject = prior.content;
        break;
      }
    }
  }

  if (classify(latest) === "emergency") {
    return {
      mode: "emergency",
      subject: latest,
      searchQuery: latest,
      drugTerms: [],
      sensitiveMedicine: true,
      focus: "benefits",
    };
  }

  const combined = latest === subject ? latest : `${subject} ${latest}`;
  const isMedicineAsk = MEDICINE_RE.test(latest) || MEDICINE_RE.test(combined);
  const sensitiveMedicine = SENSITIVE_MED_RE.test(combined);
  const focus = /documents|proof|papers|दस्तावेज|कागज|कागज़/i.test(latest)
    ? "documents"
    : /eligible|eligibility|qualify|पात्र|कौन/i.test(latest)
      ? "eligibility"
      : /apply|application|आवेदन/i.test(latest)
        ? "application"
        : "benefits";

  if (kind === "schemes" && !isMedicineAsk) {
    return {
      mode: "schemes",
      subject,
      searchQuery: subject,
      drugTerms: [],
      sensitiveMedicine: false,
      focus,
    };
  }

  const drugSet = new Set<string>();
  for (const [re, name] of DRUG_NAME_MAP) {
    if (re.test(combined)) drugSet.add(name);
  }
  let mappedQuery = "";
  for (const [re, enTopic, meds] of SYMPTOM_TERM_MAP) {
    if (re.test(combined)) {
      if (!mappedQuery) mappedQuery = enTopic;
      if (!sensitiveMedicine) {
        for (const m of meds) {
          if (m === "oral rehydration" || m === "acetaminophen" || m === "ibuprofen" || m === "cetirizine" || m === "calcium carbonate") {
            drugSet.add(m);
          }
        }
      }
    }
  }

  const guideTopic = topics.includes(kind as Topic)
    ? (kind as Topic)
    : mappedQuery === "fever"
      ? "fever"
      : mappedQuery === "headache"
        ? "headache"
        : mappedQuery === "cough"
          ? "cough"
          : mappedQuery === "dehydration"
            ? "dehydration"
            : mappedQuery === "minor burn"
              ? "burn"
              : mappedQuery === "minor cut"
                ? "cut"
                : undefined;

  const isHealth =
    !!guideTopic ||
    !!mappedQuery ||
    isMedicineAsk ||
    kind === "health" ||
    kind === "complex";

  if (isMedicineAsk && !sensitiveMedicine) {
    return {
      mode: "medicine",
      subject,
      searchQuery: mappedQuery || Array.from(drugSet)[0] || clean(combined),
      drugTerms: Array.from(drugSet).slice(0, 2),
      guideTopic,
      sensitiveMedicine,
      focus,
    };
  }

  if (isHealth) {
    return {
      mode: "health",
      subject,
      searchQuery: mappedQuery || guideTopic || clean(combined),
      drugTerms: sensitiveMedicine ? [] : Array.from(drugSet).slice(0, 2),
      guideTopic,
      sensitiveMedicine,
      focus,
    };
  }

  return {
    mode: "general",
    subject: latest,
    searchQuery: clean(latest) || latest,
    drugTerms: [],
    sensitiveMedicine: false,
    focus,
  };
}

export function computeConfidence(signals: {
  hasOpenFda?: boolean;
  hasOfficialGuide?: boolean;
  hasMedlinePlus?: boolean;
  hasRxNorm?: boolean;
  pubmedCount?: number;
  hasCatalogue?: boolean;
  hasWeb?: boolean;
}): Confidence {
  let score = 0;
  const reasons: string[] = [];
  if (signals.hasOpenFda) {
    score += 38;
    reasons.push("OpenFDA OTC label");
  }
  if (signals.hasOfficialGuide) {
    score += 28;
    reasons.push("NHS guide");
  }
  if (signals.hasMedlinePlus) {
    score += 24;
    reasons.push("MedlinePlus");
  }
  if (signals.hasCatalogue) {
    score += 55;
    reasons.push("myScheme dataset");
  }
  if (signals.hasRxNorm) {
    score += 12;
    reasons.push("RxNorm");
  }
  if ((signals.pubmedCount || 0) > 0) {
    score += Math.min(18, signals.pubmedCount! >= 50 ? 18 : 10);
    reasons.push(`PubMed (${signals.pubmedCount!.toLocaleString("en-IN")})`);
  }
  if (signals.hasWeb && score < 50) {
    score += 20;
    reasons.push("Wikipedia");
  }
  score = Math.max(0, Math.min(96, score));
  const level: EvidenceLevel =
    score >= 70 ? "High" : score >= 40 ? "Moderate" : "Limited";
  return {
    score,
    level,
    basis: reasons.length ? reasons.join(" · ") : "No external source matched",
  };
}

async function fetchJson<T>(url: string, ms = 4500): Promise<T | null> {
  try {
    const r = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "GRAMIN-Assistant/0.5" },
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

async function fetchText(url: string, ms = 4500): Promise<string | null> {
  try {
    const r = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "GRAMIN-Assistant/0.5" },
      signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  }
}

type FdaResponse = {
  results?: Array<{
    openfda?: {
      brand_name?: string[];
      generic_name?: string[];
      substance_name?: string[];
      spl_set_id?: string[];
    };
    purpose?: string[];
    indications_and_usage?: string[];
    warnings?: string[];
    do_not_use?: string[];
    active_ingredient?: string[];
  }>;
};

async function queryOpenFda(term: string) {
  const safe = term.replace(/[^a-zA-Z0-9 ]/g, "").trim();
  if (!safe) return null;
  const searchExpr =
    safe === "oral rehydration"
      ? `openfda.product_type:"HUMAN+OTC+DRUG"+AND+indications_and_usage:rehydration`
      : `openfda.product_type:"HUMAN+OTC+DRUG"+AND+openfda.generic_name:"${encodeURIComponent(safe.toUpperCase())}"`;
  const url = `https://api.fda.gov/drug/label.json?search=${searchExpr}&limit=1`;
  let data = await fetchJson<FdaResponse>(url);
  if (!data?.results?.length && safe !== "oral rehydration") {
    data = await fetchJson<FdaResponse>(
      `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(safe.toUpperCase())}"&limit=1`,
    );
  }
  const hit = data?.results?.[0];
  if (!hit) return null;
  const generic =
    hit.openfda?.generic_name?.[0] ||
    hit.openfda?.substance_name?.[0] ||
    safe.toUpperCase();
  const brand = hit.openfda?.brand_name?.[0] || "";
  const purpose = trimText(
    hit.purpose?.[0] || hit.indications_and_usage?.[0] || "",
    180,
  );
  const warnings = trimText(
    [hit.warnings?.[0], hit.do_not_use?.[0]].filter(Boolean).join(" "),
    240,
  );
  const setId = hit.openfda?.spl_set_id?.[0];
  const refUrl = setId
    ? `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(setId)}`
    : `https://openfda.gov/apis/drug/label/`;
  const source = makeSource({
    title: `FDA Label · ${generic.charAt(0) + generic.slice(1).toLowerCase()}`,
    url: refUrl,
    excerpt: trimText([purpose, warnings].filter(Boolean).join(" — "), 420),
    kind: "drug-label",
  });
  return { generic, brand, purpose, warnings, source };
}

async function queryMedlinePlus(term: string, rawUserQuery = "") {
  const safe = term.trim().slice(0, 80);
  if (!safe) return null;
  const xml = await fetchText(
    `https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encodeURIComponent(safe)}&retmax=4`,
  );
  if (!xml) return null;
  const docs = Array.from(
    xml.matchAll(/<document[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g),
  );
  const userLower = `${safe} ${rawUserQuery}`.toLowerCase();
  const alarmTerms = ["hemorrhagic", "ebola", "marburg", "sepsis", "cancer", "tumor"];
  const sources: Source[] = [];
  for (const m of docs) {
    if (sources.length >= 2) break;
    const docUrl = m[1];
    const body = m[2];
    const titleRaw = body.match(/<content name="title">([\s\S]*?)<\/content>/)?.[1] || "";
    const sumRaw = body.match(/<content name="FullSummary">([\s\S]*?)<\/content>/)?.[1] || "";
    const title = stripTags(titleRaw);
    const titleLower = title.toLowerCase();
    // Skip scary secondary matches unless the user asked about them.
    if (
      sources.length >= 1 &&
      alarmTerms.some((t) => titleLower.includes(t) && !userLower.includes(t))
    ) {
      continue;
    }
    const excerpt = trimText(stripTags(sumRaw), 340);
    const src = makeSource({
      title: title ? `MedlinePlus · ${title}` : "MedlinePlus Health Topic",
      url: docUrl,
      excerpt,
      kind: "medical",
    });
    if (src) sources.push(src);
  }
  return sources.length ? sources : null;
}

type RxNormResponse = {
  drugGroup?: {
    conceptGroup?: Array<{
      conceptProperties?: Array<{ rxcui?: string; name?: string }>;
    }>;
  };
};

async function queryRxNorm(term: string) {
  const safe = term.replace(/[^a-zA-Z0-9 ]/g, "").trim();
  if (!safe) return null;
  const data = await fetchJson<RxNormResponse>(
    `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(safe)}`,
  );
  const id = (data as unknown as { idGroup?: { rxnormId?: string[] } })?.idGroup?.rxnormId?.[0];
  if (!id) return null;
  return makeSource({
    title: `RxNorm · ${safe} (RxCUI ${id})`,
    url: `https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=${encodeURIComponent(id)}`,
    excerpt: `Standardized clinical drug identifier verified in NLM RxNorm (RxCUI ${id}).`,
    kind: "drug-label",
  });
}

type PubMedResponse = {
  esearchresult?: { count?: string; idlist?: string[] };
};

async function queryPubMed(term: string) {
  const safe = term.trim().slice(0, 80);
  if (!safe) return null;
  const data = await fetchJson<PubMedResponse>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=2&term=${encodeURIComponent(safe)}`,
  );
  const count = Number(data?.esearchresult?.count || 0);
  const firstId = data?.esearchresult?.idlist?.[0];
  if (!count || !firstId) return null;
  const source = makeSource({
    title: `PubMed · ${count.toLocaleString("en-IN")} studies`,
    url: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(firstId)}/`,
    excerpt: `Indexed biomedical research articles matching "${safe}" on NCBI PubMed.`,
    kind: "literature",
  });
  return { count, source };
}

type WikiSearch = {
  query?: { search?: Array<{ title: string; snippet: string }> };
};

async function queryWikipedia(term: string) {
  const safe = term.trim().slice(0, 90);
  if (!safe) return null;
  const data = await fetchJson<WikiSearch>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(safe)}&format=json&srlimit=2`,
  );
  const hits = data?.query?.search || [];
  if (!hits.length) return null;
  const sources: Source[] = [];
  for (const h of hits.slice(0, 2)) {
    const src = makeSource({
      title: `Wikipedia · ${h.title}`,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, "_"))}`,
      excerpt: trimText(stripTags(h.snippet), 260),
      kind: "web",
    });
    if (src) sources.push(src);
  }
  return sources.length ? sources : null;
}

async function catalogue() {
  return process.env.GRAMIN_SCHEME_SOURCE === "supabase"
    ? await database()
    : loadCsvDataset();
}

export async function runAgenticSearch(
  history: Turn[],
  l: L,
  onStep?: (step: string) => void,
  specialty: SpecialtyId = "general",
  profile?: PatientProfile,
): Promise<AgenticResult> {
  const steps: string[] = [];
  const emit = (en: string, hi: string) => {
    const label = l ? hi : en;
    steps.push(label);
    onStep?.(label);
  };

  emit("Planning multi-source search…", "आधिकारिक स्रोतों की खोज योजना बन रही है…");
  const plan = planSearch(history);
  const latestText = history.at(-1)?.content || "";
  const specialistHint = mapDiseaseToSpecialist(
    `${plan.subject} ${latestText}`,
    specialty,
  );
  const activeSpec = getSpecialty(specialty);
  const profileMinor = profile?.age !== undefined && profile.age < 18;
  const blockPediatricMeds =
    profileMinor || specialty === "pediatrics" || specialistHint.specialty === "pediatrics";
  const blockSensitiveMeds = plan.sensitiveMedicine || blockPediatricMeds;

  if (plan.mode === "schemes") {
    emit(
      "Searching government scheme catalogue & web…",
      "सरकारी योजना डेटाबेस और वेब में खोज जारी है…",
    );
    const rows = await catalogue();
    const words = terms(plan.subject).filter(
      (w) =>
        ![
          "documents",
          "required",
          "पात्रता",
          "दस्तावेज",
          "दस्तावेज़",
          "eligibility",
          "explain",
          "does",
          "cover",
          "need",
          "से",
          "होगा",
          "हैं",
        ].includes(w),
    );
    const found = search(rows, words.join(" "), "", 0);
    const top = found.schemes[0];
    const wiki = top
      ? await queryWikipedia(`${top.title} India scheme`).catch(() => null)
      : await queryWikipedia(`${plan.subject} government scheme India`).catch(() => null);

    if (!top) {
      const webSources = dedupeSources(wiki || []);
      const confidence = computeConfidence({ hasWeb: webSources.length > 0 });
      return {
        contextText: webSources.length
          ? "No exact match in local scheme catalogue. Use only these web snippets and ask user to verify on myscheme.gov.in: " +
            JSON.stringify(webSources.map((s) => ({ title: s.title, excerpt: s.excerpt })))
          : "No matching catalogue records. Ask for a shorter scheme name. Never invent details.",
        source: webSources[0],
        sources: webSources,
        medicines: [],
        confidence,
        steps,
      };
    }

    const raw = top[plan.focus].replace(/\s+/g, " ").trim();
    const excerpt = trimText(raw, 610);
    const firstSentence = excerpt.match(/^.{95,260}?[.।](?=\s)/u)?.[0];
    const glossary = l
      ? " Preserve conditions. Translate eligible family as पात्र परिवार, per annum as प्रति वर्ष, cashless as कैशलेस, up to as तक, listed as सूचीबद्ध."
      : " Preserve eligibility, benefit limits and time periods.";
    const fields = words.length
      ? {
          title: top.title,
          [plan.focus]:
            plan.focus === "benefits" && firstSentence ? firstSentence : excerpt,
          ...(!excerpt ? { description: top.description.slice(0, 380) } : {}),
        }
      : { examples: found.schemes.map((s) => s.title) };

    const primary =
      words.length && top.link
        ? makeSource({
            catalogue: true,
            title: top.title,
            url: top.link,
            excerpt: excerpt || top.description.slice(0, 380),
            kind: "scheme",
          }) || undefined
        : undefined;

    const sources = dedupeSources([primary, ...(wiki || []).slice(0, 1)]);
    const confidence = computeConfidence({
      hasCatalogue: !!primary,
      hasWeb: !!wiki?.length,
    });

    emit("Synthesizing verified scheme answer…", "सत्यापित योजना विवरण तैयार हो रहा है…");
    return {
      contextText:
        "Scheme snapshot. Use only the fields below." +
        glossary +
        " " +
        JSON.stringify(fields),
      warning: l
        ? "लाभ केवल पात्र लोगों को मिलते हैं। आवेदन से पहले आधिकारिक स्रोत से शर्तें जाँचें।"
        : "Benefits depend on eligibility. Check the current conditions at the official source before applying.",
      source: primary || sources[0],
      sources,
      medicines: [],
      confidence,
      steps,
    };
  }

  if (plan.mode === "health" || plan.mode === "medicine" || specialty !== "general") {
    emit(
      blockSensitiveMeds
        ? "Checking official specialty & safety guidance…"
        : `Searching ${activeSpec.label[0]} references (NHS, MedlinePlus, OpenFDA, PubMed)…`,
      blockSensitiveMeds
        ? "सुरक्षित विशेषज्ञ मार्गदर्शन जाँचा जा रहा है…"
        : `${activeSpec.label[1]} के आधिकारिक स्रोत जाँचे जा रहे हैं…`,
    );

    const g = plan.guideTopic ? guides[plan.guideTopic] : undefined;
    const guideSource = g
      ? makeSource({
          title: "NHS · " + g.name[l],
          excerpt: g.steps[l],
          url: "https://www.nhs.uk/" + g.link + "/",
          kind: "guide",
        })
      : null;

    const drugToLookup = blockSensitiveMeds ? [] : plan.drugTerms.slice(0, 2);
    const searchQuery =
      plan.searchQuery ||
      `${activeSpec.queryHint} ${latestText}`.trim().slice(0, 80);
    const pubmedTerm = drugToLookup[0]
      ? `${drugToLookup[0]} ${searchQuery}`
      : searchQuery;

    const [mpRes, pmRes, fdaResults, rxResults] = await Promise.all([
      queryMedlinePlus(searchQuery, latestText),
      queryPubMed(pubmedTerm),
      Promise.all(drugToLookup.map((d) => queryOpenFda(d))),
      Promise.all(drugToLookup.slice(0, 1).map((d) => queryRxNorm(d))),
    ]);

    const fdaHits = fdaResults.filter(Boolean) as NonNullable<
      Awaited<ReturnType<typeof queryOpenFda>>
    >[];
    const rxHits = rxResults.filter(Boolean) as Source[];

    const sources = dedupeSources([
      guideSource,
      ...(mpRes || []).slice(0, 2),
      ...fdaHits.map((f) => f.source),
      ...rxHits,
      pmRes?.source,
    ]);

    const confidence = computeConfidence({
      hasOfficialGuide: !!guideSource,
      hasMedlinePlus: !!mpRes?.length,
      hasOpenFda: fdaHits.length > 0,
      hasRxNorm: rxHits.length > 0,
      pubmedCount: pmRes?.count || 0,
    });

    const medicines: MedicineCard[] = [];
    if (!blockSensitiveMeds && specialistHint.specialty !== "mental") {
      emit(
        "Verifying OTC medicine safety & source match…",
        "ओटीसी दवा की सुरक्षा और स्रोतों की पुष्टि हो रही है…",
      );
      for (const hit of fdaHits) {
        const key = drugToLookup.find((d) =>
          hit.generic.toLowerCase().includes(d.split(" ")[0]),
        );
        const fb = key ? OTC_FALLBACKS[key] : undefined;
        medicines.push({
          name: fb?.name || hit.generic.charAt(0) + hit.generic.slice(1).toLowerCase(),
          generic: hit.generic,
          purpose: fb ? fb.purpose[l] : hit.purpose || "Refer to official OTC drug label.",
          warnings:
            (l && fb ? fb.warnings[1] : hit.warnings || fb?.warnings[l]) ||
            (l
              ? "पैकेट के निर्देश पढ़ें और लेने से पहले डॉक्टर या फार्मासिस्ट से सलाह लें।"
              : "Check the pack label and confirm with a doctor or pharmacist before use."),
          confidence: confidence.score,
          level: confidence.level,
          basis: confidence.basis,
          otc: true,
          sourceUrl: hit.source?.url,
          sourceDomain: hit.source?.domain,
          favicon: hit.source?.favicon,
        });
      }
      if (!medicines.length && drugToLookup.length) {
        for (const d of drugToLookup) {
          const fb = OTC_FALLBACKS[d];
          if (!fb) continue;
          const fallbackConf = computeConfidence({
            hasOfficialGuide: !!guideSource,
            hasMedlinePlus: !!mpRes?.length,
            hasRxNorm: rxHits.length > 0,
            pubmedCount: pmRes?.count || 0,
          });
          medicines.push({
            name: fb.name,
            generic: fb.generic,
            purpose: fb.purpose[l],
            warnings: fb.warnings[l],
            confidence: fallbackConf.score,
            level: fallbackConf.level,
            basis: fallbackConf.basis,
            otc: true,
            sourceUrl: guideSource?.url || mpRes?.[0]?.url,
            sourceDomain: guideSource?.domain || mpRes?.[0]?.domain,
            favicon: guideSource?.favicon || mpRes?.[0]?.favicon,
          });
        }
      }
    }

    const refBlocks: string[] = [];
    if (g) refBlocks.push(`NHS adult guide (${g.name[l]}): ${g.steps[l]}`);
    if (mpRes?.length) {
      refBlocks.push(
        "MedlinePlus: " + mpRes.map((s) => `${s.title} — ${s.excerpt}`).join(" | "),
      );
    }
    if (fdaHits.length) {
      refBlocks.push(
        "OpenFDA OTC Labels: " +
          fdaHits
            .map((f) => `${f.generic}: ${f.purpose}. Warnings: ${f.warnings}`)
            .join(" | "),
      );
    } else if (medicines.length) {
      refBlocks.push(
        "OTC reference: " +
          medicines.map((m) => `${m.name}: ${m.purpose}. Warning: ${m.warnings}`).join(" | "),
      );
    }
    if (pmRes?.count) {
      refBlocks.push(`PubMed research hits: ${pmRes.count} articles.`);
    }

    const warning = blockSensitiveMeds
      ? l
        ? "बच्चों, गर्भावस्था, गंभीर लक्षणों या दवा की खुराक के लिए स्वयं दवा न लें — योग्य डॉक्टर से सलाह लें।"
        : "For children, pregnancy, severe symptoms, or specific dosing, avoid self-medication and consult a qualified doctor."
      : specialistHint.specialty === "mental"
        ? l
          ? "तनाव या मानसिक सहायता के लिए भारत सरकार की निःशुल्क 24×7 टेली-मानस हेल्पलाइन: 14416।"
          : "For free 24×7 confidential mental health support in India, call Tele-MANAS: 14416."
        : undefined;

    const explain = buildExplainability({
      specialty,
      designation: specialistHint.designation[l],
      profile,
      sourcesUsed: sources.length,
      blockedMeds: blockSensitiveMeds || specialistHint.specialty === "mental",
      blockReason: blockPediatricMeds
        ? l
          ? "बच्चों / नाबालिग (18 वर्ष से कम) के लिए दवा सुझाव सुरक्षा कारणों से रोका गया"
          : "Self-medication withheld for pediatric safety (under 18)"
        : undefined,
      hasOtcLabel: medicines.length > 0,
      l,
    });

    return {
      contextText: blockSensitiveMeds
        ? `Sensitive/pediatric/pregnancy/dosing question in ${activeSpec.label[0]} mode. DO NOT recommend any specific medicine or dose. Explain the condition clearly, give safe non-medicine comfort/monitoring tips, ask 1–2 intake questions, and advise consulting a ${specialistHint.designation[0]}. Reference: ` +
          refBlocks.join(" ")
        : refBlocks.length
          ? `Verified multi-source ${activeSpec.label[0]} reference (use ONLY these facts; never prescribe Rx drugs or invent doses): ` +
            refBlocks.join(" ")
          : `No direct database match in ${activeSpec.label[0]} mode. Ask 1–2 clear clinical history questions (duration, severity, associated symptoms) to guide the user better, and recommend consulting a ${specialistHint.designation[0]} if persistent.`,
      warning,
      source: guideSource || sources[0],
      sources,
      medicines,
      confidence,
      specialistHint,
      explain,
      steps,
    };
  }

  emit("Searching reference sources…", "संदर्भ स्रोतों में खोज जारी है…");
  const wiki = await queryWikipedia(plan.searchQuery);
  const sources = dedupeSources(wiki || []);
  const confidence = computeConfidence({ hasWeb: sources.length > 0 });
  return {
    contextText: sources.length
      ? "General reference snippets (answer concisely and note uncertainty if unrelated to health/schemes): " +
        JSON.stringify(sources.map((s) => ({ title: s.title, excerpt: s.excerpt })))
      : "No matching reference. Ask one clarifying question for health or scheme requests. Do not guess.",
    source: sources[0],
    sources,
    medicines: [],
    confidence,
    steps,
  };
}

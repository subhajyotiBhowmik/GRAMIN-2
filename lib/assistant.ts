import type { Topic } from "./guides";
export type Intent =
  Topic | "emergency" | "schemes" | "health" | "unknown" | "complex";
export const hindiText = (s: string) => /[\u0900-\u097f]/.test(s);
export function clean(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[ँ]/gu, "ं")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}
// Safety triggers are checked before similarity ranking. These are not exhaustive.
const danger =
  /\b(112|sos|emergency|ambulance|ambulan[cs]|unconscious|unresponsive|choking|seizure|stroke|poison|overdose|heart attack|chest (pain|pressure|tightness)|chest hurts|pain in (my |the )?chest|breathless|shortness of breath|can t breathe|cannot breathe|unable to breathe|difficulty breathing|gasping|not breathing|trouble breathing|heavy bleeding|bleeding (won t|wont|does not) stop|severe bleeding|worst headache|sudden severe|stiff neck|snake bite|snakebite|electric shock|chemical burn|deep (cut|burn)|passed out|behosh|behoshi|aapatkal)\b|(?:seene|sine|chati|chhati|chhaati|chest).{0,14}(dard|pain|dabav)|(?:saans|sans|saas|breath).{0,25}(nahi|nhi|dikkat|taklif|takleef|mushkil|problem|ruk|phool)|(?:khoon|khun).{0,15}(nahi|nhi|zyada|bahut)|आपात|एम्बुलेंस|एंबुलेंस|एम्बुलन्स|इमरजेंसी|बेहोश|होश नहीं|दिल का दौरा|हार्ट अटैक|दौरा पड़|ज़हर|जहर|सांप ने काट|दम घुट|(?:छाती|सीने|सीना|चेस्ट).{0,14}(?:दर्द|दबाव|जकड़|पेन)|सांस.{0,25}(?:नहीं|दिक्कत|कठिन|तकलीफ|तकलीफ़|परेशानी|फूल|रुक|मुश्किल)|(?:खून|रक्त).{0,20}(?:नहीं|बहुत|ज़्यादा)|बहुत खून|गर्दन अकड़|अचानक.{0,15}(?:सिर|सर).{0,9}दर्द|बिजली का झटका|एसिड से जल/;
const urgentPhrases =
  /\b(chest|breathing problems?|can not breathe|not able to breathe|struggling to breathe|hard to breathe|cant breathe|difficulty in breathing|short of breath|can't breathe|severe headache|head injury|vomiting blood|loss of vision|face droop|slurred speech|weakness on one side|bleeding heavily|bleeding a lot|bleeding will not stop|fainted|gasping for air|deep wound|burn on (my )?face|electrical burns?|chemical burns?|chemical|heart pain|accident|not responding|heartattack|saan[s]? nahi|khoon beh raha|ambulans)\b|(?:saans|sans|saas).{0,20}(?:dikat|pareshani|problem|band)|खून बह रहा|खून की उल्टी|सिर पर चोट|(?:बहुत तेज|असहनीय).{0,10}(?:सिर|सर).{0,10}दर्द|सिर.{0,10}बहुत तेज.{0,5}दर्द|सांस.{0,20}(?:बंद|नही|दिक्कत|लेने में समस्या)|सास लेने में|सीने|छाती|दुर्घटना|एक्सीडेंट|एमरजेंसी|एमबुलेंस|हार्ट अटैक|मदद चाहिए अभी|जल गया चेहरा|चेहरा जल|करंट लगा|लकवा/;
const schemes =
  /आयुष्मान कार्ड|आयुष्मान योजना|किसान सम्मान|छात्रवृत्ति|\b(schemes?|yojna|yojana|ayushman|pmjay|pm kisan|pm jay|scholarships?|subsidy|health insurance|pension|sarkari|government benefits|kisan credit|kisan yojana|ayushmaan|health card|swasthya bima)\b|योजना|सरकारी|आयुष्मान|छात्रवृत्ति|पेंशन|स्वास्थ्य बीमा|पीएम किसान|पी एम किसान|आयुषमान|बीमा योजना|प्रधानमंत्री किसान/;
const complex =
  /खून|रक्त|मवाद|अचानक दर्द|बेहद|\bunbearable\b|(?:उल्टी|गंभीर|दस्त(?!ावेज)|असहनीय|तेज़ दर्द|सिर में चोट)|\b(?:confused|vomiting|diarrh[eo]+a|severe|bleeding|blood|rash|dizzy|injury|numb|swollen|allergy|overwhelming|infected)\b|\b(pregnant|pregnancy|baby|babies|child|children|toddler|infant|kids?|newborn|bacha|bachcha|bacche|bachche|dose|dosage|prescribe|tablet|medicine|medication|dawai|dava|dawa|antibiotics?)\b|बच्च|शिशु|गर्भ|दवा|गोली|खुराक/;
// A small, inspectable nearest-neighbour model trained on multilingual phrases.
// Corpus features are word boundaries and character n-grams, weighted by IDF.
const corpus: Record<Topic, string[]> = {
  fever: [
    "fever",
    "feverish",
    "high temperature",
    "body feels hot",
    "running a temperature",
    "bukhar",
    "bukhaar",
    "feaver",
    "bukhar aa raha hai",
    "bukhar hai",
    "बुखार",
    "बुख़ार",
    "बुखार है",
    "शरीर गर्म",
    "तेज बुखार",
    "तापमान ज़्यादा",
    "फीवर",
  ],
  cough: [
    "cough",
    "coughing",
    "dry cough",
    "khansi",
    "khaansi",
    "khasi",
    "khansi hai",
    "खांसी",
    "सूखी खांसी",
    "खासी",
    "खांसी हो रही",
  ],
  headache: [
    "headache",
    "head ache",
    "head hurts",
    "pain in my head",
    "head is hurting",
    "sir dard",
    "sar dard",
    "sar mein dard",
    "sir dukh raha",
    "sar dukh raha",
    "sir mein dard",
    "sir me dard",
    "sardard",
    "सिरदर्द",
    "सर दर्द",
    "सिर में दर्द",
    "सिर दर्द",
    "सर में दर्द",
    "सिर दुख रहा",
    "सर दुख रहा",
    "सिर में दर्द हो रहा है",
  ],
  cut: [
    "small cut",
    "cuts",
    "cut",
    "कटने पर क्या करूं",
    "cut finger",
    "i cut my hand",
    "minor cuts",
    "scraped knee",
    "graze",
    "small wound",
    "kat gaya",
    "ungli kat gayi",
    "मामूली कट",
    "कट गया",
    "कट गई",
    "छोटा घाव",
    "खरोंच",
  ],
  burn: [
    "minor burns",
    "burns",
    "first aid for burns",
    "जलने",
    "जलने पर क्या करूं",
    "जलने का इलाज",
    "जलने पर प्राथमिक उपचार",
    "burn",
    "burned hand",
    "burnt finger",
    "scald",
    "hot water burn",
    "jal gaya",
    "jal gayi",
    "haath jala",
    "हाथ जल गया",
    "जलना",
    "जल गया",
    "जल गई",
    "हल्का जलना",
    "गर्म पानी से जला",
  ],
  dehydration: [
    "dehydrated",
    "dehydration",
    "very thirsty",
    "dry mouth",
    "pani ki kami",
    "paani ki kami",
    "पानी की कमी",
    "निर्जलीकरण",
    "मुंह सूख रहा",
    "डिहाइड्रेशन",
    "बहुत प्यास",
  ],
};
const stop = new Set(
  clean(
    "how do i what to for a have my please help with me is the am got tell about should can treat इलाज मुझे मेरे मेरेको मुझको मेरा क्या करूं करना चाहिए है हैं में हो रहा रही से बताइए बताओ के लिए का की कृपया बहुत मुझे mujhe hai kya karu karun mera mere ho raha hain bahut",
  ).split(" "),
);
function features(input: string) {
  const x = clean(input)
    .split(" ")
    .filter((w) => !stop.has(w))
    .join(" ");
  const out = new Set<string>();
  if (!x) return out;
  const y = " " + x + " ";
  for (let n = 2; n <= 4; n++)
    for (let j = 0; j <= y.length - n; j++) out.add(y.slice(j, j + n));
  return out;
}
const rows = (Object.keys(corpus) as Topic[]).flatMap((topic) =>
  corpus[topic].map((example) => ({
    topic,
    example: clean(example),
    set: features(example),
  })),
);
const df = new Map<string, number>();
for (const { set } of rows) set.forEach((k) => df.set(k, (df.get(k) || 0) + 1));
function weight(k: string) {
  return (1 + Math.log((rows.length + 1) / (1 + (df.get(k) || 0)))) ** 2;
}
function norm(set: Set<string>) {
  let n = 0;
  set.forEach((k) => (n += weight(k)));
  return Math.sqrt(n);
}
const model = rows.map((r) => ({ ...r, norm: norm(r.set) }));
export function classify(input: string): Intent {
  const q = clean(input);
  if (!q) return "unknown";
  if (
    danger.test(q) ||
    urgentPhrases.test(q) ||
    /emergency help|\b(?:unbearable|sudden) (?:headache|head pain)|headache.{0,12}unbearable|severe head pain|seene mein jalan|सिरदर्द.{0,10}असहनीय|खून नहीं रुक|(?:chemical|electrical) burns?/.test(
      q,
    )
  )
    return "emergency";
  if (schemes.test(q)) return "schemes";
  if (complex.test(q)) return "complex";
  if (/\b(no|not|never|don t|without|nahi|nhi)\b|नहीं|नही /.test(q))
    return "unknown";
  if (
    /^(hi|hello|namaste|help|नमस्ते|हेलो|नमस्कार|मदद|प्राथमिक उपचार बताएं|प्राथमिक उपचार बताओ)$/.test(
      q,
    )
  )
    return "health";
  if (
    /(?:जलन(?!े)|पेट|दिल में|पैर में|आंख में|कान में|गले में|heartburn|stomach|abdominal|toothache|earache|back pain|arm hurts|leg hurts)/.test(
      q,
    )
  )
    return "unknown";
  if (
    /\b(first aid|health guides?|health tips|symptoms?)\b|प्राथमिक उपचार|प्राथमिक चिकित्सा|लक्षण/.test(
      q,
    ) &&
    q.split(" ").length <= 2
  )
    return "health";
  const query = features(q),
    length = norm(query);
  if (!length) return "unknown";
  const matches = new Set<Topic>();
  let score = 0,
    best: Intent = "unknown";
  for (const r of model) {
    if ((" " + q + " ").includes(" " + r.example + " ")) matches.add(r.topic);
    let overlap = 0;
    r.set.forEach((k) => {
      if (query.has(k)) overlap += weight(k);
    });
    const similarity = overlap / (length * r.norm);
    if (similarity > score) {
      best = r.topic;
      score = similarity;
    }
  }
  if (matches.size > 1) return "complex";
  if (matches.size === 1) return Array.from(matches)[0];
  // Similarities in generic terms such as “is hurting” are insufficient.
  const anchor =
    /fev|feav|bukh|cough|khan|khasi|head|sir|sar|burn|scald|cut|scrap|dehyd|thirst|paani|pani|बुख|खां|खास|सिर|सर |कटा|कट |जल |जलन|पानी|प्यास/;
  return score >= 0.58 && anchor.test(q) ? best : "unknown";
}

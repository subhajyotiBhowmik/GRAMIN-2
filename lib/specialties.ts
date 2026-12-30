export type SpecialtyId =
  | "general"
  | "gynecology"
  | "pediatrics"
  | "dermatology"
  | "orthopedics"
  | "ent"
  | "mental";

export type SpecialistHint = {
  specialty: SpecialtyId;
  designation: [string, string];
  reason: [string, string];
};

export type SpecialtySpec = {
  id: SpecialtyId;
  label: [string, string];
  designation: [string, string];
  osmTags: string[];
  queryHint: string;
  clinicalFocus: string;
  starters: [string[], string[]];
  safetyRule?: string;
};

export const SPECIALTIES: SpecialtySpec[] = [
  {
    id: "general",
    label: ["General Medicine", "सामान्य चिकित्सा"],
    designation: ["General Physician (MBBS / MD)", "सामान्य चिकित्सक (MBBS / MD)"],
    osmTags: ["general", "internal", "family_medicine", "physician"],
    queryHint: "primary care adult health",
    clinicalFocus:
      "Focus like a calm primary-care physician: explain likely common causes clearly, cover practical home care/hydration/monitoring, ask 1–2 intake questions (duration, severity, other symptoms), and give condition-specific watch-for signs.",
    starters: [
      ["Fever for 2 days", "Acidity after meals", "Mild body ache"],
      ["दो दिन से बुखार", "खाने के बाद एसिडिटी", "हल्का बदन दर्द"],
    ],
  },
  {
    id: "gynecology",
    label: ["Gynecology", "स्त्री रोग"],
    designation: ["Gynecologist (OB-GYN)", "स्त्री रोग विशेषज्ञ (OB-GYN)"],
    osmTags: ["gynaecology", "gynecology", "obstetrics", "womens_health"],
    queryHint: "women health gynecology",
    clinicalFocus:
      "Focus on women's reproductive and gynecologic health: explain menstrual, PCOS, hormonal, vaginal, or pregnancy-related topics sensitively and clearly, ask 1–2 helpful history questions (cycle timing, duration, pregnancy possibility), and give specific signs for seeing a gynecologist.",
    safetyRule:
      "If pregnancy is possible or confirmed, NEVER recommend self-medication — refer to a gynecologist or PHC ANM/doctor before taking any medicine.",
    starters: [
      ["Period pain relief", "PCOS overview", "Missed period causes"],
      ["मासिक धर्म में दर्द", "पीसीओएस की जानकारी", "पीरियड देर से आना"],
    ],
  },
  {
    id: "pediatrics",
    label: ["Pediatrics", "बाल रोग"],
    designation: ["Pediatrician", "बाल रोग विशेषज्ञ"],
    osmTags: ["paediatrics", "pediatrics", "child"],
    queryHint: "child health pediatrics",
    clinicalFocus:
      "Focus on child and infant health education for parents/caregivers: explain common causes, safe hydration/comfort monitoring, age-sensitive danger signs (poor feeding, unusual drowsiness, fewer wet diapers, fast breathing), and ask the child's age and duration.",
    safetyRule:
      "STRICT: Never suggest medicine names or dosages for infants or children. Always advise consulting a pediatrician or PHC doctor before giving any medication to a child.",
    starters: [
      ["Child fever watch signs", "ORS for loose motion", "Child vaccination guide"],
      ["बच्चे के बुखार के लक्षण", "दस्त में ओआरएस", "टीकाकरण जानकारी"],
    ],
  },
  {
    id: "dermatology",
    label: ["Dermatology", "त्वचा रोग"],
    designation: ["Dermatologist", "त्वचा रोग विशेषज्ञ"],
    osmTags: ["dermatology", "skin"],
    queryHint: "skin dermatology rash",
    clinicalFocus:
      "Focus on skin, hair, and nail education: differentiate common patterns (dryness, contact irritation, heat rash, fungal vs allergic rash), safe gentle skincare/hygiene, what irritants to avoid, and ask location, duration, and itching/spreading.",
    safetyRule:
      "Never recommend steroid creams, antifungal pills, or antibiotics without a doctor examining the skin.",
    starters: [
      ["Itchy skin rash", "Fungal infection care", "Heat rash home care"],
      ["त्वचा पर खुजली वाले दाने", "फंगल संक्रमण देखभाल", "घमौरियों से राहत"],
    ],
  },
  {
    id: "orthopedics",
    label: ["Orthopedics", "हड्डी रोग"],
    designation: ["Orthopedic Specialist", "हड्डी रोग विशेषज्ञ"],
    osmTags: ["orthopaedics", "orthopedics", "bone", "trauma", "physiotherapy"],
    queryHint: "joint bone muscle pain",
    clinicalFocus:
      "Focus on bones, joints, back, and muscle injuries: explain common causes (strain, sprain, posture, osteoarthritis), practical RICE/gentle rest and ergonomics, ask whether there was a fall/injury and ability to bear weight, and note swelling/numbness/deformity red flags.",
    starters: [
      ["Ankle sprain care", "Lower back pain", "Knee joint stiffness"],
      ["मोच का प्राथमिक उपचार", "कमर दर्द के उपाय", "घुटने में जकड़न"],
    ],
  },
  {
    id: "ent",
    label: ["ENT & Eye", "कान-नाक-गला व आँख"],
    designation: ["ENT / Ophthalmologist", "ईएनटी / नेत्र विशेषज्ञ"],
    osmTags: ["otolaryngology", "ent", "ophthalmology", "eye"],
    queryHint: "ear nose throat eye",
    clinicalFocus:
      "Focus on ear, nose, throat, sinus, and eye health: explain common viral/allergic/irritant causes, safe soothing steps (warm saline gargle, steam, clean water rinse for dust), ask about vision changes, ear discharge, or fever, and warn against putting unverified drops or oil into eyes/ears.",
    safetyRule:
      "Never recommend unprescribed steroid/antibiotic eye or ear drops, and avoid home oils in ears or eyes.",
    starters: [
      ["Sore throat care", "Mild ear discomfort", "Dust or eye irritation"],
      ["गले में दर्द के उपाय", "कान में हल्का दर्द", "आँखों में जलन"],
    ],
  },
  {
    id: "mental",
    label: ["Mental Health", "मानसिक स्वास्थ्य"],
    designation: ["Psychiatrist / Counselor", "मनोचिकित्सक / परामर्शदाता"],
    osmTags: ["psychiatry", "psychology", "mental_health"],
    queryHint: "stress anxiety sleep mental health",
    clinicalFocus:
      "Be warm, calm, non-judgmental, and supportive. Explain stress, anxiety, sleep difficulties, or low mood clearly, suggest gentle grounding/breathing/sleep-hygiene routines, ask a soft clarifying question, and mention India's free 24x7 Tele-MANAS helpline (14416) for speaking with a trained counselor or doctor.",
    safetyRule:
      "If the user expresses thoughts of self-harm or crisis, compassionately encourage calling Tele-MANAS (14416) or speaking with a trusted person immediately.",
    starters: [
      ["Trouble sleeping at night", "Managing daily stress", "Feeling anxious"],
      ["रात में नींद नहीं आती", "तनाव कम करने के उपाय", "घबराहट महसूस होना"],
    ],
  },
];

export const SPECIALTY_IDS = SPECIALTIES.map((s) => s.id) as SpecialtyId[];

export function getSpecialty(id?: string): SpecialtySpec {
  return SPECIALTIES.find((s) => s.id === id) || SPECIALTIES[0];
}

export function isValidSpecialty(value: unknown): value is SpecialtyId {
  return typeof value === "string" && SPECIALTY_IDS.includes(value as SpecialtyId);
}

const DISEASE_SPECIALIST_RULES: Array<{
  re: RegExp;
  specialty: SpecialtyId;
  reason: [string, string];
}> = [
  {
    re: /\b(period|menstrual|pcos|pcod|ovary|uterus|vaginal|discharge|menopause|pregnant|pregnancy|prenatal|fertility|cramp)\b|मासिक|पीरियड|पीसीओएस|गर्भ|महिला|सफेद पानी|अंडाशय/i,
    specialty: "gynecology",
    reason: [
      "Best evaluated by a Gynecologist (OB-GYN).",
      "इसके लिए स्त्री रोग विशेषज्ञ (OB-GYN) से परामर्श सबसे उपयुक्त है।",
    ],
  },
  {
    re: /\b(baby|infant|newborn|toddler|child|children|kid|kids|vaccination|immunization)\b|बच्च|शिशु|नवजात|टीकाकरण/i,
    specialty: "pediatrics",
    reason: [
      "Best evaluated by a Pediatrician.",
      "इसके लिए बाल रोग विशेषज्ञ से परामर्श सबसे उपयुक्त है।",
    ],
  },
  {
    re: /\b(rash|itch|itching|eczema|fungal|ringworm|acne|pimple|hives|skin|psoriasis|scabies|dandruff|hair fall|burn|cut)\b|दाने|खुजली|त्वचा|फंगल|दाद|मुहाँसे|एलर्जी|बाल झड़ना|जलना|कट/i,
    specialty: "dermatology",
    reason: [
      "Best evaluated by a Dermatologist.",
      "इसके लिए त्वचा रोग विशेषज्ञ से परामर्श सबसे उपयुक्त है।",
    ],
  },
  {
    re: /\b(bone|fracture|sprain|joint|knee|back pain|spine|neck pain|shoulder|muscle|arthritis|sciatica|swollen ankle)\b|हड्डी|जोड़|घुटने|कमर दर्द|मोच|गठिया|कंधे|मांसपेशी/i,
    specialty: "orthopedics",
    reason: [
      "Best evaluated by an Orthopedic Specialist.",
      "इसके लिए हड्डी रोग विशेषज्ञ से परामर्श सबसे उपयुक्त है।",
    ],
  },
  {
    re: /\b(ear|earache|hearing|sinus|tonsil|sore throat|throat|nosebleed|eye|vision|red eye|conjunctivitis|cataract)\b|कान|गला|गले|साइनस|टॉन्सिल|आँख|आंख|दृष्टि|कंजंक्टिवाइटिस/i,
    specialty: "ent",
    reason: [
      "Best evaluated by an ENT or Eye Specialist.",
      "इसके लिए ईएनटी या नेत्र विशेषज्ञ से परामर्श सबसे उपयुक्त है।",
    ],
  },
  {
    re: /\b(anxiety|depression|stress|panic|insomnia|sleep|mental|lonely|overthinking|sad|self harm|suicid)\b|तनाव|चिंता|घबराहट|अवसाद|नींद|मानसिक|उदासी/i,
    specialty: "mental",
    reason: [
      "Free 24×7 Tele-MANAS (14416) connects you with a real mental health doctor or counselor.",
      "निःशुल्क 24×7 टेली-मानस (14416) से असली मनोचिकित्सक या परामर्शदाता से बात करें।",
    ],
  },
];

export function mapDiseaseToSpecialist(
  text: string,
  fallbackSpecialty: SpecialtyId = "general",
): SpecialistHint {
  for (const rule of DISEASE_SPECIALIST_RULES) {
    if (rule.re.test(text)) {
      const spec = getSpecialty(rule.specialty);
      return {
        specialty: spec.id,
        designation: spec.designation,
        reason: rule.reason,
      };
    }
  }
  const spec = getSpecialty(fallbackSpecialty);
  return {
    specialty: spec.id,
    designation: spec.designation,
    reason: [
      `Recommended starting point: ${spec.designation[0]}.`,
      `प्रारंभिक सलाह के लिए उपयुक्त: ${spec.designation[1]}।`,
    ],
  };
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function isOpen24x7(
  openingHours?: string,
  emergencyTag?: string,
): true | false | "unknown" {
  const h = (openingHours || "").trim().toLowerCase();
  if (h === "24/7" || h.includes("24/7") || h.includes("24 hours") || h.includes("00:00-24:00")) {
    return true;
  }
  if (emergencyTag?.toLowerCase() === "yes") return true;
  if (h.length > 0) return false;
  return "unknown";
}

export function buildClarifyPrompt(
  query: string,
  specialty: SpecialtyId,
  profile: { age?: number; sex?: string; conditions?: string } | undefined,
  l: 0 | 1,
): { title: string; questions: Array<{ id: string; label: string; options: string[] }> } | null {
  const q = query.trim();
  const hasDuration =
    /\b(day|days|hour|hours|week|weeks|month|months|today|yesterday|since|chronic|recurring|every month|started)\b|दिन|घंटे|हफ्ते|महीने|आज|कल से|लगातार/i.test(
      q,
    );
  const hasSeverity =
    /\b(mild|moderate|severe|slight|high|low|unbearable|sharp|dull)\b|हल्का|मध्यम|तेज|तेज़|गंभीर|असहनीय/i.test(
      q,
    );
  // Skip clarification if the user already gave duration or severity detail.
  if (hasDuration && hasSeverity) return null;
  if (q.length > 90) return null;

  const questions: Array<{ id: string; label: string; options: string[] }> = [];
  if (!hasDuration) {
    questions.push({
      id: "duration",
      label: l ? "कितने समय से परेशानी है?" : "How long have you had this?",
      options: l
        ? ["आज से", "2–3 दिन", "4–7 दिन", "1 हफ्ते से अधिक"]
        : ["Today", "2–3 days", "4–7 days", "Over a week"],
    });
  }
  if (!hasSeverity) {
    questions.push({
      id: "severity",
      label: l ? "कितनी तीव्रता है?" : "How severe does it feel?",
      options: l
        ? ["हल्का", "मध्यम", "तेज़ / बढ़ रहा है"]
        : ["Mild", "Moderate", "Strong / worsening"],
    });
  }
  if (profile?.age === undefined && specialty === "pediatrics") {
    questions.push({
      id: "age",
      label: l ? "बच्चे की उम्र क्या है?" : "What is the child's age?",
      options: l
        ? ["1 वर्ष से कम", "1–5 वर्ष", "6–12 वर्ष", "13–17 वर्ष"]
        : ["Under 1 yr", "1–5 yrs", "6–12 yrs", "13–17 yrs"],
    });
  } else if (specialty === "gynecology" && questions.length < 3) {
    questions.push({
      id: "pregnancy",
      label: l ? "क्या गर्भावस्था की संभावना है?" : "Could pregnancy be possible?",
      options: l ? ["नहीं", "शायद / हाँ", "पता नहीं"] : ["No", "Yes / possibly", "Not sure"],
    });
  } else if (!profile?.conditions && questions.length < 3) {
    questions.push({
      id: "extra",
      label: l ? "कोई अन्य लक्षण या एलर्जी?" : "Any other symptom or allergy?",
      options: l
        ? ["कोई अन्य नहीं", "कमज़ोरी / चक्कर", "मतली / उल्टी", "दवा से एलर्जी है"]
        : ["None", "Weakness / dizziness", "Nausea", "Have drug allergy"],
    });
  }

  return questions.length
    ? {
        title: l
          ? "सटीक और सुरक्षित जानकारी के लिए 2–3 छोटे सवाल:"
          : "Quick check before I give detailed guidance:",
        questions: questions.slice(0, 3),
      }
    : null;
}

export function buildExplainability(params: {
  specialty: SpecialtyId;
  designation: string;
  profile?: { name?: string; age?: number; sex?: string; conditions?: string };
  sourcesUsed: number;
  blockedMeds: boolean;
  blockReason?: string;
  hasOtcLabel: boolean;
  l: 0 | 1;
}) {
  const { l, specialty, designation, profile, sourcesUsed, blockedMeds, blockReason, hasOtcLabel } =
    params;
  const spec = getSpecialty(specialty);
  const factors: string[] = [
    l ? `मोड: ${spec.label[1]}` : `Mode: ${spec.label[0]}`,
  ];
  if (profile?.age !== undefined) {
    factors.push(
      profile.age < 18
        ? l
          ? `आयु समूह: ${profile.age} वर्ष (बाल सुरक्षा सक्रिय)`
          : `Age: ${profile.age} yrs (pediatric safety active)`
        : l
          ? `आयु: ${profile.age} वर्ष (वयस्क)`
          : `Age: ${profile.age} yrs (adult)`,
    );
  }
  if (profile?.sex) {
    const sexLabel =
      profile.sex === "female"
        ? l
          ? "महिला"
          : "Female"
        : profile.sex === "male"
          ? l
            ? "पुरुष"
            : "Male"
          : l
            ? "अन्य"
            : "Other";
    factors.push(l ? `लिंग: ${sexLabel}` : `Sex: ${sexLabel}`);
  }
  if (profile?.conditions) {
    factors.push(
      l
        ? `स्वास्थ्य स्थिति/एलर्जी: ${profile.conditions}`
        : `Noted condition/allergy: ${profile.conditions}`,
    );
  }
  factors.push(
    l
      ? `${sourcesUsed} आधिकारिक स्रोत जाँचे गए`
      : `${sourcesUsed} authoritative ${sourcesUsed === 1 ? "source" : "sources"} checked`,
  );

  const safetyChecks: string[] = [];
  if (blockedMeds) {
    safetyChecks.push(
      blockReason ||
        (l
          ? "सुरक्षा कारणों से स्वयं दवा सुझाव रोका गया"
          : "Self-medication withheld for safety"),
    );
  } else if (hasOtcLabel) {
    safetyChecks.push(
      l
        ? "केवल सत्यापित OTC दवा लेबल शामिल (कोई Rx दवा/खुराक नहीं)"
        : "Only verified OTC label included (no Rx drugs or custom doses)",
    );
  }
  safetyChecks.push(
    l
      ? "आपातकालीन संकेत जाँचे गए; कोई नकली निदान नहीं"
      : "Red-flag triage checked; no definitive diagnosis claimed",
  );

  return {
    factors,
    safetyChecks,
    sourcesUsed,
    specialist: designation,
  };
}

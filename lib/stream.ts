import type { SpecialistHint, SpecialtyId } from "./specialties.ts";

// UTF-8 and JSON records can both be split across arbitrary network chunks.
export async function* records<T>(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let tail = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      tail += decoder.decode(value, { stream: !done });
      const lines = tail.split("\n");
      tail = lines.pop()!;
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
      if (tail.length > 128000) throw Error("oversized record");
      if (done) {
        if (tail.trim()) yield JSON.parse(tail) as T;
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export type { SpecialtyId, SpecialistHint };

export type PatientProfile = {
  name?: string;
  age?: number;
  sex?: "female" | "male" | "other" | "";
  conditions?: string;
};

export type Explainability = {
  factors: string[];
  safetyChecks: string[];
  sourcesUsed: number;
  specialist: string;
};

export type ClarifyQuestion = {
  id: string;
  label: string;
  options: string[];
};

export type ClarifyPrompt = {
  title: string;
  questions: ClarifyQuestion[];
};

export type Turn = { role: "user" | "assistant"; content: string };
export type SourceKind =
  | "guide"
  | "medical"
  | "drug-label"
  | "literature"
  | "scheme"
  | "web";
export type Source = {
  catalogue?: boolean;
  title: string;
  url: string;
  excerpt?: string;
  domain?: string;
  favicon?: string;
  kind?: SourceKind;
  verified?: boolean;
};
export type EvidenceLevel = "High" | "Moderate" | "Limited";
export type Confidence = {
  score: number;
  level: EvidenceLevel;
  basis: string;
};
export type MedicineCard = {
  name: string;
  generic?: string;
  purpose: string;
  warnings: string;
  confidence: number;
  level: EvidenceLevel;
  basis: string;
  otc: boolean;
  sourceUrl?: string;
  sourceDomain?: string;
  favicon?: string;
};
export type DoctorFacility = {
  id: string;
  name: string;
  facilityType: "Hospital" | "Clinic" | "Doctor" | "Pharmacy";
  designationHint: string;
  village: string;
  distanceKm: number;
  lat: number;
  lon: number;
  phone?: string;
  openingHours?: string;
  is24x7: true | false | "unknown";
  emergency: boolean;
  website?: string;
  imageUrl?: string;
  osmUrl: string;
  mapsUrl: string;
  specialtyMatch: boolean;
};
export type PublicHelpline = {
  id: string;
  title: [string, string];
  subtitle: [string, string];
  hours: [string, string];
  actionLabel: [string, string];
  href: string;
  external?: boolean;
};
export type Packet = {
  text?: string;
  step?: string;
  source?: Source;
  sources?: Source[];
  medicines?: MedicineCard[];
  confidence?: Confidence;
  specialistHint?: SpecialistHint;
  explain?: Explainability;
  clarify?: ClarifyPrompt;
  warning?: string;
  done?: boolean;
  error?: string;
  suggestions?: string[];
};

export function validProfile(input: unknown): PatientProfile | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const out: PatientProfile = {};
  if (typeof raw.name === "string") {
    const cleanName = raw.name.replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40);
    if (cleanName) out.name = cleanName;
  }
  if (typeof raw.age === "number" && Number.isFinite(raw.age)) {
    const a = Math.round(raw.age);
    if (a >= 0 && a <= 120) out.age = a;
  } else if (typeof raw.age === "string" && raw.age.trim()) {
    const a = Number(raw.age.trim());
    if (Number.isFinite(a) && a >= 0 && a <= 120) out.age = Math.round(a);
  }
  if (raw.sex === "female" || raw.sex === "male" || raw.sex === "other") {
    out.sex = raw.sex;
  }
  if (typeof raw.conditions === "string") {
    const cleanCond = raw.conditions.replace(/\s+/g, " ").trim().slice(0, 160);
    if (cleanCond) out.conditions = cleanCond;
  }
  return Object.keys(out).length ? out : undefined;
}

export function validHistory(messages: unknown): messages is Turn[] {
  return (
    Array.isArray(messages) &&
    messages.length % 2 === 1 &&
    messages.length <= 9 &&
    messages.every(
      (m, i) =>
        m?.role === (i % 2 ? "assistant" : "user") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0 &&
        m.content.length <= (i % 2 ? 4000 : 600),
    )
  );
}

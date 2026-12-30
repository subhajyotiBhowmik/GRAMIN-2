import test from "node:test";
import assert from "node:assert/strict";
import {
  buildClarifyPrompt,
  buildExplainability,
  getSpecialty,
  haversineKm,
  isOpen24x7,
  isValidSpecialty,
  mapDiseaseToSpecialist,
  SPECIALTIES,
} from "../lib/specialties.ts";
import { validProfile } from "../lib/stream.ts";

test("specialty definitions are valid and complete", () => {
  assert.equal(SPECIALTIES.length, 7);
  for (const s of SPECIALTIES) {
    assert.ok(isValidSpecialty(s.id));
    assert.ok(s.label[0] && s.label[1]);
    assert.ok(s.designation[0] && s.designation[1]);
    assert.equal(s.starters[0].length, 3);
    assert.equal(s.starters[1].length, 3);
  }
  assert.equal(isValidSpecialty("invalid"), false);
  assert.equal(getSpecialty("unknown").id, "general");
});

test("mapDiseaseToSpecialist routes bilingual diseases accurately", () => {
  assert.equal(mapDiseaseToSpecialist("मासिक धर्म में दर्द").specialty, "gynecology");
  assert.equal(mapDiseaseToSpecialist("PCOS irregular periods").specialty, "gynecology");
  assert.equal(mapDiseaseToSpecialist("बच्चे को बुखार है").specialty, "pediatrics");
  assert.equal(mapDiseaseToSpecialist("itchy skin rash").specialty, "dermatology");
  assert.equal(mapDiseaseToSpecialist("twisted ankle sprain").specialty, "orthopedics");
  assert.equal(mapDiseaseToSpecialist("ear pain and sore throat").specialty, "ent");
  assert.equal(mapDiseaseToSpecialist("anxiety and trouble sleeping").specialty, "mental");
  assert.equal(mapDiseaseToSpecialist("general weakness", "general").specialty, "general");
});

test("haversineKm computes realistic distances", () => {
  assert.equal(haversineKm(23.3441, 85.3096, 23.3441, 85.3096), 0);
  const km = haversineKm(23.3441, 85.3096, 23.0715, 85.2784); // Ranchi -> Khunti ~30 km
  assert.ok(km > 25 && km < 35, `Expected ~30 km, got ${km}`);
});

test("isOpen24x7 distinguishes verified 24/7, scheduled, and unlisted hours", () => {
  assert.equal(isOpen24x7("24/7"), true);
  assert.equal(isOpen24x7("Mo-Su 00:00-24:00"), true);
  assert.equal(isOpen24x7("00:00-24:00"), true);
  assert.equal(isOpen24x7("", "yes"), true);
  assert.equal(isOpen24x7("Mo-Sa 09:00-18:00"), false);
  assert.equal(isOpen24x7(undefined, undefined), "unknown");
});

test("validProfile sanitizes optional intake fields safely", () => {
  assert.equal(validProfile(null), undefined);
  assert.deepEqual(
    validProfile({ name: "Rani<script>", age: "28", sex: "female", conditions: "  mild asthma " }),
    { name: "Raniscript", age: 28, sex: "female", conditions: "mild asthma" },
  );
  assert.equal(validProfile({ age: 200 }), undefined);
});

test("buildClarifyPrompt pauses vague complaints and skips detailed ones", () => {
  const vague = buildClarifyPrompt("I have fever", "general", undefined, 0);
  assert.ok(vague && vague.questions.length >= 2);
  const detailed = buildClarifyPrompt(
    "I have mild fever for 2 days",
    "general",
    { age: 30, conditions: "none" },
    0,
  );
  assert.equal(detailed, null);
  const gyn = buildClarifyPrompt("period pain", "gynecology", undefined, 0);
  assert.ok(gyn?.questions.some((q) => q.id === "pregnancy"));
});

test("buildExplainability includes patient context and safety checks", () => {
  const ex = buildExplainability({
    specialty: "general",
    designation: "Pediatrician",
    profile: { age: 7, conditions: "allergy" },
    sourcesUsed: 3,
    blockedMeds: true,
    hasOtcLabel: false,
    l: 0,
  });
  assert.ok(ex.factors.some((f) => f.includes("pediatric safety")));
  assert.ok(ex.factors.some((f) => f.includes("allergy")));
  assert.ok(ex.safetyChecks.some((s) => s.includes("withheld")));
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  computeConfidence,
  dedupeSources,
  domainOf,
  faviconFor,
  makeSource,
  planSearch,
} from "../lib/agenticSearch.ts";

test("planSearch blocks emergency queries from medicine lookup", () => {
  const plan = planSearch([{ role: "user", content: "I have chest pain" }]);
  assert.equal(plan.mode, "emergency");
  assert.equal(plan.sensitiveMedicine, true);
  assert.deepEqual(plan.drugTerms, []);
});

test("planSearch flags sensitive medicine requests safely", () => {
  for (const q of [
    "बच्चे को बुखार है",
    "pregnant with a cough",
    "fever dosage",
    "खांसी में खून आता है",
  ]) {
    const plan = planSearch([{ role: "user", content: q }]);
    assert.equal(plan.sensitiveMedicine, true, q);
    assert.deepEqual(plan.drugTerms, [], q);
  }
});

test("planSearch maps bilingual adult symptoms and OTC medicine requests", () => {
  const fever = planSearch([{ role: "user", content: "मुझे बुखार है" }]);
  assert.equal(fever.guideTopic, "fever");
  assert.equal(fever.sensitiveMedicine, false);
  assert.ok(fever.drugTerms.includes("acetaminophen"));

  const med = planSearch([{ role: "user", content: "बुखार की दवा" }]);
  assert.equal(med.mode, "medicine");
  assert.equal(med.sensitiveMedicine, false);
  assert.ok(med.drugTerms.includes("acetaminophen"));

  const ors = planSearch([{ role: "user", content: "पानी की कमी" }]);
  assert.ok(ors.drugTerms.includes("oral rehydration"));

  const scheme = planSearch([
    { role: "user", content: "आयुष्मान भारत योजना" },
  ]);
  assert.equal(scheme.mode, "schemes");
});

test("source helpers enforce HTTPS, extract domain, favicon, and deduplicate", () => {
  assert.equal(
    makeSource({
      title: "Bad",
      url: "javascript:alert(1)",
      kind: "web",
    }),
    null,
  );
  assert.equal(domainOf("https://www.nhs.uk/symptoms/fever/"), "nhs.uk");
  assert.match(faviconFor("https://medlineplus.gov/fever.html"), /medlineplus\.gov/);

  const a = makeSource({
    title: "NHS Fever",
    url: "https://www.nhs.uk/symptoms/fever-in-adults/",
    kind: "guide",
  });
  const b = makeSource({
    title: "Duplicate NHS Fever",
    url: "https://www.nhs.uk/symptoms/fever-in-adults",
    kind: "guide",
  });
  assert.equal(dedupeSources([a, b, null]).length, 1);
});

test("computeConfidence reflects real retrieved source signals", () => {
  const high = computeConfidence({
    hasOpenFda: true,
    hasOfficialGuide: true,
    hasMedlinePlus: true,
    pubmedCount: 120,
  });
  assert.equal(high.level, "High");
  assert.ok(high.score >= 70 && high.score <= 96);
  assert.match(high.basis, /OpenFDA/);

  const limited = computeConfidence({ hasWeb: true });
  assert.equal(limited.level, "Limited");
  assert.ok(limited.score < 40);

  const empty = computeConfidence({});
  assert.equal(empty.score, 0);
  assert.equal(empty.level, "Limited");
});

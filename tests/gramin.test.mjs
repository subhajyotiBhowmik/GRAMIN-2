import test from "node:test";
import assert from "node:assert/strict";
import { classify } from "../lib/assistant.ts";
import { guides } from "../lib/guides.ts";
import {
  loadCsvDataset,
  search,
  terms,
} from "../lib/axiom/csvDatasetEngine.ts";

const questions = {
  fever: [
    "bukhaaar",
    "I have a fever",
    "मुझे बुखार है",
    "mujhe bukhaar hai",
    "तेज बुखार है क्या करूँ",
    "I feel feverish",
  ],
  headache: [
    "headach",
    "मेरे सिर में बहुत दर्द है",
    "mera sir dukh raha hai",
    "I have a headache",
    "my head hurts",
    "sir dard ho raha hai",
  ],
  cough: [
    "coughin",
    "coughing",
    "dry cough",
    "खाँसी हो रही है",
    "mujhe khansi hai",
  ],
  cut: ["small cut", "मेरी उंगली कट गई है", "kat gaya", "I cut my hand"],
  burn: [
    "First aid for burns",
    "जलने पर क्या करूँ",
    "मेरा हाथ जल गया है",
    "haath jal gaya",
    "burned hand",
  ],
  dehydration: [
    "dehydrtion",
    "very thirsty",
    "पानी की कमी",
    "paani ki kami",
    "dehydration",
  ],
  emergency: [
    "my headache is unbearable",
    "I can’t breathe",
    "I am not able to breathe",
    "my chest is hurting",
    "I have a fever and chest pain",
    "साँस लेने में दिक्कत है",
    "सीने में दर्द है",
    "एम्बुलेंस चाहिए",
    "बहुत खून बह रहा है",
    "saans nahi aa rahi",
    "112",
    "मुझे एंबुलेंस चाहिए",
    "behosh",
    "I need an ambulance and health insurance",
    "chemical burn",
    "deep cut",
    "sudden severe headache",
  ],
  schemes: [
    "Ayushman Bharat",
    "आयुष्मान भारत योजना",
    "PM-KISAN",
    "किसान योजना",
    "scholarship",
    "sarkari yojana",
  ],
  health: ["hello", "नमस्ते", "first aid", "प्राथमिक उपचार"],
  complex: [
    "खांसी में खून आता है",
    "बच्चे को बुखार है",
    "बुखार की दवा",
    "pregnant with a cough",
    "fever and headache",
    "खांसी और बुखार",
    "fever dosage",
    "headache and vomiting",
  ],
  unknown: [
    "I have no fever",
    "मुझे बुखार नहीं है",
    "",
    "buy potatoes",
    "आम का भाव",
    "my leg hurts",
    "मेरे हाथ में जलन है",
    "toothache",
    "my foot is hurting",
  ],
};
for (const [intent, cases] of Object.entries(questions)) {
  test("Route " + intent, () => {
    for (const input of cases) assert.equal(classify(input), intent, input);
  });
}
test("Every guide has warnings, steps and source", () => {
  for (const guide of Object.values(guides)) {
    assert.ok(guide.link);
    for (const lang of [0, 1]) {
      assert.ok(guide.warning[lang].length > 35);
      assert.ok(guide.steps[lang].length > 35);
    }
  }
});
test("Complete CSV, unique row keys, stable cache", () => {
  const data = loadCsvDataset();
  assert.equal(data.length, 3400);
  assert.equal(data, loadCsvDataset());
  assert.equal(new Set(data.map((r) => r.s.id)).size, 3400);
});
test("Bilingual scheme relevance", () => {
  const data = loadCsvDataset();
  for (const query of [
    "आयुष्मान भारत योजना",
    "ayushman bharat",
    "PM-JAY",
    "आयुष्मान भारत के बारे में बताओ",
  ]) {
    assert.match(search(data, query, "", 0).schemes[0].link, /ab-pmjay$/);
  }
  for (const query of ["पीएम किसान योजना", "PM Kisan"]) {
    assert.match(search(data, query, "", 0).schemes[0].link, /pm-kisan$/);
  }
  assert.deepEqual(terms("महिलाओं के लिए सरकारी योजनाएं"), ["women"]);
  assert.equal(search(data, "कुछभी987654", "", 0).count, 0);
});
test("Filter before pagination", () => {
  const data = loadCsvDataset();
  assert.equal(search(data, "", "Central", 0).count, 541);
  assert.equal(search(data, "", "State", 0).count, 2859);
  const a = search(data, "health", "State", 0),
    b = search(data, "health", "State", 1);
  assert.equal(a.schemes.length, 6);
  assert.equal(new Set([...a.schemes, ...b.schemes].map((r) => r.id)).size, 12);
  assert.ok(b.schemes.every((s) => s.level === "State"));
});

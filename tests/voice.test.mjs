import test from "node:test";
import assert from "node:assert/strict";
import { cleanForSpeech, popSpeakableSentence } from "../lib/voiceFormat.ts";

test("cleanForSpeech strips markdown, labels, bullets, and URLs", () => {
  const out = cleanForSpeech(
    "- **About this:** Drink water and check https://example.com/a\n- **Care steps:** Rest well.",
  );
  assert.equal(out, "Drink water and check Rest well.");
});

test("popSpeakableSentence splits natural Hindi/English sentences without breaking abbreviations", () => {
  const a = popSpeakableSentence("Dr. Sharma said rest well. Drink warm water regularly.", false);
  assert.equal(a.sentence, "Dr. Sharma said rest well.");
  assert.equal(a.rest.trim(), "Drink warm water regularly.");

  const b = popSpeakableSentence("आपको आराम करना चाहिए। पानी खूब पिएँ।", false);
  assert.equal(b.sentence, "आपको आराम करना चाहिए।");
  assert.equal(b.rest.trim(), "पानी खूब पिएँ।");

  const c = popSpeakableSentence("Short fragment", false);
  assert.equal(c.sentence, "");

  const d = popSpeakableSentence("Final words here", true);
  assert.equal(d.sentence, "Final words here");
  assert.equal(d.rest, "");
});

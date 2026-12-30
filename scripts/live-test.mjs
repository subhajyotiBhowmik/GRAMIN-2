import assert from "node:assert/strict";
import { records } from "../lib/stream.ts";
const api = new URL("/api/chat", process.argv[2] || "http://127.0.0.1:3000");
const ready = await (await fetch(api)).json();
assert.equal(
  ready.state,
  "ready",
  "Start Ollama, run npm run setup:ai, then start GRAMIN.",
);
const history = [];
for (const [lang, text] of [
  [1, "आयुष्मान भारत योजना क्या है?"],
  [1, "इसके लिए कौन से दस्तावेज चाहिए?"],
  [0, "Please explain the scheme in English."],
]) {
  history.push({ role: "user", content: text });
  const response = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang, messages: history }),
  });
  assert.ok(response.ok);
  let count = 0,
    answer = "",
    done = false,
    source;
  for await (const chunk of records(response.body)) {
    assert.equal(chunk.error, undefined);
    if (chunk.text) {
      answer += chunk.text;
      count++;
    }
    if (chunk.source) source = chunk.source;
    if (chunk.done) done = true;
    if (chunk.suggestions) console.log("Suggestions:", chunk.suggestions);
  }
  console.log({ count, answer, source });
  assert.ok(count > 1 && done && answer.trim());
  if (lang) assert.match(answer, /[\u0900-\u097f]/);
  history.push({ role: "assistant", content: answer });
}

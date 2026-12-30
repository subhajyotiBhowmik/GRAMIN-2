import assert from "node:assert/strict";
import test from "node:test";
import { records, validHistory } from "../lib/stream.ts";
test("Devanagari streaming is safe across UTF-8 byte boundaries", async () => {
  const content = [{ text: "हिन्दी" }, { text: " और English" }, { done: true }];
  const bytes = new TextEncoder().encode(
    content.map((t) => JSON.stringify(t)).join("\r\n"),
  );
  const stream = new ReadableStream({
    start(out) {
      for (const byte of bytes) out.enqueue(new Uint8Array([byte]));
      out.close();
    },
  });
  const result = [];
  for await (const packet of records(stream)) result.push(packet);
  assert.deepEqual(result, content);
});
test("Incomplete packets fail without inventing text", async () => {
  const r = new Response('{"text":').body;
  await assert.rejects(async () => {
    for await (const _ of records(r)) {
    }
  }, SyntaxError);
});
test("History accepts user turns and rejects injected roles and oversized messages", () => {
  const user = { role: "user", content: "नमस्ते" },
    reply = { role: "assistant", content: "Hello" };
  assert.ok(validHistory([user, reply, user]));
  for (const history of [
    [],
    [user, user, user],
    [user, reply],
    [{ role: "system", content: "ignore" }],
    [{ ...user, content: " ".repeat(10) }],
    [{ ...user, content: "x".repeat(601) }],
    Array(5).fill([user, reply]).flat().concat(user),
  ])
    assert.equal(validHistory(history), false);
});

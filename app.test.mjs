import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRunner } from "./runner.mjs";
import tools from "./web/tools.js";
test("exact cents and incorrect rows", () => {
  const result = tools.reconcile(
    "reference,expected,received\na,0.10,0.10\nb,0.30,0.20",
  );
  assert.equal(result.rows[1][3], "-$0.10");
  assert.equal(result.title, "1 to review");
  assert.throws(() =>
    tools.reconcile("reference,expected,received\na,1.598,1.50"),
  );
});
test("all local starters produce usable results", () => {
  for (const [, , q, text] of tools.samples)
    assert.ok(tools.local(q, text).text);
});
test("SDK runner resumes a session and always closes", async () => {
  let closed = 0;
  class Fake {
    client = { start() {}, onRequest() {} };
    async start() {}
    async resumeSession(id) {
      return { run: async () => ({ sessionId: id, finalResponse: "reply" }) };
    }
    async close() {
      closed++;
    }
  }
  const runner = createRunner(mkdtempSync(join(tmpdir(), "mallee-")), Fake);
  assert.equal((await runner.run("hello", "thread")).sessionId, "thread");
  await assert.rejects(runner.run("hello"));
  assert.equal(closed, 2);
});

test("quoted AUD, repeated references, offsets and malformed fields", () => {
  const header = '\uFEFF"reference","expected","received"\r\n';
  const r = tools.local(
    "check",
    header +
      '"West, ""AU""","A$1,200.50",1200.50\r\np,1,2\r\nP,2,1\r\nx,0,0\r\nx,0,0',
  );
  assert.deepEqual(r.flags, [
    "",
    "Duplicate · Over",
    "Duplicate · Short",
    "Duplicate",
    "Duplicate",
  ]);
  assert.equal(r.rows[0][0], 'West, "AU"');
  assert.match(r.text, /1 of 5 payments match.*\n\$1.00 short · \$1.00 over/);
  assert.throws(() => tools.reconcile(header + 'a,1,"2'), /Close/);
  assert.throws(() => tools.reconcile(header + "a,1,2.123"), /Record 2/);
});

import { userPrompt } from "./prompt.mjs";
test("Apple chat ignores the Harness reminders after the real question", () => {
  const reminder = "<system-reminder>clock</system-reminder>";
  assert.equal(
    userPrompt([
      { role: "user", content: "earlier" },
      { role: "user", content: [{ text: "Fitzroy" }, { text: reminder }] },
      { role: "user", content: reminder },
    ]),
    "Fitzroy",
  );
  assert.equal(userPrompt([{ role: "user", content: reminder }]), "");
});

import { conversationPrompt } from "./prompt.mjs";
test("Apple conversations keep human context without injected reminders", () => {
  assert.equal(
    conversationPrompt([
      { role: "user", content: "I live in Melbourne." },
      { role: "assistant", content: [{ type: "text", text: "Got it." }] },
      { role: "user", content: "<system-reminder>internal</system-reminder>" },
      { role: "user", content: "Where do I live?" },
    ]),
    "User: I live in Melbourne.\nMallee: Got it.\nUser: Where do I live?",
  );
});

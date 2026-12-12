// Local adapter for Harness's public LlmAdapter interface. This module is
// bundled with the same offline calculations that power the CSV review sheet.
import { LlmAdapter } from "@deepseek-ai/dsh-llm";
import { userPrompt } from "./prompt.mjs";
import tools from "./web/tools.js";

export const name = "mallee-local";
export const inject = ["llm"];
const { local, samples } = tools;
const cell = (s) =>
  String(s)
    .replace(/[\\|\x60<>*_[\]]/g, "\\$&")
    .replaceAll("\n", " ");
function answer(text) {
  const prompt = text.trim();
  const example = samples.find(
    ([label]) => label.toLowerCase() === prompt.toLowerCase(),
  );
  if (/^(?:what(?:'s| is) the )?time in melbourne\??$/i.test(prompt))
    return new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Melbourne",
      dateStyle: "full",
      timeStyle: "long",
    }).format(new Date());
  const [instruction, ...lines] = prompt.split("\n");
  if (
    !example &&
    !/reference"?\s*,/i.test(prompt) &&
    !(
      /^(plan|checklist|organise|summari[sz]e|extract|brief)\b/i.test(
        instruction,
      ) && lines.length
    )
  )
    return undefined;
  if (prompt.length > 44000)
    return "Please use a smaller sample, up to 44,000 characters.";
  let result;
  try {
    result = example
      ? local(example[2], example[3])
      : /reference"?\s*,/i.test(prompt)
        ? local(prompt)
        : local(instruction, lines.join("\n"));
  } catch {
    return "Check the CSV headers and amounts. Use one row per payment, for example `INV-001,50,45`.";
  }
  const output = [
    example ? "**Sample · " + example[0] + "**" : "",
    result.text,
  ];
  if (result.rows)
    output.push(
      [
        "| Reference | Expected | Received | Variance |",
        "|:--|--:|--:|--:|",
        ...result.rows
          .slice(0, 100)
          .map((r) => "| " + r.map(cell).join(" | ") + " |"),
      ].join("\n"),
    );
  if (result.rows?.length > 100)
    output.push("Totals include all rows. Showing the first 100.");
  if (result.steps)
    output.push(result.steps.map((s) => "- " + cell(s)).join("\n"));
  return output.filter(Boolean).join("\n\n");
}
// The page owns the WebAssembly runtime. A dedicated transferable port per
// turn keeps responses private to the initiating worker, even across tabs.
async function* infer(messages, signal) {
  const history = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role,
      content: userPrompt([{ ...m, role: "user" }]),
    }))
    .filter((m) => m.content)
    .slice(-12);
  const { port1, port2 } = new MessageChannel();
  const queue = [];
  let wake;
  const push = (value) => {
    queue.push(value);
    wake?.();
  };
  const abort = () => {
    port1.postMessage({ stop: true });
    push({ done: true });
  };
  port1.onmessage = (e) => push(e.data);
  const timer = setTimeout(() => {
    port1.postMessage({ stop: true });
    push({ error: "The model timed out. Please retry." });
  }, 600000);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    globalThis.postMessage({ type: "mallee-inference", messages: history }, [
      port2,
    ]);
    while (true) {
      if (!queue.length)
        await new Promise((resolve) => {
          wake = resolve;
        });
      signal?.throwIfAborted();
      const item = queue.shift();
      if (item.done) return;
      if (item.error) throw new Error(item.error);
      yield item.text;
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    port1.close();
  }
}
class Mallee extends LlmAdapter {
  providerInfo(id) {
    return { id, name: "Mallee" };
  }
  async listModels(provider) {
    return [
      {
        provider,
        id: "qwen2.5",
        name: "Qwen2.5 · 0.5B",
        inputModalities: ["text"],
      },
    ];
  }
  async resolveModel(provider, id) {
    return {
      provider,
      id,
      name: "Qwen2.5 · 0.5B",
      inputModalities: ["text"],
      context: { contextWindow: 131072 },
      defaultMaxTokens: 4096,
    };
  }
  async *stream(options) {
    options.signal?.throwIfAborted();
    const prompt = userPrompt(options.messages);
    let text;
    if (options.purpose === "session-title") {
      try {
        const first = JSON.parse(prompt.slice(prompt.indexOf("[")))[0].text;
        text = /reference"?\s*,/i.test(first)
          ? "Payment reconciliation"
          : first.split("\n")[0].trim().slice(0, 55);
      } catch {
        text = "Local workspace";
      }
    } else text = answer(prompt);
    yield { type: "block-start", index: 0, blockType: "text" };
    if (text !== undefined) yield { type: "text-delta", index: 0, text };
    else {
      text = "";
      for await (const next of infer(options.messages, options.signal)) {
        if (!next.startsWith(text)) continue;
        const delta = next.slice(text.length);
        if (delta) yield { type: "text-delta", index: 0, text: delta };
        text = next;
      }
    }
    yield { type: "block-end", index: 0, block: { type: "text", text } };
    yield { type: "finish", reason: { kind: "stop" } };
  }
}
export function apply(ctx) {
  ctx.llm.registerAdapter(["mallee"], new Mallee());
}

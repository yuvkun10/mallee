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
    !/^(plan|checklist|organise|summari[sz]e|extract|brief)\b/i.test(prompt)
  ) {
    return "This workspace runs local tools without an AI account. Try **Reconcile payments** for the sample report, paste a CSV with `reference,expected,received` columns, or ask for **Time in Melbourne**.\n\nFor a checklist or summary, start with **Plan** or **Summarise** and add your notes on the next line.";
  }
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
class Mallee extends LlmAdapter {
  providerInfo(id) {
    return { id, name: "Mallee" };
  }
  async listModels(provider) {
    return [
      { provider, id: "local", name: "Local tools", inputModalities: ["text"] },
    ];
  }
  async resolveModel(provider, id) {
    return {
      provider,
      id,
      name: "Local tools",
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
    yield { type: "text-delta", index: 0, text };
    yield { type: "block-end", index: 0, block: { type: "text", text } };
    yield { type: "finish", reason: { kind: "stop" } };
  }
}
export function apply(ctx) {
  ctx.llm.registerAdapter(["mallee"], new Mallee());
}

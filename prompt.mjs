// Harness appends context as user messages. Only pass the most recent human
// text to the on-device model. This provider never executes tool calls.
export function userPrompt(messages) {
  for (const message of messages.toReversed()) {
    if (message.role !== "user") continue;
    const parts = Array.isArray(message.content)
      ? message.content.map((p) => p?.text)
      : [message.content];
    const text = parts
      .filter(
        (p) =>
          typeof p === "string" &&
          !p.trimStart().startsWith("<system-reminder>"),
      )
      .join(" ")
      .trim();
    if (text) return text;
  }
  return "";
}

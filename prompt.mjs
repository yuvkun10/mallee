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

// Preserve conversational context without passing Harness tool messages or
// injected system reminders to the small Apple model.
export function conversationPrompt(messages) {
  const history = messages
    .filter((m) => m.role === "assistant" || m.role === "user")
    .map((m) => ({ role: m.role, text: userPrompt([{ ...m, role: "user" }]) }))
    .filter((m) => m.text)
    .slice(-7);
  if (history.length < 2) return history.at(-1)?.text || "";
  return history
    .map((m) => (m.role === "assistant" ? "Mallee: " : "User: ") + m.text)
    .join("\n");
}

import { conversationPrompt } from "./prompt.mjs";
// Local text-only provider for the Harness desktop app. No network model or API account.
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
const model = "apple-on-device";
const port = 4787;
let active = false;
export const server = createServer(async (req, res) => {
  if (
    req.headers.host !== "127.0.0.1:" + port ||
    req.headers.origin ||
    req.headers["sec-fetch-site"]
  )
    return res.writeHead(403).end();
  if (req.url === "/v1/models" && req.method === "GET")
    return res.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify({
        object: "list",
        data: [{ id: model, object: "model", owned_by: "local" }],
      }),
    );
  if (req.url !== "/v1/chat/completions" || req.method !== "POST")
    return res.writeHead(404).end();
  let child;
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      raw += part;
      if (raw.length > 3_000_000) return res.writeHead(413).end();
    }
    const { messages, stream } = JSON.parse(raw);
    const text = conversationPrompt(messages);
    if (!text?.trim()) return res.writeHead(400).end();
    if (active) return res.writeHead(429).end();
    const base = {
      id: "chatcmpl-" + randomUUID(),
      created: Math.floor(Date.now() / 1000),
      model,
    };
    const binary = fileURLToPath(new URL("./MalleeModel", import.meta.url));
    const compiled = existsSync(binary);
    child = spawn(
      compiled ? binary : "/usr/bin/swift",
      compiled
        ? []
        : [fileURLToPath(new URL("./LocalChat.swift", import.meta.url))],
      { timeout: 60000, stdio: ["pipe", "pipe", "inherit"] },
    );
    active = true;
    const exit = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    res.on("close", () => {
      if (child.exitCode === null) child.kill();
    });
    child.stdin.end(text.slice(-6000));
    let previous = "";
    const send = (delta, finish_reason = null) =>
      res.write(
        "data: " +
          JSON.stringify({
            ...base,
            object: "chat.completion.chunk",
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          "\n\n",
      );
    for await (const line of createInterface({ input: child.stdout })) {
      const value = JSON.parse(line);
      if (!value.startsWith(previous)) continue;
      if (stream) {
        if (!res.headersSent) {
          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-store",
          });
          send({ role: "assistant" });
        }
        send({ content: value.slice(previous.length) });
      }
      previous = value;
    }
    if ((await exit) !== 0 || !previous)
      throw Error("On-device model unavailable");
    if (stream) {
      send({}, "stop");
      res.end("data: [DONE]\n\n");
    } else
      res.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          ...base,
          object: "chat.completion",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: previous },
            },
          ],
        }),
      );
  } catch {
    if (!res.headersSent) res.writeHead(503);
    res.end();
  } finally {
    if (child) active = false;
  }
}).listen(port, "127.0.0.1", () =>
  console.log("Local text model available at http://127.0.0.1:" + port + "/v1"),
);

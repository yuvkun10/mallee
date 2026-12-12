import { Wllama } from "@wllama/wllama";

// One explicitly approved, pinned download shared across apps on this origin.
const url =
  "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_0.gguf";
const size = 428730208;
const asset = new URL("./wllama.wasm", import.meta.url).href;
let model,
  busy = false;
function consent(signal) {
  return new Promise((resolve, reject) => {
    const sheet = document.createElement("dialog");
    sheet.className = "model-consent";
    sheet.innerHTML =
      '<form method="dialog"><small>Qwen2.5 · 0.5B</small><h2>Chat on this device</h2><p>Download the 429 MB language model from Hugging Face once. Your messages stay in this browser. The small model can make mistakes.</p><footer><button value="cancel">Cancel</button><button value="load">Download and chat</button></footer></form>';
    document.body.append(sheet);
    const abort = () => sheet.close("cancel");
    sheet.onclose = () => {
      signal.removeEventListener("abort", abort);
      sheet.remove();
      if (sheet.returnValue === "load") resolve();
      else
        reject(
          new Error("Download cancelled. Send your question again to retry."),
        );
    };
    sheet.showModal();
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}
// WebKit can buffer a complete Blob stream while the WASM worker is busy.
// Transfer a bounded slice only when the consumer asks for the next one.
class ModelFile extends Blob {
  stream() {
    let offset=0
    return new ReadableStream({
      pull: async controller=>{
        if(offset>=this.size){controller.close();return}
        const data = await this.slice(offset, offset+2**20).arrayBuffer()
        offset+=data.byteLength
        controller.enqueue(new Uint8Array(data))
      }
    })
  }
}
async function load(signal, notify) {
  const cache = await window.caches?.open("yuvkun-gguf-v1").catch(() => null);
  let response = await cache?.match(url);
  let blob;
  if (response) blob = await response.blob();
  if (!blob || blob.size !== size) {
    await consent(signal);
    notify("Downloading model…");
    response = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok || !response.body)
      throw new Error(
        "Model download failed. Check the connection and try again.",
      );
    const reader = response.body.getReader();
    const bytes = new Uint8Array(size);
    let received = 0,
      last = -1;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes.set(value, received);
      received += value.length;
      const percent = Math.floor((100 * received) / size);
      if (percent !== last) {
        notify("Downloading model · " + percent + "%");
        last = percent;
      }
    }
    if (received !== size)
      throw new Error("Incomplete model download. Please retry.");
    notify("Checking download…");
    const digest = await crypto.subtle.digest(
      "SHA-256",
      bytes,
    );
    if (
      Array.from(new Uint8Array(digest), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join("") !==
      "7671c0c304e6ce5a7fc577bcb12aba01e2c155cc2efd29b2213c95b18edaf6ed"
    )
      throw new Error("Model verification failed.");
    blob = new Blob([bytes]);
    await cache?.put(url, new Response(bytes)).catch(() => {});
  }
  signal.throwIfAborted();
  notify("Opening model…");
  const engine = new Wllama(
    { "single-thread/wllama.wasm": asset },
    { suppressNativeLog: true },
  );
  try {
    await engine.loadModel([new ModelFile([blob])], { n_threads: 1, n_ctx: 3072, n_batch: 256 });
    model = engine;
  } catch (e) {
    await engine.exit().catch(() => {});
    throw e;
  }
}
async function generate(name, lines, signal, partial, notify) {
  if (busy)
    throw new Error("A response is already running. Please wait or stop it.");
  busy = true;
  try {
    if (!model) await load(signal, notify);
    signal.throwIfAborted();
    const message = (role, text) =>
      "<|im_start|>" +
      role +
      "\n" +
      text.replace(/<\|im_(start|end)\|>/g, "") +
      "<|im_end|>\n";
    const system = message(
      "system",
      "You are " +
        name +
        ", a helpful assistant in Melbourne. Reply directly in concise Australian English. You can write and explain, but cannot take external actions.",
    );
    const history = lines
      .slice(-12)
      .filter((x) => ["user", "assistant"].includes(x.role) && x.content)
      .map((x) => message(x.role, x.content));
    const prompt = () => system + history.join("") + "<|im_start|>assistant\n";
    notify("Thinking…");
    while ((await model.tokenize(prompt(), true)).length > 2550) {
      if (history.length < 3)
        throw new Error(
          "This message exceeds the model window. Try a shorter excerpt.",
        );
      history.splice(0, 2);
    }
    let reply = "";
    const output = await model.createCompletion(prompt(), {
      nPredict: 480,
      stream: true,
      useCache: true,
      sampling: { temp: 0.25, top_p: 0.9 },
      abortSignal: signal,
      stopTokens: [151643, 151645],
    });
    for await (const token of output) {
      signal.throwIfAborted();
      reply = token.currentText
        .replace(/\u2014/g, ", ")
        .replace(/\ufffd+$/, "");
      partial(reply);
    }
    signal.throwIfAborted();
    if (!reply.trim())
      throw new Error("The model returned no text. Please retry.");
    return reply;
  } finally {
    busy = false;
  }
}
window.generateReply = generate;
window.addEventListener("mallee-model", ({ detail: { port, messages } }) => {
  const controller = new AbortController();
  port.onmessage = () => controller.abort();
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  status.className = "model-progress";
  document.body.append(status);
  generate(
    "Mallee",
    messages,
    controller.signal,
    (text) => {
      status.hidden = true;
      port.postMessage({ text });
    },
    (progress) => {
      status.textContent = progress;
    },
  )
    .then(
      () => port.postMessage({ done: true }),
      (e) => port.postMessage({ error: e.message }),
    )
    .finally(() => {
      port.close();
      status.remove();
    });
});

# Mallee

A desktop assistant built from [DeepSeek Harness](harness/), with a separate offline toolkit for reconciling payments, building checklists and working with text.

[Try the browser edition](https://yuvkun.me/mallee/index.html) · [Watch a walkthrough](https://yuvkun.me/media/mallee.mp4)

![Mallee desktop workspace](preview.jpg)

## Desktop

The primary app is a branded build of [DeepSeek Harness at 741a7ae](https://github.com/deepseek-ai/deepseek-harness/tree/741a7ae1a55f760398cf93ae3fd9dbd97cb07e90). The full workspace lives in `harness/` with its [MIT licence](harness/LICENSE). The desktop shell, conversation UI, tool approvals, workspace handling, plugins and provider settings come from that codebase. Mallee changes the visual theme, welcome screen and product identity. Upstream package IDs and protocols are preserved.

On macOS with Xcode command line tools, Node 24.22.3 or 26.13.1+ and pnpm 11.28.5, run from the repository root:

```sh
(cd harness && CI=1 LEFTHOOK=0 pnpm install --frozen-lockfile)
npm start
```

The first launch builds the workspace. The default local home is `~/.mallee`. Choose a provider in Settings → Models. Hosted services may charge for requests. Review permissions before connecting any folders or tools. Use a separate test workspace.

### Apple Intelligence on macOS 27

Run `npm run build:desktop` for the full Apple Silicon Electron package. Launch `./Mallee.command` to start both the application and the loopback model service. On first launch choose **Add API Key** then **Later** if the standard welcome screen appears. Choose **Apple on device** in the model picker. The launcher initialises a separate `~/.mallee-apple` profile once and preserves subsequent model settings. To build this locally you need Xcode, pnpm and the workspace dependencies above. The package is ad hoc signed, without notarisation.

The Apple model needs Apple Intelligence enabled. It receives recent conversation text without Harness reminders and cannot execute tools. Select a tool-capable provider in the standard model settings for agent workflows. Provider usage may incur charges. Run `npm run apple` by itself only for manual provider setup. The bridge listens on 127.0.0.1:4787.

## Browser workspace

Run `npm ci` at the root, install the Harness workspace and Bun, then run `npm run build:browser`. Serve `dist/studio/` over HTTPS or localhost, preserving the binary archives. The standard Harness Web Worker uses a Mallee LlmAdapter with streamed [Qwen2.5 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) inference through wllama. The first chat asks before downloading 429 MB. It checks the model digest and caches the file if space is available. Browser sessions reset on reload. Full desktop file access, process execution and persistent projects are native features.

Use `Reconcile payments` without a download, paste a CSV with the columns below, ask for `Time in Melbourne` or type `Summarise` followed by notes on a new line. The [CSV reviewer](https://yuvkun.me/mallee/tools/index.html) provides persistent row-level controls.

## SwiftUI companion

With macOS 27, Xcode 27 and Node 24 or 26, run `npm ci`, then `./build-mac.sh` and `open .build/Mallee.app`. The script creates an ad hoc signed local build. Keep the checkout and Node installation in place. The app uses the local bridge for CSV tools and DeepSeek Harness. It is a developer build without distribution signing or notarisation.

The SwiftUI app has three engines. **On device** uses Apple Foundation Models with recent conversation context. Enable Apple Intelligence on a supported Mac for that option. **Local tools** runs parsing and extraction without a model. **DeepSeek Harness** starts the SDK and asks for confirmation before each turn. Use `swift run Mallee` from a configured terminal for provider environment variables.

## Electron and browser companions

Install Node 24 or 26. Run `npm ci`, `npm test`, then `npm run start:tools`. If npm has disabled Electron's binary download, run `node node_modules/electron/install.js` after reviewing that installer. The browser edition runs from `web/` without Electron or a provider.

Start with **Reconcile payments**. The built-in sample has three matches and two variances. To try your own data use a small plain CSV with the exact columns below. Values are in AUD. Quote any field containing commas. Amounts can include A$ and up to two decimal places. All instances of a repeated reference are flagged, ignoring case. Totals include every record. Select **Exceptions only** and mark rows as reviewed. The checkboxes persist with the conversation. Reviewing a row does not alter its amount.

```csv
reference,expected,received
MEL-101,350.00,350.00
MEL-102,418.32,401.20
```

## Run a Harness turn

The Mac bridge and the Electron main process drive the official [DeepSeek Harness SDK](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/sdk/client) over stdio. The client and runtime versions are pinned together. Configure your provider in the environment used to launch Electron following the [upstream guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/python-sdk.md). Start a new chat and choose DeepSeek Harness before sending. The browser edition only runs deterministic tools.

- Each turn requires a native confirmation. Model calls may incur charges. Use a dedicated environment with only the provider configuration you need. The runtime inherits the launch environment.
- The SDK uses its own workspace and runtime home in Electron user data. It can execute tools permitted by its profile. Approval requests are declined. A dedicated directory does not sandbox the agent. Only use trusted prompts and files in an isolated environment.
- The renderer uses a narrow preload bridge. It has no Node access. Chats, files and SDK history are local and unencrypted. Exports include uploaded text. Avoid sensitive data.
- The local summariser ranks existing sentences by word frequency. No model is called in local mode.

## Exercise a real SDK turn without a provider account

For an optional integration test on Apple silicon, install MLX LM in a separate virtual environment and start `mlx_lm.server --model mlx-community/Qwen2.5-0.5B-Instruct-4bit --host 127.0.0.1 --port 4785`. The first invocation downloads model weights. Run `node local-check.mjs` in another terminal. The script launches the installed DeepSeek Harness runtime with an isolated home and translates one text turn for the loopback model. This smoke test omits tool calls and uses a local model, so it does not validate the hosted DeepSeek service.

## Contribute

Keep companion provider calls in `runner.mjs` and local tools in `web/tools.js`. Run the tests without a provider and include a synthetic fixture with any parsing change. Check keyboard navigation and dark mode in the desktop app.

MIT for Mallee. The DeepSeek runtime and SDK retain their own licences. Lucide icons are covered by [their licence](web/LUCIDE-LICENSE). Independent project.

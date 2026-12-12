# Mallee

A desktop workspace for DeepSeek Harness with local tools for reconciling payments, turning release notes into checklists and extracting sentences from a file.

[Try the browser edition](https://yuvkun.me/mallee/index.html) · [Watch a walkthrough](https://yuvkun.me/media/mallee.mp4)

![Mallee desktop workspace](preview.jpg)

## Native Mac app

With macOS 27, Xcode 27 and Node 24 or 26, run `npm ci`, then `./build-mac.sh` and `open .build/Mallee.app`. The script creates an ad hoc signed local build. Keep the checkout and Node installation in place. The app uses the local bridge for CSV tools and DeepSeek Harness. It is a developer build without distribution signing or notarisation.

The SwiftUI app has three engines. **On device** uses Apple Foundation Models with recent conversation context. Enable Apple Intelligence on a supported Mac for that option. **Local tools** runs parsing and extraction without a model. **DeepSeek Harness** starts the SDK and asks for confirmation before each turn. Use `swift run Mallee` from a configured terminal for provider environment variables.

## Electron and browser editions

Install Node 24 or 26. Run `npm ci`, `npm test`, then `npm start`. If npm has disabled Electron's binary download, run `node node_modules/electron/install.js` after reviewing that installer. The browser edition runs from `web/` without Electron or a provider.

Start with **Reconcile payments**. The built-in sample has three matches and two variances. To try your own data use a small plain CSV with the exact columns below. Values are in AUD. Quoted commas, currency symbols and fractional cents are unsupported.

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

Keep provider calls in `runner.mjs` and local tools in `web/tools.js`. Run the tests without a provider and include a synthetic fixture with any parsing change. Check keyboard navigation and dark mode in the desktop app.

MIT for Mallee. The DeepSeek runtime and SDK retain their own licences. Lucide icons are covered by [their licence](web/LUCIDE-LICENSE). Independent project.

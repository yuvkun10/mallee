// Build a separate web profile. Keep the native packages and upstream tests unchanged.
import {
  configTrees,
  indexWorkspacePackages,
  installationManifest,
  platformHomePatch,
  previewProfilePatch,
  profileRoster,
} from "./harness/packages/experimental/webworker-packer/src/repository.ts";
import {
  packVfsImage,
  packVfsOverlay,
} from "./harness/packages/experimental/webworker-packer/lib/index.js";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  cpSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";
import tools from "./web/tools.js";
import { execFileSync } from "node:child_process";
process.chdir(import.meta.dirname);
const root = resolve("harness"),
  profile = "web",
  target = resolve("dist/studio");
const pack = "@mallee/local-tools";
const pkg = resolve("dist/provider");
const save = (file, body) => {
  mkdirSync(dirname(file), { recursive: true });
  write(file, body);
};
save(
  pkg + "/package.json",
  JSON.stringify({
    name: pack,
    version: "1.0.0",
    type: "module",
    main: "lib/index.js",
    files: ["lib/index.js"],
    peerDependencies: { "@deepseek-ai/dsh-llm": "*" },
  }),
);
execFileSync("bun", [
  "build",
  "browser-adapter.mjs",
  "--target=browser",
  "--external=@deepseek-ai/dsh-llm",
  "--outfile=" + pkg + "/lib/index.js",
]);
const workspaces = indexWorkspacePackages(root);
workspaces.set(pack, pkg);
const roster = [
  ...profileRoster(root, profile).roster.filter(
    (n) => n !== "@deepseek-ai/dsh-llm-mock",
  ),
  pack,
];
const patch = previewProfilePatch(root, profile).slice(1);
const model = patch.find((r) => r.id === "agent-default-model");
Object.assign(model.config, { provider: "mallee", model: "qwen2.5" });
patch.unshift({ insert: [{ id: "mallee-local", name: pack }] });
const result = packVfsImage({
  profile,
  roster,
  workspaces,
  resolveFrom: root,
  installation: installationManifest(root),
  configTrees: configTrees(root),
  homePatch: platformHomePatch(root, profile),
  profilePatch: patch,
});
if (result.missing.length) throw new Error(result.missing.join(", "));
const source = root + "/apps/web/dist";
cpSync(source, target, {
  recursive: true,
  filter: (f) =>
    !f.endsWith(".map") &&
    !/\/(apple-touch-icon|icon-[^/]+)\.png$/.test(f) &&
    !f.endsWith(".gz") &&
    !f.endsWith("index.html") &&
    !f.endsWith("preview.html"),
});
save(target + "/preview/vfs-image.bin", result.image);
for (const file of result.lazyArchives)
  save(
    join(target, "preview", file.name.replace(/\.tar\.gz$/, ".bin")),
    file.image,
  );
const workspace = resolve("dist/examples");
save(workspace + "/payments.csv", tools.samples[0][3] + "\n");
// An existing workspace lets the standard new-session composer open immediately.
const start = Date.UTC(2026, 11, 12);
const session = [
  {
    type: "session",
    version: 4,
    id: "mallee-local",
    createdAt: start,
    cwd: "/dsh/workspace",
    isSeeded: false,
    delegationDepth: 0,
    agentPreset: "standard",
  },
  {
    type: "permission/preset",
    data: { preset: "workspace-write" },
    seq: 0,
    time: start,
  },
  {
    type: "session/title",
    data: { title: "Payment notes", messageSeqs: [], source: { kind: "user" } },
    seq: 1,
    time: start + 1,
  },
];
const home = resolve("dist/workspace-home");
save(
  home + "/sessions/--dsh-workspace--/mallee-local/session.v4.jsonl",
  session.map((entry) => JSON.stringify(entry)).join("\n") + "\n",
);
const overlay = packVfsOverlay([
  { mount: "workspace", directory: workspace },
  { mount: "home", directory: home },
]);
save(target + "/preview/local.bin", overlay.image);
save(
  target + "/preview/fixtures.json",
  JSON.stringify({
    version: 1,
    defaultFixture: "local",
    fixtures: [
      {
        id: "local",
        label: "Mallee",
        description: "Local workspace",
        overlays: ["local.bin"],
      },
    ],
    links: [],
  }),
);
save(target + "/open-in-app/apps", JSON.stringify({ apps: [] }));
const loading = `<div id="opening" role="status" style="position:fixed;inset:0;display:grid;align-content:center;justify-items:center;gap:14px;background:#faf9f5;color:#49443e;font:15px system-ui;z-index:20">
<img src="./favicon.svg" width="48" height="48" alt=""><strong style="font:34px Georgia">Mallee</strong><span>Opening your local workspace…</span><a href="./tools/index.html" hidden>Use the lightweight CSV reviewer</a></div>`;
save(
  target + "/index.html",
  read(source + "/preview.html", "utf8")
    .replace("<body>", "<body>" + loading)
    .replace('lang="en"', 'lang="en-AU" data-mallee-tools')
    .replace(
      '    <link rel="apple-touch-icon" href="./apple-touch-icon.png" />\n',
      "",
    )
    .replace(
      "<head>",
      '<head><link rel="stylesheet" href="./workspace.css"><link rel="stylesheet" href="./inference.css"><script type="module" src="./inference.js"></script><script src="./workspace.js"></script>',
    ),
);
save(target + "/workspace.js", read("workspace.js"));
save(target + "/workspace.css", read("workspace.css"));
const icon = read(
  "harness/apps/desktop/renderer/assets/welcome-brand.svg",
  "utf8",
).replace("0 0 472 40", "210 -5 52 52");
for (const file of ["favicon.svg", "favicon-dark.svg"])
  save(target + "/" + file, icon);
save(
  target + "/manifest.webmanifest",
  JSON.stringify({
    name: "Mallee",
    short_name: "Mallee",
    start_url: "./index.html",
    scope: "./",
    icons: [{ src: "./favicon.svg", type: "image/svg+xml", sizes: "any" }],
    display: "standalone",
  }),
);
for (const file of [
  "index.html",
  "ui.js",
  "tools.js",
  "icons.js",
  "style.css",
  "LUCIDE-LICENSE",
])
  save(target + "/tools/" + file, read("web/" + file));
save(target + "/LICENSE.txt", read(root + "/LICENSE"));
execFileSync("bun", [
  "build",
  "inference.mjs",
  "--target=browser",
  "--minify",
  "--outfile=" + target + "/inference.js",
]);
save(target + "/inference.css", read("inference.css"));
save(
  target + "/wllama.wasm",
  read("node_modules/@wllama/wllama/esm/single-thread/wllama.wasm"),
);
save(target + "/WLLAMA-LICENCE", read("node_modules/@wllama/wllama/LICENCE"));
console.log("Built Mallee web profile");

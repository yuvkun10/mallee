import { spawn } from "node:child_process";
import { mkdirSync, copyFileSync, constants } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

// Isolate the Apple workspace from existing Harness profiles. Create its
// defaults once. Later changes made in the model picker always win.
const root = process.env.MALLEE_HOME || join(homedir(), ".mallee-apple");
const profile = join(root, "profiles/desktop");
mkdirSync(profile, { recursive: true, mode: 0o700 });
try {
  copyFileSync(
    fileURLToPath(new URL("./apple-profile.yml", import.meta.url)),
    join(profile, "cordis.patch.yml"),
    constants.COPYFILE_EXCL,
  );
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
const { server } = await import("./apple-chat.mjs");
if (!server.listening) await once(server, "listening");
const app = spawn(
  join(process.argv[2], "Contents/MacOS/Mallee"),
  ["--user-data-dir=" + join(root, "desktop")],
  {
    // The pi-ai OpenAI transport expects a non-empty field even on loopback.
    // This local bridge does not require or use any provider credential.
    env: {
      ...process.env,
      DSH_HOME: root,
      DSH_CLIENT_TITLE: "Mallee",
      MALLEE_LOOPBACK: "local",
    },
    stdio: "ignore",
  },
);
for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, () => app.kill(sig));
try {
  const [status] = await once(app, "exit");
  process.exitCode = status ?? 0;
} finally {
  server.close();
  server.closeAllConnections();
}

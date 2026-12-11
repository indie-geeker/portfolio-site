import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
export async function startSite() {
  const directory = mkdtempSync(join(tmpdir(), "portfolio-http-"));
  const port = await new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => resolve(p));
    });
  });
  // Match the adapter's trusted fallback origin for local production tests.
  const origin = `http://localhost:${port}`,
    password = `test-${randomUUID()}`;
  process.env.CONTENT_DATA_DIR = directory;
  process.env.APP_ORIGIN = origin;
  const { closeDatabase, openDatabase } =
    await import("../../src/lib/server/db");
  closeDatabase();
  openDatabase(true).close();
  const { setAdmin } = await import("../../src/lib/server/auth");
  await setAdmin("owner", password);
  const { createArticle, publishArticle } =
    await import("../../src/lib/server/articles");
  const fixture = createArticle(
    {
      title: "Newest Non-Featured Article",
      description: "Regression fixture",
      publishDate: "2025-06-01",
      body: "Fallback note",
    },
    "featured-articles-order-fixture",
  );
  await publishArticle(
    fixture.id,
    fixture.latest_revision_id,
    fixture.lock_version,
    randomUUID(),
  );
  createArticle(
    {
      title: "Future Draft Feed Fixture",
      publishDate: "2099-01-01",
      body: "Private draft",
    },
    "future-draft-feed-fixture",
  );
  closeDatabase();
  let logs = "";
  const child = spawn(process.execPath, [resolve("dist/server/entry.mjs")], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (x) => (logs += x));
  child.stderr.on("data", (x) => (logs += x));
  const stop = async () => {
    child.kill("SIGTERM");
    await new Promise<void>((r) => {
      if (child.exitCode !== null) return r();
      const t = setTimeout(() => {
        child.kill("SIGKILL");
        r();
      }, 2000);
      child.once("exit", () => {
        clearTimeout(t);
        r();
      });
    });
    closeDatabase();
    rmSync(directory, { recursive: true, force: true });
  };
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${origin}/health?ready`)).ok)
        return { origin, password, directory, stop, logs: () => logs };
    } catch {}
    if (child.exitCode !== null) {
      await stop();
      throw new Error(logs);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  await stop();
  throw new Error(`Server not ready: ${logs}`);
}

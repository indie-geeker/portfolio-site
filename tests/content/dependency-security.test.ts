import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
before(async () => (site = await startSite()));
after(async () => site?.stop());

test("admin JSON and Markdown uploads retain their larger legitimate body limits", async () => {
  const session = await fetch(`${site.origin}/api/admin/session`);
  const anonymous = await session.json();
  const login = await fetch(`${site.origin}/api/admin/login`, {
    method: "POST",
    headers: {
      cookie: session.headers.get("set-cookie")!.split(";")[0],
      origin: site.origin,
      "x-csrf-token": anonymous.csrf,
      "content-type": "application/json",
    },
    body: JSON.stringify({ username: "owner", password: site.password }),
  });
  assert.equal(login.status, 200);
  const authenticated = await login.json();
  const headers = {
    cookie: login.headers.get("set-cookie")!.split(";")[0],
    origin: site.origin,
    "x-csrf-token": authenticated.csrf,
  };
  const created = await fetch(`${site.origin}/api/admin/articles`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(created.status, 201);
  const article = await created.json();
  const body =
    "# Large legitimate document\n\n" + "ordinary text ".repeat(90000);
  const saved = await fetch(`${site.origin}/api/admin/articles/${article.id}`, {
    method: "PUT",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      slug: article.slug,
      expectedVersion: article.lock_version,
      data: { ...article.revision.data, body },
    }),
  });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).revision.data.body, body);
  const form = new FormData();
  form.set("requestId", randomUUID());
  form.append("document", new Blob([body]), "large.md");
  const imported = await fetch(`${site.origin}/api/admin/imports`, {
    method: "POST",
    headers,
    body: form,
  });
  assert.equal(imported.status, 201);
  assert.equal((await imported.json()).revision.data.body, body);
});

test("Sharp can decode safe AVIF and SVG inputs after the native library upgrade", async () => {
  const avif = await sharp({
    create: {
      width: 8,
      height: 8,
      channels: 3,
      background: "#2563eb",
    },
  })
    .avif()
    .toBuffer();
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#2563eb"/></svg>',
  );
  for (const input of [avif, svg]) {
    const { info } = await sharp(input)
      .resize(4, 4)
      .png()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.format, "png");
    assert.equal(info.width, 4);
    assert.equal(info.height, 4);
  }
});

test("server islands bound both declared and streamed bodies before parsing", async (t) => {
  const url = `${site.origin}/_server-islands/unused-component`;
  const control = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: "{}",
  });
  assert.equal(control.status, 404);
  const payload = JSON.stringify({ padding: "x".repeat(2 * 1024 * 1024) });
  for (const streamed of [false, true]) {
    await t.test(
      streamed ? "chunked body" : "declared content length",
      async () => {
        const bytes = new TextEncoder().encode(payload);
        let offset = 0;
        const body = streamed
          ? new ReadableStream<Uint8Array>({
              pull(controller) {
                if (offset === bytes.length) return controller.close();
                const end = Math.min(offset + 64 * 1024, bytes.length);
                controller.enqueue(bytes.subarray(offset, end));
                offset = end;
              },
            })
          : payload;
        const options = {
          method: "POST",
          headers: { "content-type": "application/json", origin: site.origin },
          body,
          duplex: "half" as const,
        };
        const response = await fetch(url, options);
        assert.equal(response.status, 413);
        await response.arrayBuffer();
        assert.equal((await fetch(`${site.origin}/health?ready`)).status, 200);
      },
    );
  }
});

test("remote image sources and spoofed Host headers cannot trigger outbound requests", async () => {
  const hits: string[] = [];
  const probe = createServer((req, res) => {
    hits.push(req.url || "");
    res.end("unexpected outbound request");
  });
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  try {
    const host = `127.0.0.1:${(probe.address() as { port: number }).port}`;
    const image = `/_image?href=${encodeURIComponent(`http://${host}/image.png`)}&w=1&f=png`;
    const headerCases: Record<string, string>[] = [
      {},
      { host },
      { "x-forwarded-host": host },
    ];
    for (const headers of headerCases) {
      const response = await httpRequest(image, headers);
      assert.equal(response.status, 403);
    }
    const missing = await httpRequest("/dependency-security-missing", { host });
    assert.equal(missing.status, 404);
    assert.doesNotMatch(missing.body, /unexpected outbound request/);
    assert.deepEqual(hits, []);
  } finally {
    await new Promise<void>((resolve, reject) =>
      probe.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("malformed Host is handled without throwing while normal readiness remains available", async () => {
  const response = await httpRequest("/health", { host: "example.com:65536" });
  assert.equal(response.status, 200);
  assert.equal((await fetch(`${site.origin}/health?ready`)).status, 200);
});

test("proxy headers preserve the configured public origin without trusting foreign hosts", async () => {
  const html = (await httpRequest("/en/blog")).body;
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/);
  assert.ok(canonical);
  const publicUrl = new URL(canonical[1]);
  const headers = {
    host: publicUrl.host,
    "x-forwarded-proto": publicUrl.protocol.slice(0, -1),
    origin: publicUrl.origin,
    "content-type": "text/plain",
  };
  const path = "/_server-islands/unused-component";
  assert.equal((await httpRequest(path, headers, "{}")).status, 404);
  assert.equal(
    (await httpRequest(path, { ...headers, host: "untrusted.invalid" }, "{}"))
      .status,
    403,
  );
});

function httpRequest(
  path: string,
  headers: Record<string, string> = {},
  body?: string,
) {
  return new Promise<{ status: number | undefined; body: string }>(
    (resolve, reject) => {
      const req = request(
        site.origin + path,
        {
          headers,
          agent: false,
          method: body === undefined ? "GET" : "POST",
        },
        (res) => {
          let received = "";
          res.on("data", (chunk) => (received += chunk));
          res.on("end", () =>
            resolve({ status: res.statusCode, body: received }),
          );
          res.on("error", reject);
        },
      );
      req.on("error", reject);
      req.end(body);
    },
  );
}

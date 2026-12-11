import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { startSite } from "../helpers/production";

// A local webhook receiver stands in for Feishu/Slack/etc. (generic JSON format).
const received: Array<Record<string, any>> = [];
let hook: Server;
let site: Awaited<ReturnType<typeof startSite>>;

before(async () => {
  hook = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        received.push(JSON.parse(body));
      } catch {
        received.push({ raw: body });
      }
      res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
    });
  });
  await new Promise<void>((r) => hook.listen(0, "127.0.0.1", r));
  const { port } = hook.address() as { port: number };
  process.env.NOTIFY_WEBHOOK_URL = `http://127.0.0.1:${port}/hook`;
  site = await startSite();
});

after(async () => {
  await site?.stop();
  await new Promise<void>((r) => hook.close(() => r()));
  delete process.env.NOTIFY_WEBHOOK_URL;
});

const waitFor = async (predicate: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("timed out waiting for webhook");
};

test("a new public inquiry is pushed to the configured webhook", async () => {
  const res = await fetch(`${site.origin}/api/inquiries`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      scopes: ["custom-software"],
      message: "需要一个内部数据看板，支持私有部署与权限管理。",
      name: "通知测试",
      email: "notify@example.com",
      company: "Example Co.",
      locale: "zh-CN",
      website: "",
    }),
  });
  assert.equal(res.status, 201, "the visitor's submission is unaffected");
  const { id } = (await res.json()) as { id: string };

  await waitFor(() => received.some((m) => m.inquiry?.id === id));
  const msg = received.find((m) => m.inquiry?.id === id)!;
  assert.equal(msg.event, "inquiry.created");
  assert.equal(msg.inquiry.name, "通知测试");
  assert.equal(msg.inquiry.email, "notify@example.com");
  assert.match(msg.adminUrl, new RegExp(`/admin/leads\\?id=${id}$`));
  assert.match(msg.text, /软件定制/);
});

test("admins can send a test notification and see the configured channels", async () => {
  let cookie = "";
  const call = async (path: string, method = "GET", body?: unknown, csrf = "") => {
    const r = await fetch(`${site.origin}/api/admin${path}`, {
      method,
      headers: {
        cookie,
        origin: site.origin,
        ...(csrf ? { "x-csrf-token": csrf } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: r.status, data: (await r.json()) as Record<string, any> };
  };
  const session = await call("/session");
  const login = await call("/login", "POST", { username: "owner", password: site.password }, session.data.csrf);
  assert.equal(login.status, 200);
  const csrf = login.data.csrf || (await call("/session")).data.csrf;

  const before = received.length;
  const sent = await call("/notifications/test", "POST", {}, csrf);
  assert.equal(sent.status, 200);
  assert.deepEqual(sent.data.results, [{ channel: "Webhook", ok: true }]);
  await waitFor(() => received.length > before);
  assert.match(received.at(-1)!.text, /测试通知/);

  const inbox = await fetch(`${site.origin}/admin/leads`, { headers: { cookie } });
  assert.match(await inbox.text(), /新询盘提醒已开启/);
});

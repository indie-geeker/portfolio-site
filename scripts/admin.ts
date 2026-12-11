import {
  mkdir,
  copyFile,
  readdir,
  readFile,
  writeFile,
  stat,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import Database from "better-sqlite3";
import { config } from "../src/lib/server/config";
import { openDatabase, database, closeDatabase } from "../src/lib/server/db";
import { minAdminPasswordLength, setAdmin } from "../src/lib/server/auth";
const [command, target] = process.argv.slice(2);
async function ask(prompt: string, secret = false) {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output,
    terminal: !!process.stdin.isTTY,
  });
  const answer = rl.question(prompt);
  muted = secret;
  try {
    return await answer;
  } finally {
    rl.close();
    if (secret) process.stdout.write("\n");
  }
}
function listAllBackupAssets(snap: Database.Database) {
  const rows = snap.prepare("SELECT id,hash FROM assets").all() as {
    id: string;
    hash: string;
  }[];
  if (
    snap
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='product_assets'",
      )
      .get()
  ) {
    rows.push(
      ...(snap.prepare("SELECT id,hash FROM product_assets").all() as {
        id: string;
        hash: string;
      }[]),
    );
  }
  if (
    snap
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='site_assets'",
      )
      .get()
  ) {
    rows.push(
      ...(snap.prepare("SELECT id,hash FROM site_assets").all() as {
        id: string;
        hash: string;
      }[]),
    );
  }
  return rows;
}
try {
  if (command === "migrate") {
    const db = openDatabase(true);
    db.close();
    console.log("数据库已就绪");
  } else if (command === "init" || command === "reset") {
    const username = await ask("管理员账号：");
    const password = await ask(
      `密码（至少 ${minAdminPasswordLength()} 位）：`,
      true,
    );
    const confirm = await ask("再次输入密码：", true);
    if (password !== confirm) throw new Error("两次密码不一致");
    await setAdmin(username, password, command === "reset");
    console.log("管理员已保存，旧会话已失效");
  } else if (command === "backup") {
    if (!target) throw new Error("请指定新的备份目录");
    const dir = resolve(target);
    if (existsSync(dir)) throw new Error("备份目录必须不存在");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await database().backup(join(dir, "content.sqlite"));
    const snap = new Database(join(dir, "content.sqlite"), { readonly: true });
    const rows = listAllBackupAssets(snap);
    snap.close();
    await mkdir(join(dir, "assets"));
    const manifest: Record<string, string> = {};
    for (const row of rows) {
      const bytes = await readFile(join(config().dataDir, "assets", row.id));
      const hash = createHash("sha256").update(bytes).digest("hex");
      if (hash !== row.hash) throw new Error("附件校验失败");
      await writeFile(join(dir, "assets", row.id), bytes, { mode: 0o600 });
      manifest[row.id] = hash;
    }
    const originals = join(config().dataDir, "originals");
    if (existsSync(originals)) {
      await mkdir(join(dir, "originals"));
      for (const file of await readdir(originals))
        await copyFile(join(originals, file), join(dir, "originals", file));
    }
    await writeFile(
      join(dir, "manifest.json"),
      JSON.stringify({ version: 1, assets: manifest }, null, 2),
    );
    console.log(`备份完成：${dir}`);
  } else if (command === "restore") {
    if (!target)
      throw new Error("请指定备份目录，CONTENT_DATA_DIR 必须是新的空目录");
    const dest = config().dataDir;
    if (existsSync(dest) && (await readdir(dest)).length)
      throw new Error("恢复目标必须为空，不能覆盖现有数据");
    const dir = resolve(target);
    const manifest = JSON.parse(
      await readFile(join(dir, "manifest.json"), "utf8"),
    );
    if (manifest.version !== 1) throw new Error("备份版本不支持");
    if (
      !manifest.assets ||
      typeof manifest.assets !== "object" ||
      Array.isArray(manifest.assets)
    )
      throw new Error("备份附件清单无效");
    const snap = new Database(join(dir, "content.sqlite"), {
      readonly: true,
      fileMustExist: true,
    });
    try {
      if (snap.pragma("integrity_check", { simple: true }) !== "ok")
        throw new Error("数据库完整性检查失败");
      const foreignKeyIssues = snap.pragma("foreign_key_check") as unknown[];
      if (foreignKeyIssues.length) throw new Error("数据库关联完整性检查失败");
      const rows = listAllBackupAssets(snap);
      if (
        Object.keys(manifest.assets).length !== rows.length ||
        rows.some(
          (row) =>
            !Object.hasOwn(manifest.assets, row.id) ||
            manifest.assets[row.id] !== row.hash,
        )
      )
        throw new Error("备份附件清单与数据库不一致");
      for (const { id, hash } of rows) {
        if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("附件 ID 无效");
        const bytes = await readFile(join(dir, "assets", id));
        if (createHash("sha256").update(bytes).digest("hex") !== hash)
          throw new Error("附件校验失败");
      }
    } finally {
      snap.close();
    }
    await mkdir(join(dest, "assets"), { recursive: true, mode: 0o700 });
    await copyFile(join(dir, "content.sqlite"), join(dest, "content.sqlite"));
    for (const id of Object.keys(manifest.assets))
      await copyFile(join(dir, "assets", id), join(dest, "assets", id));
    if (existsSync(join(dir, "originals"))) {
      await mkdir(join(dest, "originals"));
      for (const file of await readdir(join(dir, "originals")))
        if ((await stat(join(dir, "originals", file))).isFile())
          await copyFile(
            join(dir, "originals", file),
            join(dest, "originals", file),
          );
    }
    const db = openDatabase();
    if (db.pragma("integrity_check", { simple: true }) !== "ok")
      throw new Error("数据库完整性检查失败");
    db.prepare("DELETE FROM sessions").run();
    db.close();
    console.log("恢复完成，旧会话已失效");
  } else
    throw new Error(
      "命令：migrate | init | reset | backup <新目录> | restore <备份目录>",
    );
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  closeDatabase();
}

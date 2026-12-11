import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const styles = readFileSync("src/styles/studio.css", "utf8");

test("display headings use bounded, balanced type and locale-specific spacing", () => {
  for (const heading of ["hero", "section"]) {
    const rule = new RegExp(`\\.display-${heading}\\s*\\{([^}]+)\\}`);
    const block = styles.match(rule)?.[1] ?? "";
    assert.match(block, /font-size:\s*clamp\(/);
    assert.match(block, /text-wrap:\s*balance/);
    assert.match(styles, new RegExp(`html\\[lang="zh-CN"\\] \\.display-${heading}`));
  }
});

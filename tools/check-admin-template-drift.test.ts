import { afterEach, beforeEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { checkAdminTemplateDrift } from "./check-admin-template-drift";

let root: string;
let template: string;
let shoppp: string;

function write(dir: string, file: string, content: string) {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function git(dir: string, ...args: string[]) {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
}

function pin(commit: string) {
  write(
    shoppp,
    "tools/admin-template-manifest.json",
    JSON.stringify({ source: { commit, label: "template" } }),
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "shoppp-template-drift-"));
  template = join(root, "template");
  shoppp = join(root, "shoppp");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("compares the pinned blobs to working files and matches registered paths and change types", () => {
  mkdirSync(template);
  git(template, "init", "--quiet");
  for (const file of [
    "docs/ai/map.yaml",
    "src/shared/known.ts",
    "src/shared/deleted.ts",
    "src/shared/unknown.ts",
    "src/shared/matching.ts",
  ]) {
    write(template, file, "pinned\n");
  }
  git(template, "add", ".");
  const commitFixture = () =>
    git(
      template,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--quiet",
      "-am",
      "fixture",
    );
  commitFixture();
  pin(git(template, "rev-parse", "HEAD"));
  write(template, "src/shared/matching.ts", "new HEAD\n");
  commitFixture();
  write(template, "src/shared/matching.ts", "dirty template file\n");

  git(shoppp, "init", "--quiet");
  write(shoppp, ".gitattributes", "*.ts text eol=lf\n");
  write(shoppp, ".gitignore", "ignored.ts\n");
  const admin = join(shoppp, "apps/admin");
  write(
    admin,
    "docs/ai/shoppp-local-rules.md",
    [
      "- 模板文件保持一致，`map.yaml` 记录本地内容。",
      "## 10. 固定模板的共享代码差异",
      "| `known.ts`、`deleted.ts` | 本地适配 |",
      "- `local.ts`：本地独有。",
      "示例页（相对 `src/pages/templates/`）。",
      "| `unknown.ts` | 其他目录的条目 |",
    ].join("\n"),
  );
  for (const file of [
    "docs/ai/map.yaml",
    "src/shared/known.ts",
    "src/shared/unknown.ts",
    "src/shared/local.ts",
    "src/shared/new.ts",
    "src/shared/ignored.ts",
  ]) {
    write(admin, file, "shoppp\n");
  }
  write(admin, "src/shared/matching.ts", "pinned\r\n");

  expect(checkAdminTemplateDrift(shoppp).differences).toEqual([
    { file: "docs/ai/map.yaml", change: "修改", registered: true },
    { file: "docs/ai/shoppp-local-rules.md", change: "仅本地", registered: true },
    { file: "src/shared/deleted.ts", change: "仅模板", registered: false },
    { file: "src/shared/known.ts", change: "修改", registered: true },
    { file: "src/shared/local.ts", change: "仅本地", registered: true },
    { file: "src/shared/new.ts", change: "仅本地", registered: false },
    { file: "src/shared/unknown.ts", change: "修改", registered: false },
  ]);
});

test("skips an absent checkout and identifies an unavailable pin in an installed checkout", () => {
  const commit = "a".repeat(40);
  pin(commit);
  expect(checkAdminTemplateDrift(shoppp).differences).toBeNull();
  mkdirSync(template);
  git(template, "init", "--quiet");
  expect(() => checkAdminTemplateDrift(shoppp)).toThrow(`固定提交 ${commit}`);
});

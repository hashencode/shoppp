import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join, resolve } from "node:path";

import type { AdminTemplateManifest } from "./import-admin-template";

const scopes = ["src/shared", "docs/ai"];
const rulesPath = "docs/ai/shoppp-local-rules.md";
type Change = "修改" | "仅本地" | "仅模板";

function registeredDifferences(rules: string): Map<string, Change> {
  const registered = new Map<string, Change>([[rulesPath, "仅本地"]]);
  const documentRule = rules.match(/^- 模板文件保持.*$/m)?.[0];
  const sharedSection = rules.split(/^## 10\. [^\n]+$/m)[1]?.split(/^## /m)[0];
  if (!documentRule || !sharedSection?.includes("`src/pages/templates/`")) {
    throw new Error(`无法读取 ${rulesPath} 中的模板差异登记。`);
  }
  for (const [, file] of documentRule.matchAll(/`([^`/]+\.(?:md|yaml))`/g)) {
    registered.set(`docs/ai/${file}`, "修改");
  }
  for (const line of sharedSection.split("`src/pages/templates/`")[0]!.split("\n")) {
    const field = line.startsWith("| ") ? line.split("|")[1] : line.split("：")[0];
    if (!field || (!line.startsWith("| ") && !line.startsWith("- "))) continue;
    for (const [, file] of field.matchAll(/`([^`]+\.[a-z0-9]+)`/g)) {
      registered.set(`src/shared/${file}`, line.startsWith("| ") ? "修改" : "仅本地");
    }
  }
  return registered;
}

function gitFiles(dir: string, args: string[]): string[] {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
    .split("\0")
    .filter(Boolean);
}

export function checkAdminTemplateDrift(shopppRoot: string, source?: string) {
  const manifest: AdminTemplateManifest = JSON.parse(
    readFileSync(join(shopppRoot, "tools/admin-template-manifest.json"), "utf8"),
  );
  const { commit, label } = manifest.source;
  const template = resolve(source ?? join(shopppRoot, "..", label));
  if (!existsSync(template)) return { commit, template, differences: null };

  const tree = new Map<string, { hash: string; symlink: boolean }>();
  let entries: string[];
  try {
    entries = gitFiles(template, ["ls-tree", "-rz", commit, "--", ...scopes]);
  } catch {
    throw new Error(`无法在 ${template} 读取固定提交 ${commit}，请检查仓库与提交是否存在。`);
  }
  for (const entry of entries) {
    const tab = entry.indexOf("\t");
    const [mode, , hash] = entry.slice(0, tab).split(" ");
    tree.set(entry.slice(tab + 1), { hash: hash!, symlink: mode === "120000" });
  }

  const admin = join(shopppRoot, "apps/admin");
  const registered = registeredDifferences(readFileSync(join(admin, rulesPath), "utf8"));
  // Include new working files and honor the checkout's regular Git ignore rules.
  const local = gitFiles(admin, ["ls-files", "-co", "--exclude-standard", "-z", "--", ...scopes]);
  const differences: { file: string; change: Change; registered: boolean }[] = [];
  for (const file of [...new Set([...tree.keys(), ...local])].sort()) {
    const path = join(admin, file);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    const upstream = tree.get(file);
    if (!upstream && (!stat || stat.isDirectory())) continue;
    let change: Change;
    if (!stat || stat.isDirectory()) change = "仅模板";
    else if (!upstream) change = "仅本地";
    else {
      // hash-object applies the checkout's Git attributes (including text EOL normalization).
      const symlink = stat.isSymbolicLink();
      if (symlink === upstream.symlink && (symlink || stat.isFile())) {
        const hash = symlink
          ? execFileSync("git", ["-C", admin, "hash-object", "--stdin"], {
              input: readlinkSync(path, { encoding: "buffer" }),
              encoding: "utf8",
            })
          : execFileSync("git", ["-C", admin, "hash-object", "--", file], { encoding: "utf8" });
        if (hash.trim() === upstream.hash) continue;
      }
      change = "修改";
    }
    differences.push({ file, change, registered: registered.get(file) === change });
  }
  return { commit, template, differences };
}

if (import.meta.main) {
  const { commit, template, differences } = checkAdminTemplateDrift(
    resolve(import.meta.dir, ".."),
    process.argv[2],
  );
  if (!differences) {
    console.log(`跳过本地模板比对，未找到 ${template}。可传入模板仓库路径。`);
  } else {
    console.log(`固定模板 ${commit}。按路径及差异类型匹配登记，已登记路径的内容仍需核对。`);
    for (const { file, change, registered } of differences) {
      console.log(`${registered ? "已登记" : "未登记"}\t${change}\t${file}`);
    }
    const known = differences.filter((item) => item.registered).length;
    console.log(
      `共 ${differences.length} 项差异，已登记 ${known}，未登记 ${differences.length - known}。`,
    );
  }
}

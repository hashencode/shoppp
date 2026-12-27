import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = (
    await readD1Migrations(new URL("./migrations", import.meta.url).pathname)
  ).sort((left, right) => {
    const leftPrefix = Number.parseInt(left.name.split("_")[0] ?? "0", 10);
    const rightPrefix = Number.parseInt(right.name.split("_")[0] ?? "0", 10);
    return leftPrefix - rightPrefix || left.name.localeCompare(right.name);
  });

  return {
    plugins: [
      cloudflareTest({
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations },
        },
        wrangler: {
          configPath: "./wrangler.jsonc",
        },
      }),
    ],
    test: {
      include: ["test/**/*.test.ts"],
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

loadEnvFile(".env");

const testUrl = process.env.DATABASE_URL_TEST?.trim() ?? "";
if (!testUrl) {
  console.log("E2E skipped: DATABASE_URL_TEST is not set. E2E never uses DATABASE_URL.");
  process.exit(0);
}

const url = new URL(testUrl);
if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
  console.error("E2E only uses a local test database.");
  process.exit(1);
}
if (process.env.DATABASE_URL && testUrl === process.env.DATABASE_URL) {
  console.error("DATABASE_URL_TEST must not be the same as DATABASE_URL.");
  process.exit(1);
}

const env = { ...process.env, DATABASE_URL: testUrl, DATABASE_URL_TEST: testUrl };
const migrated = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env });
if (migrated.status !== 0) {
  process.exit(migrated.status ?? 1);
}
const seeded = spawnSync("npm", ["run", "db:seed"], { stdio: "inherit", env });
if (seeded.status !== 0) {
  process.exit(seeded.status ?? 1);
}

const result = spawnSync("npx", ["playwright", "test"], {
  stdio: "inherit",
  env,
});
process.exit(result.status ?? 1);

function loadEnvFile(file) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
        continue;
      }
      const index = trimmed.indexOf("=");
      const key = trimmed.slice(0, index);
      const value = trimmed.slice(index + 1).replace(/^"|"$/g, "");
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Missing .env is fine; the skip message covers an unset test URL.
  }
}

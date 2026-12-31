/**
 * Copy old correction reasons onto confirmed scores that have no saved note.
 *
 * Dry run by default. Pass --apply to write.
 * Never deletes a reason. Never overwrites a reason that is already on the score.
 * Safe to run twice.
 *
 *   npm run backfill-reasons
 *   npm run backfill-reasons -- --apply
 */

import { readFileSync } from "node:fs";

import { PrismaClient } from "@prisma/client";

import { parseBackfillArgs, planReasonBackfill } from "../src/server/lib/backfillReasons";
import { savedReason } from "../src/server/lib/scoreReasons";

loadEnvFile(".env");

async function main(): Promise<void> {
  const args = parseBackfillArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  const prisma = new PrismaClient();
  let wrote = 0;
  try {
    const [scores, audits] = await Promise.all([
      prisma.kpiScore.findMany({ select: { id: true, note: true } }),
      prisma.auditLog.findMany({
        where: { entityType: "KpiScore", action: "SCORE_CORRECTED" },
        select: { entityId: true, reason: true, createdAt: true },
      }),
    ]);
    const plan = planReasonBackfill(scores, audits);
    printPlan(args.apply, scores.length, plan);
    if (!args.apply) {
      console.log("Dry run. Nothing was written. Pass --apply to copy these reasons onto empty score notes.");
      return;
    }
    for (const row of plan.copy) {
      const current = await prisma.kpiScore.findUnique({
        where: { id: row.scoreId },
        select: { id: true, note: true },
      });
      if (!current || savedReason(current.note)) {
        continue;
      }
      await prisma.kpiScore.update({
        where: { id: current.id },
        data: { note: row.reason },
      });
      wrote += 1;
    }
    console.log(`Wrote ${wrote} score note${wrote === 1 ? "" : "s"}.`);
    console.log("A second run skips scores that already have a note.");
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Reason backfill failed.";
    console.error(message);
    console.error(args.apply ? `Apply failed after writing ${wrote} score note(s).` : "Nothing was written.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

function printPlan(
  apply: boolean,
  scoreCount: number,
  plan: ReturnType<typeof planReasonBackfill>,
): void {
  console.log(apply ? "Apply: copy old correction reasons onto empty score notes." : "Dry run: no writes.");
  console.log(`Confirmed scores checked: ${scoreCount}`);
  console.log(`Would copy: ${plan.copy.length}`);
  console.log(`Skipped, score already has a reason: ${plan.skippedHasNote}`);
  console.log(`Skipped, no earlier correction reason: ${plan.skippedNoCorrection}`);
}

function loadEnvFile(file: string): void {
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
    // Missing .env is reported later as DATABASE_URL is not set.
  }
}

void main();

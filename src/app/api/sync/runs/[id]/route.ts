import { unparse } from "papaparse";

import { requireUser } from "@/server/auth/currentUser";
import { AppError } from "@/server/lib/errors";
import { handle, ok } from "@/server/lib/response";
import { assertAdmin } from "@/server/policies/access";
import { getSyncRun } from "@/server/services/sheetSync/syncQueries";

type Context = { params: Promise<{ id: string }> };

export const GET = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  assertAdmin(actor);
  const { id } = await context.params;
  const run = await getSyncRun(id);
  if (!run) {
    throw new AppError("NOT_FOUND", "Sync run not found");
  }
  const format = new URL(request.url).searchParams.get("format");
  if (format === "csv") {
    const csv = unparse(
      run.issues.map((issue) => ({
        tab: issue.tab,
        rowNumber: issue.rowNumber ?? "",
        rowKey: issue.rowKey ?? "",
        code: issue.code,
        message: issue.message,
        severity: issue.severity,
      })),
    );
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="sync-${id}.csv"`,
      },
    });
  }
  return ok(run);
});

import { requireUser } from "@/server/auth/currentUser";
import { handle, ok } from "@/server/lib/response";
import { buildReport, toCsv, toXlsx } from "@/server/services/report.service";

type Context = { params: Promise<{ type: string }> };

export const GET = handle<Context>(async (request, context) => {
  const actor = await requireUser();
  const { type } = await context.params;
  const params = new URL(request.url).searchParams;
  const report = await buildReport(actor, type, {
    from: params.get("from") ? new Date(params.get("from") as string) : undefined,
    to: params.get("to") ? new Date(params.get("to") as string) : undefined,
    departmentId: params.get("departmentId") ?? undefined,
    managerId: params.get("managerId") ?? undefined,
    includeInactive: params.get("includeInactive") === "true",
  });
  const format = params.get("format") ?? "json";
  if (format === "csv") {
    return new Response(toCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${type}.csv"`,
      },
    });
  }
  if (format === "xlsx") {
    const buffer = await toXlsx(report);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${type}.xlsx"`,
      },
    });
  }
  return ok(report);
});

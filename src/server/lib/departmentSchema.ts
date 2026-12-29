import { Prisma } from "@prisma/client";

export function isMissingDepartmentArchiveColumn(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2022") {
    return false;
  }
  const column = typeof error.meta?.column === "string" ? error.meta.column : "";
  const message = error.message;
  return (
    column.includes("Department.status") ||
    column.includes("Department.archivedAt") ||
    message.includes("Department.status") ||
    message.includes("Department.archivedAt")
  );
}

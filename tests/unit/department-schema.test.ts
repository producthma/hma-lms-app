import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { isMissingDepartmentArchiveColumn } from "@/server/lib/departmentSchema";

describe("department archive schema", () => {
  it("recognises a database that has not received the department archive migration", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "The column `Department.status` does not exist in the current database.",
      { code: "P2022", clientVersion: "6.19.3", meta: { column: "Department.status" } },
    );
    expect(isMissingDepartmentArchiveColumn(error)).toBe(true);
  });

  it("does not treat other database errors as a missing archive column", () => {
    const error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "6.19.3",
    });
    expect(isMissingDepartmentArchiveColumn(error)).toBe(false);
    expect(isMissingDepartmentArchiveColumn(new Error("Department.status"))).toBe(false);
  });
});

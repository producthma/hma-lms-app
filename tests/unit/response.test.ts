import { describe, expect, it } from "vitest";
import { z } from "zod";

import { AppError } from "@/server/lib/errors";
import { fail, handle, ok } from "@/server/lib/response";

describe("response envelope", () => {
  it("returns data from ok() and the error envelope from fail()", async () => {
    const created = ok({ id: "user_1" }, 201);
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toEqual({ data: { id: "user_1" } });

    const paged = ok([{ id: "user_1" }], 200, {
      page: 1,
      pageSize: 25,
      total: 1,
    });
    await expect(paged.json()).resolves.toEqual({
      data: [{ id: "user_1" }],
      meta: { page: 1, pageSize: 25, total: 1 },
    });

    const rejected = fail("BUSINESS_RULE", "Already assigned", {
      code: "ASSIGNMENT_ALREADY_ACTIVE",
    });
    expect(rejected.status).toBe(422);
    await expect(rejected.json()).resolves.toEqual({
      error: {
        code: "BUSINESS_RULE",
        message: "Already assigned",
        details: { code: "ASSIGNMENT_ALREADY_ACTIVE" },
      },
    });
  });

  it("maps AppError and ZodError through handle() and hides unexpected errors", async () => {
    const missing = handle(() => {
      throw new AppError("NOT_FOUND", "User not found");
    });
    const missingResponse = await missing(
      new Request("http://localhost/api/users/1"),
      undefined,
    );
    expect(missingResponse.status).toBe(404);
    await expect(missingResponse.json()).resolves.toEqual({
      error: { code: "NOT_FOUND", message: "User not found" },
    });

    const invalid = handle(() => {
      z.object({ name: z.string() }).parse({});
      return ok(null);
    });
    const invalidResponse = await invalid(
      new Request("http://localhost/api/example"),
      undefined,
    );
    expect(invalidResponse.status).toBe(422);
    const invalidBody: unknown = await invalidResponse.json();
    expect(invalidBody).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: {
          fieldErrors: {
            name: ["Invalid input: expected string, received undefined"],
          },
        },
      },
    });

    const crashed = handle(() => {
      throw new Error("database password leaked");
    });
    const crashedResponse = await crashed(
      new Request("http://localhost/api/example"),
      undefined,
    );
    expect(crashedResponse.status).toBe(500);
    const crashedBody: unknown = await crashedResponse.json();
    expect(crashedBody).toEqual({
      error: { code: "INTERNAL", message: "Internal server error" },
    });
    expect(JSON.stringify(crashedBody)).not.toContain("password");
  });
});

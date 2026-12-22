import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { AppError, type ErrorCode, statusFor } from "@/server/lib/errors";

export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
};

export function ok<T>(data: T, status = 200, meta?: PageMeta): NextResponse {
  const body = meta === undefined ? { data } : { data, meta };
  return NextResponse.json(body, { status });
}

export function fail(
  code: ErrorCode,
  message: string,
  details?: unknown,
): NextResponse {
  const error =
    details === undefined ? { code, message } : { code, message, details };
  return NextResponse.json({ error }, { status: statusFor(code) });
}

export function handle<C>(
  handler: (request: Request, context: C) => Promise<Response> | Response,
): (request: Request, context: C) => Promise<Response> {
  return async (request, context) => {
    try {
      assertSameOrigin(request);
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) {
        return fail(error.code, error.message, error.details);
      }
      if (error instanceof ZodError) {
        return fail("VALIDATION_ERROR", "Validation failed", error.flatten());
      }
      console.error(error);
      return fail("INTERNAL", "Internal server error");
    }
  };
}

function assertSameOrigin(request: Request) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }
  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/cron/") || path.startsWith("/api/auth/")) {
    return;
  }
  const origin = request.headers.get("origin");
  if (!origin) {
    return;
  }
  const allowed = [process.env.APP_BASE_URL, process.env.NEXTAUTH_URL]
    .filter((value): value is string => Boolean(value))
    .map((value) => new URL(value).origin);
  if (allowed.length > 0 && !allowed.includes(origin)) {
    throw new AppError("FORBIDDEN", "This request did not come from the app");
  }
}

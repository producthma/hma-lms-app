import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { Role } from "@prisma/client";

import { homeFor } from "@/server/auth/home";
import { routeDecision } from "@/server/auth/routeAccess";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  const role = isRole(token?.role) ? token.role : null;
  const decision = routeDecision({ pathname, role });

  if (decision === "allow") {
    return NextResponse.next();
  }
  if (decision === "unauthenticated") {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in required" } },
      { status: 401 },
    );
  }
  if (decision === "forbidden") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "You cannot open this page" } },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL(role === "ADMIN" ? homeFor(role) : "/dashboard", request.url));
  }

  const login = new URL("/login", request.url);
  if (pathname.startsWith("/") && !pathname.startsWith("//")) {
    login.searchParams.set("callbackUrl", pathname);
  }
  return NextResponse.redirect(login);
}

function isRole(value: unknown): value is Role {
  return value === "EMPLOYEE" || value === "MANAGER" || value === "ADMIN";
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|hma-logo.png|hma-cross.png|icon.png|apple-icon.png).*)"],
};

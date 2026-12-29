import type { Role } from "@prisma/client";

import { isEmployeeOnlyPath } from "@/server/auth/home";

export type RouteDecision = "allow" | "login" | "forbidden" | "unauthenticated";

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/hma-logo.png",
  "/hma-cross.png",
  "/icon.png",
  "/apple-icon.png",
]);

export function routeDecision(input: {
  pathname: string;
  role: Role | null;
}): RouteDecision {
  const { pathname, role } = input;
  if (isPublicPath(pathname)) {
    return "allow";
  }

  if (!role) {
    return pathname.startsWith("/api/") ? "unauthenticated" : "login";
  }

  if (isAdminPath(pathname) && role !== "ADMIN") {
    return "forbidden";
  }

  if (isManagerPath(pathname) && role !== "MANAGER") {
    return "forbidden";
  }

  if (role === "ADMIN" && isEmployeeOnlyPath(pathname)) {
    return "forbidden";
  }

  return "allow";
}

function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/cron/") ||
    pathname === "/api/health"
  );
}

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isManagerPath(pathname: string): boolean {
  return pathname === "/manager" || pathname.startsWith("/manager/");
}

import type { Role } from "@prisma/client";

export function homeFor(role: Role): string {
  if (role === "ADMIN") {
    return "/admin";
  }
  if (role === "MANAGER") {
    return "/manager";
  }
  return "/dashboard";
}

export function isEmployeeOnlyPath(pathname: string): boolean {
  return (
    pathname === "/dashboard" ||
    pathname === "/kpis" ||
    pathname.startsWith("/kpis/") ||
    pathname === "/training" ||
    pathname.startsWith("/training/") ||
    pathname === "/library" ||
    pathname.startsWith("/library/") ||
    pathname === "/assessments" ||
    pathname.startsWith("/assessments/") ||
    pathname === "/manager" ||
    pathname.startsWith("/manager/")
  );
}

export function landingPath(role: Role, callbackUrl?: string | null): string {
  const home = homeFor(role);
  if (!callbackUrl || !callbackUrl.startsWith("/") || callbackUrl.startsWith("//") || callbackUrl === "/login") {
    return home;
  }
  const pathname = callbackUrl.split("?")[0] ?? callbackUrl;
  if (role === "ADMIN" && isEmployeeOnlyPath(pathname)) {
    return home;
  }
  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && role !== "ADMIN") {
    return home;
  }
  if ((pathname === "/manager" || pathname.startsWith("/manager/")) && role !== "MANAGER") {
    return home;
  }
  return callbackUrl;
}

import type { Role } from "@prisma/client";

export type NavItem = { href: string; label: string };

export const employeeLinks: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/kpis", label: "My KPIs" },
  { href: "/training", label: "My Training" },
  { href: "/library", label: "Library" },
  { href: "/notifications", label: "Notifications" },
];

export const managerLinks: NavItem[] = [
  { href: "/manager", label: "Team Dashboard" },
  { href: "/manager/team", label: "Team" },
  { href: "/manager/kpis", label: "KPIs" },
  { href: "/manager/results", label: "Results" },
  { href: "/manager/assignments", label: "Assignments" },
  { href: "/manager/reviews", label: "Reviews" },
];

export const adminLinks: NavItem[] = [
  { href: "/admin", label: "Org Dashboard" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/departments", label: "Departments" },
  { href: "/admin/kpis", label: "KPIs" },
  { href: "/admin/results", label: "Results" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/assignments", label: "Assignments" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/sync", label: "Sync" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit-log", label: "Audit Log" },
  { href: "/notifications", label: "Notifications" },
];

export function navFor(role: Role): NavItem[] {
  if (role === "ADMIN") {
    return [...adminLinks];
  }
  const links = [...employeeLinks];
  if (role === "MANAGER") {
    links.push(...managerLinks);
  }
  return links;
}

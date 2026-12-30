import type { Role } from "@prisma/client";

export type NavItem = { href: string; label: string; group: string };

export const employeeLinks: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", group: "Learning" },
  { href: "/kpis", label: "My KPIs", group: "Learning" },
  { href: "/training", label: "My Training", group: "Learning" },
  { href: "/library", label: "Library", group: "Learning" },
  { href: "/notifications", label: "Notifications", group: "Account" },
];

export const managerLinks: NavItem[] = [
  { href: "/manager", label: "Team Dashboard", group: "Team" },
  { href: "/manager/team", label: "Team", group: "Team" },
  { href: "/manager/kpis", label: "KPIs", group: "Team" },
  { href: "/manager/results", label: "Results", group: "Team" },
  { href: "/manager/courses", label: "Courses", group: "Team" },
  { href: "/manager/assignments", label: "Assignments", group: "Team" },
  { href: "/manager/reviews", label: "Reviews", group: "Team" },
];

export const adminLinks: NavItem[] = [
  { href: "/admin", label: "Org Dashboard", group: "Organisation" },
  { href: "/admin/users", label: "Users", group: "People" },
  { href: "/admin/departments", label: "Departments", group: "People" },
  { href: "/admin/kpis", label: "KPIs", group: "Learning" },
  { href: "/admin/results", label: "Results", group: "Learning" },
  { href: "/admin/courses", label: "Courses", group: "Learning" },
  { href: "/admin/assignments", label: "Assignments", group: "Learning" },
  { href: "/admin/reviews", label: "Reviews", group: "Learning" },
  { href: "/admin/reports", label: "Reports", group: "Operations" },
  { href: "/admin/settings", label: "Settings", group: "Operations" },
  { href: "/admin/audit-log", label: "Audit Log", group: "Operations" },
  { href: "/notifications", label: "Notifications", group: "Account" },
];

export function navFor(role: Role): NavItem[] {
  if (role === "ADMIN") {
    return [...adminLinks];
  }
  if (role === "MANAGER") {
    const learning = employeeLinks.filter((link) => link.group !== "Account");
    const account = employeeLinks.filter((link) => link.group === "Account");
    return [...learning, ...managerLinks, ...account];
  }
  return [...employeeLinks];
}

export function groupedNav(links: NavItem[]): { group: string; items: NavItem[] }[] {
  const groups: { group: string; items: NavItem[] }[] = [];
  for (const link of links) {
    const existing = groups.find((item) => item.group === link.group);
    if (existing) {
      existing.items.push(link);
    } else {
      groups.push({ group: link.group, items: [link] });
    }
  }
  return groups;
}

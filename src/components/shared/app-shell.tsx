"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { signOut } from "next-auth/react";
import { Bell, LogOut, Menu } from "lucide-react";
import type { Role } from "@prisma/client";

import { ReleaseChrome, VersionFooter } from "@/components/shared/release-chrome";
import { uiTokens } from "@/lib/ui-tokens";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type NavItem = { href: string; label: string };

const everyone: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/kpis", label: "My KPIs" },
  { href: "/training", label: "My Training" },
  { href: "/library", label: "Library" },
  { href: "/notifications", label: "Notifications" },
];

const managerLinks: NavItem[] = [
  { href: "/manager", label: "Team Dashboard" },
  { href: "/manager/team", label: "Team" },
  { href: "/manager/kpis", label: "KPIs" },
  { href: "/manager/assignments", label: "Assignments" },
  { href: "/manager/reviews", label: "Reviews" },
];

const adminLinks: NavItem[] = [
  { href: "/admin", label: "Org Dashboard" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/departments", label: "Departments" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/sync", label: "Sync" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit-log", label: "Audit Log" },
];

export function AppShell({
  children,
  user,
  unread,
  version,
  staging,
  maintenanceMessage,
  showWhatsNew,
  notes,
}: {
  children: ReactNode;
  user: { name: string; email: string; role: Role; emailNotifications: boolean };
  unread: number;
  version: string;
  staging: boolean;
  maintenanceMessage: string;
  showWhatsNew: boolean;
  notes: string[];
}) {
  const links = navFor(user.role);
  return (
    <div className="flex min-h-screen flex-col">
      <a className="sr-only focus:not-sr-only focus:absolute focus:p-2" href="#main">Skip to content</a>
      <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:block">
        <p className="mb-4 text-sm font-semibold">KPI Training</p>
        <NavLinks links={links} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <ReleaseChrome
          version={version}
          staging={staging}
          maintenanceMessage={maintenanceMessage}
          showWhatsNew={showWhatsNew}
          notes={notes}
        />
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3">
          <div className="flex items-center gap-2">
            <MobileNav links={links} />
            <p className="text-sm font-medium">KPI-Linked Training</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/notifications"
              className={`inline-flex min-h-11 items-center gap-1 md:min-h-8 ${uiTokens.navLink} hover:bg-muted`}
              aria-label={`Notifications, ${unread} unread`}
            >
              <Bell className="size-4" />
              <span>{unread}</span>
            </Link>
            <ProfileDialog user={user} />
            <ChangePasswordDialog />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          </div>
        </header>
        <main id="main" className="flex-1 p-4 md:p-6">{children}</main>
        <VersionFooter version={version} />
      </div>
      </div>
    </div>
  );
}

function navFor(role: Role): NavItem[] {
  const links = [...everyone];
  if (role === "MANAGER" || role === "ADMIN") {
    links.push(...managerLinks);
  }
  if (role === "ADMIN") {
    links.push(...adminLinks);
  }
  return links;
}

function NavLinks({ links }: { links: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex flex-col gap-1">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`${uiTokens.navLink} ${active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "hover:bg-muted"}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileNav({ links }: { links: NavItem[] }) {
  return (
    <Sheet>
      <SheetTrigger
        className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Navigation</SheetTitle>
        </SheetHeader>
        <NavLinks links={links} />
      </SheetContent>
    </Sheet>
  );
}

function ProfileDialog({
  user,
}: {
  user: { name: string; email: string; emailNotifications: boolean };
}) {
  const [name, setName] = useState(user.name);
  const [emailNotifications, setEmailNotifications] = useState(
    user.emailNotifications,
  );
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const response = await fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, emailNotifications }),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      setMessage(errorMessage(body) ?? "Could not save your profile");
      return;
    }
    setMessage("Saved");
  }

  return (
    <Dialog>
      <DialogTrigger
        className={`inline-flex min-h-11 items-center md:min-h-8 ${uiTokens.navLink} hover:bg-muted`}
        aria-label="Profile"
      >
        {user.name}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Profile</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={onSubmit}>
          <div className="space-y-1">
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <p className="text-sm text-muted-foreground">{user.email}</p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(event) => setEmailNotifications(event.target.checked)}
            />
            Email me about scores, deadline changes, reminders, and results
          </label>
          {message ? <p role="status">{message}</p> : null}
          <Button type="submit">Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChangePasswordDialog() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const response = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      setMessage(errorMessage(body) ?? "Could not change your password");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setMessage("Password changed");
  }

  return (
    <Dialog>
      <DialogTrigger className={`inline-flex min-h-11 items-center md:min-h-8 ${uiTokens.navLink} hover:bg-muted`}>
        Change password
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={onSubmit}>
          <div className="space-y-1">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </div>
          {message ? <p role="status">{message}</p> : null}
          <Button type="submit">Update password</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function errorMessage(body: unknown): string | null {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }
  return null;
}

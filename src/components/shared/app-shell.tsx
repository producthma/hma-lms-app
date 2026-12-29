"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { signOut } from "next-auth/react";
import {
  Bell,
  BookOpen,
  Building2,
  ClipboardList,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Target,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Role } from "@prisma/client";

import { ReleaseChrome, VersionFooter } from "@/components/shared/release-chrome";
import { groupedNav, navFor, type NavItem } from "@/lib/nav";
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

const icons: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/kpis": Target,
  "/training": GraduationCap,
  "/library": BookOpen,
  "/notifications": Bell,
  "/manager": LayoutDashboard,
  "/manager/team": Users,
  "/manager/kpis": Target,
  "/manager/results": FileBarChart,
  "/manager/assignments": ClipboardList,
  "/manager/reviews": Shield,
  "/admin": LayoutDashboard,
  "/admin/users": Users,
  "/admin/departments": Building2,
  "/admin/kpis": Target,
  "/admin/results": FileBarChart,
  "/admin/courses": BookOpen,
  "/admin/assignments": ClipboardList,
  "/admin/reviews": Shield,
  "/admin/reports": FileBarChart,
  "/admin/settings": Settings,
  "/admin/audit-log": ClipboardList,
};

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
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:sticky md:top-0 md:flex md:h-screen">
        <BrandMark />
        <div className="mt-6 flex-1 overflow-y-auto">
          <NavLinks links={links} />
        </div>
        <UserChip user={user} />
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
            <MobileNav links={links} user={user} />
            <p className="text-sm font-medium md:hidden">HMA Training</p>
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
        <main id="main" className="flex-1 p-4 md:p-8">{children}</main>
        <VersionFooter version={version} />
      </div>
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <Link href="/" className="inline-flex rounded-2xl bg-white p-2 focus-visible:ring-3 focus-visible:ring-ring/50">
      <Image src="/hma-logo.png" alt="HMA" width={156} height={69} className="h-10 w-auto" priority />
    </Link>
  );
}

function NavLinks({ links }: { links: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex flex-col gap-4">
      {groupedNav(links).map((group) => (
        <div key={group.group} className="space-y-1">
          <p className="px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{group.group}</p>
          {group.items.map((link) => {
            const active = pathname === link.href;
            const Icon = icons[link.href] ?? LayoutDashboard;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 ${uiTokens.navLink} ${active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "hover:bg-muted"}`}
              >
                <Icon className={`size-4 ${active ? "text-primary" : "text-muted-foreground"}`} />
                {link.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function UserChip({
  user,
}: {
  user: { name: string; email: string; role: Role };
}) {
  return (
    <div className="mt-4 rounded-[18px] border border-border bg-tint p-3">
      <p className="truncate text-sm font-medium">{user.name}</p>
      <p className="truncate text-xs text-muted-foreground">{user.role.toLowerCase()}</p>
    </div>
  );
}

function MobileNav({
  links,
  user,
}: {
  links: NavItem[];
  user: { name: string; email: string; role: Role };
}) {
  return (
    <Sheet>
      <SheetTrigger
        className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Navigation</SheetTitle>
        </SheetHeader>
        <div className="px-2">
          <BrandMark />
        </div>
        <NavLinks links={links} />
        <UserChip user={user} />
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

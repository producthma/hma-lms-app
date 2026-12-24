import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/shared/auth-card";
import { uiTokens } from "@/lib/ui-tokens";
import { getCurrentActor } from "@/server/auth/currentUser";
import { homeFor } from "@/server/auth/home";

import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const actor = await getCurrentActor();
  if (actor) {
    redirect(homeFor(actor.role));
  }
  const params = await searchParams;
  const callbackUrl =
    params.callbackUrl &&
    params.callbackUrl.startsWith("/") &&
    !params.callbackUrl.startsWith("//")
      ? params.callbackUrl
      : "";

  return (
    <AuthCard title="Sign in" description="KPI-Linked Training & Performance Tool">
      <LoginForm callbackUrl={callbackUrl} />
      <Link href="/forgot-password" className={`inline-flex min-h-11 items-center text-sm md:min-h-8 ${uiTokens.link}`}>
        Forgot password
      </Link>
    </AuthCard>
  );
}

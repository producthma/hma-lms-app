import Link from "next/link";
import { redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentActor } from "@/server/auth/currentUser";

import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const actor = await getCurrentActor();
  if (actor) {
    redirect("/dashboard");
  }
  const params = await searchParams;
  const callbackUrl =
    params.callbackUrl &&
    params.callbackUrl.startsWith("/") &&
    !params.callbackUrl.startsWith("//")
      ? params.callbackUrl
      : "/dashboard";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          KPI-Linked Training & Performance Tool
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <LoginForm callbackUrl={callbackUrl} />
        <Link href="/forgot-password" className="text-sm underline">
          Forgot password
        </Link>
      </CardContent>
    </Card>
  );
}

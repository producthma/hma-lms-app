import { Suspense } from "react";

import { RouteLoading } from "@/components/shared/route-loading";

import { ResetPasswordForm } from "./reset-password-form";

export const instant = false;

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<RouteLoading variant="auth" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

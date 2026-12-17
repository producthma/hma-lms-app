import { Suspense } from "react";

import { ResetPasswordForm } from "./reset-password-form";

export const instant = false;

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<p>Loading reset form…</p>}>
      <ResetPasswordForm />
    </Suspense>
  );
}

import Image from "next/image";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const staging = process.env.APP_ENV === "staging";
  return (
    <div className="flex min-h-full flex-1 flex-col">
      {staging ? (
        <p className="bg-amber-100 px-4 py-2 text-sm" role="status">
          STAGING
        </p>
      ) : null}
      <div className="grid flex-1 md:grid-cols-2">
        <aside className="relative hidden overflow-hidden bg-primary px-10 py-12 text-primary-foreground md:flex md:flex-col md:justify-between">
          <div className="banner-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="relative inline-flex w-fit rounded-2xl bg-white p-3">
            <Image src="/hma-logo.png" alt="HMA" width={220} height={97} className="h-14 w-auto" priority />
          </div>
          <div className="relative space-y-3">
            <p className="font-heading text-4xl font-semibold">Prescribed For Doctors</p>
            <p className="max-w-sm text-sm text-tint">HMA Training</p>
          </div>
        </aside>
        <div className="flex items-center justify-center bg-background px-4 py-12">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-2 md:hidden">
              <div className="inline-flex rounded-2xl bg-white p-2">
                <Image src="/hma-logo.png" alt="HMA" width={156} height={69} className="h-10 w-auto" priority />
              </div>
              <p className="font-heading text-2xl font-semibold text-primary">Prescribed For Doctors</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

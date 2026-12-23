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
      <div className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}

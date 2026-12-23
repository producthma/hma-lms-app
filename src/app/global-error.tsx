"use client";

import { RouteError } from "@/components/shared/route-error";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-full bg-background p-6 text-foreground">
        <RouteError title="Something went wrong" message="The app could not be loaded." reset={reset} />
      </body>
    </html>
  );
}

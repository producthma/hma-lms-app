"use client";

import { Button } from "@/components/ui/button";

export default function UsersError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Users</h1>
      <p role="alert">Could not load users.</p>
      <Button type="button" onClick={() => reset()}>
        Try again
      </Button>
    </section>
  );
}

import type { ReactNode } from "react";

export function Banner({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[20px] bg-primary px-5 py-6 text-primary-foreground shadow-[0_10px_28px_rgba(3,46,47,0.16)] md:px-7">
      <div className="banner-dots pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl space-y-2">
          {eyebrow ? <p className="text-sm text-tint-strong">{eyebrow}</p> : null}
          <p className="font-heading text-3xl font-semibold tracking-normal">{title}</p>
          {description ? <div className="text-sm text-tint">{description}</div> : null}
          {actions ? <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div> : null}
        </div>
        {children ? <div className="relative">{children}</div> : null}
      </div>
    </section>
  );
}

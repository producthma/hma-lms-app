import type { LucideIcon } from "lucide-react";

export function IconTile({
  icon: Icon,
  label,
  tone = "leaf",
}: {
  icon: LucideIcon;
  label?: string;
  tone?: "leaf" | "deep" | "cream";
}) {
  const tones = {
    leaf: "bg-leaf text-primary",
    deep: "bg-primary text-primary-foreground",
    cream: "bg-cream text-primary",
  };
  return (
    <span
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    >
      <Icon className="size-5" />
    </span>
  );
}

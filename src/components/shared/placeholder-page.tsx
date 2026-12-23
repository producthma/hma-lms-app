import { PageHeader } from "@/components/shared/page-header";
import { uiTokens } from "@/lib/ui-tokens";

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className={uiTokens.page}>
      <PageHeader title={title} description="This screen arrives in a later phase." />
    </section>
  );
}

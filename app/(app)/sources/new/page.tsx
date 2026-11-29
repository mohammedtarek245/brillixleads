import { SourceForm } from "@/components/sources/source-form";
import { LinkButton, PageHeader } from "@/components/ui";

export default function NewSourcePage() {
  return (
    <>
      <PageHeader
        title="New data source"
        subtitle="Pick the filters, press Test to see the first 10 records, then Scrape to queue the full run."
        actions={<LinkButton href="/sources">Cancel</LinkButton>}
      />
      <SourceForm />
    </>
  );
}

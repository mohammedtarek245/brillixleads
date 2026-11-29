import { CsvMapper } from "@/components/sources/csv-mapper";
import { LinkButton, PageHeader } from "@/components/ui";

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Upload CSV"
        subtitle="A CSV upload is a data source like NPI. Map the columns once and the rows enter the same pipeline: raw record, then lead, then enrichment and scoring."
        actions={<LinkButton href="/sources">Cancel</LinkButton>}
      />
      <CsvMapper />
    </>
  );
}

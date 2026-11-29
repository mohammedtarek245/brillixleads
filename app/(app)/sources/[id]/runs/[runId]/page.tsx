import Link from "next/link";
import { notFound } from "next/navigation";
import { RunProgress } from "@/components/sources/run-progress";
import { PageHeader } from "@/components/ui";
import { getRun, getSource } from "@/lib/data";

export default async function RunPage({
  params,
}: {
  params: Promise<{ id: string; runId: string }>;
}) {
  const { id, runId } = await params;
  const [run, source] = await Promise.all([getRun(runId), getSource(id)]);
  if (!run) notFound();

  return (
    <>
      <div className="mb-3">
        <Link
          href={`/sources/${id}`}
          className="inline-flex items-center gap-1.5 text-[12px] text-ink-50 hover:text-ink"
        >
          <svg
            viewBox="0 0 10 10"
            className="h-2.5 w-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M6 1L2 5l4 4" />
          </svg>
          {source?.name ?? "Back to source"}
        </Link>
      </div>

      <PageHeader
        title="Scrape run"
        subtitle={`Run ${run.id} · ${run.sourceName}`}
      />

      <RunProgress run={run} />
    </>
  );
}

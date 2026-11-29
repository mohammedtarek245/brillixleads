import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center">
      <span className="eyebrow">404</span>
      <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">
        Nothing here
      </h1>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink-50">
        That lead, source or run does not exist. It may have been merged into
        another lead on its NPI number.
      </p>
      <div className="mt-4 flex gap-2">
        <LinkButton href="/" tone="primary">
          Dashboard
        </LinkButton>
        <LinkButton href="/leads">Leads</LinkButton>
      </div>
    </div>
  );
}

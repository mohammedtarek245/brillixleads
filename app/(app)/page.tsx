import {
  DueToday,
  GoingCold,
  GradeSplit,
  RecentRuns,
  TavilyQuota,
  WarmthFunnel,
} from "@/components/dashboard";
import { LinkButton, PageHeader, StatTile } from "@/components/ui";
import { getDashboard } from "@/lib/data";
import { todayIso } from "@/lib/format";

export default async function DashboardPage() {
  const summary = await getDashboard();
  const today = todayIso();

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Where the list stands this morning: what is due, what is going cold, and what the last scrape brought in."
        actions={
          <>
            <LinkButton href="/leads?grade=A">Work the A list</LinkButton>
            <LinkButton href="/sources/new" tone="primary">
              New data source
            </LinkButton>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Total leads"
          value={summary.totals.leads.toLocaleString()}
          note="excludes disqualified and opted out"
          href="/leads"
        />
        <StatTile
          label="A-grade leads"
          value={summary.totals.gradeA}
          note="contact this week"
          href="/leads?grade=A"
        />
        <StatTile
          label="Engaged or warmer"
          value={summary.totals.engagedOrWarmer}
          note="someone replied"
          href="/leads?warmth=engaged,warm,hot"
        />
        <StatTile
          label="Meetings this month"
          value={summary.totals.meetingsThisMonth}
          note="booked from outreach"
          href="/leads?warmth=hot"
        />
      </div>

      <div className="mt-3 grid items-start gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <WarmthFunnel funnel={summary.funnel} />
          <GradeSplit grades={summary.grades} />
          <DueToday leads={summary.dueToday} today={today} />
        </div>
        <div className="space-y-3">
          <TavilyQuota tavily={summary.tavily} />
          <GoingCold leads={summary.goingCold} today={today} />
          <RecentRuns runs={summary.recentRuns} />
        </div>
      </div>
    </>
  );
}

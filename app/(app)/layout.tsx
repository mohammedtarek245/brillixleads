import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/auth";
import { getDashboard, listSources } from "@/lib/data";

/**
 * Every screen reads the live database, so nothing is prerendered at build
 * time. Without this the build would need a reachable database to produce
 * static HTML, and a CRM would serve yesterday's counts from the route cache.
 */
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Middleware has already rejected a missing or forged cookie; this turns
  // the session into a user, and catches one deleted since they signed in.
  const user = await requireUser();

  const [summary, sources] = await Promise.all([getDashboard(), listSources()]);

  return (
    <div className="flex min-h-dvh">
      <Sidebar
        counts={{
          leads: summary.totals.leads,
          due: summary.dueToday.length,
          sources: sources.length,
        }}
        user={{ username: user.username, role: user.role }}
      />
      <main className="min-w-0 flex-1 px-7 py-7 2xl:px-10">
        <div className="mx-auto max-w-[1360px]">
          {user.mustChangePassword && <DefaultPasswordBanner />}
          {children}
        </div>
      </main>
    </div>
  );
}

/** Shown until the seeded password is replaced. Deliberately hard to ignore:
 *  a public URL with admin/admin on it is the whole lead list, gone. */
function DefaultPasswordBanner() {
  return (
    <div className="mb-5 rounded-md border border-bad/30 bg-bad-wash px-4 py-3">
      <p className="text-[13px] font-medium text-bad">
        This account still uses the seeded password.
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-ink-70">
        Anyone who finds this URL can sign in and read every lead. Set{" "}
        <code className="rounded-sm bg-surface px-1 py-0.5 text-[11px]">
          SEED_ADMIN_PASSWORD
        </code>{" "}
        to something of your own and re-run{" "}
        <code className="rounded-sm bg-surface px-1 py-0.5 text-[11px]">
          npm run db:seed:user
        </code>
        .
      </p>
    </div>
  );
}

import { redirect } from "next/navigation";
import { currentSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in · Brillix Leads" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (await currentSession()) redirect("/");

  const params = await searchParams;
  const raw = params.next;
  const next = typeof raw === "string" && raw.startsWith("/") ? raw : "/";

  return (
    <div className="flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="w-full max-w-[340px]">
        <div className="mb-7 flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-accent" aria-hidden />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            Brillix
          </span>
          <span className="text-[15px] tracking-[-0.02em] text-ink-30">
            Leads
          </span>
        </div>

        <h1 className="text-[20px] font-semibold tracking-[-0.02em]">
          Sign in
        </h1>
        <p className="mt-1 mb-5 text-[12px] leading-relaxed text-ink-50">
          One workspace, one lead list. Sessions last seven days.
        </p>

        <div className="panel p-4">
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}

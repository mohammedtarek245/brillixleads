"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, type LoginState } from "./actions";
import { Button, cn, inputClass } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState<LoginState, FormData>(loginAction, {
    error: null,
  });

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-medium">Username</span>
        <input
          name="username"
          autoComplete="username"
          autoFocus
          required
          className={cn(inputClass, "w-full")}
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-medium">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={cn(inputClass, "w-full")}
        />
      </label>

      {state.error && (
        <p
          role="alert"
          className="rounded-md border border-bad/30 bg-bad-wash px-3 py-2 text-[12px] text-bad"
        >
          {state.error}
        </p>
      )}

      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      tone="primary"
      disabled={pending}
      className="mt-1 w-full"
    >
      {pending ? "Signing in…" : "Sign in"}
    </Button>
  );
}

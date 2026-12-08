import { Suspense } from "react";

import { signIn } from "@/auth";

type Props = { searchParams: Promise<{ error?: string; callbackUrl?: string }> };

export default function SignInPage({ searchParams }: Props) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 rounded-xl border border-neutral-200 p-8 dark:border-neutral-800">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">Job Tracker</h1>
          <p className="text-sm text-neutral-500">
            Private. Sign in with the owner&apos;s Google account.
          </p>
        </div>
        <Suspense>
          <SignInForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function SignInForm({ searchParams }: Props) {
  const { error, callbackUrl } = await searchParams;
  const redirectTo =
    callbackUrl?.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : "/";
  return (
    <form
      className="space-y-3"
      action={async () => {
        "use server";
        await signIn("google", { redirectTo });
      }}
    >
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error === "AccessDenied" ? "That account isn't allowed." : "Sign-in failed. Try again."}
        </p>
      )}
      <button
        type="submit"
        className="w-full rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900"
      >
        Sign in with Google
      </button>
    </form>
  );
}

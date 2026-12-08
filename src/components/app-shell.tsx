import Link from "next/link";

import { signOut } from "@/auth";
import { RefreshOnFocus } from "@/components/refresh-on-focus";

const NAV = [
  { href: "/", label: "Board" },
  { href: "/table", label: "Table" },
  { href: "/jobs/new", label: "Add job" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <RefreshOnFocus />
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/90">
        <div className="mx-auto flex h-12 max-w-[1600px] items-center gap-6 px-4">
          <Link href="/" className="text-sm font-semibold tracking-tight">
            Job Tracker
          </Link>
          <nav
            aria-label="Main"
            className="flex items-center gap-4 text-sm text-neutral-600 dark:text-neutral-400"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:text-neutral-950 dark:hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <form
            className="ml-auto"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/sign-in" });
            }}
          >
            <button
              type="submit"
              className="text-sm text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

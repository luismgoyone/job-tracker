"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the Sheet when you come back to the tab, so hand edits in Google Sheets show up. */
export function RefreshOnFocus() {
  const router = useRouter();
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);
  return null;
}

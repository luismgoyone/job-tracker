const TRACKING = new Set(["ref", "refid", "trackingid", "fbclid", "gclid", "trk", "trkinfo"]);

/**
 * One URL per posting, so the same job pasted twice (with tracking params, a trailing slash,
 * or as a LinkedIn search link) is recognised as a duplicate.
 */
export function canonicalUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return trimmed;
  }
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();

  if (url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com")) {
    const id =
      url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1] ??
      url.searchParams.get("currentJobId");
    if (id && /^\d+$/.test(id)) return `https://www.linkedin.com/jobs/view/${id}`;
  }

  for (const key of [...url.searchParams.keys()]) {
    const k = key.toLowerCase();
    if (k.startsWith("utm_") || TRACKING.has(k)) url.searchParams.delete(key);
  }
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}

const TRACKING = new Set(["ref", "refid", "trackingid", "fbclid", "gclid", "trk", "trkinfo"]);

const isHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * One URL per posting, so the same job pasted twice (tracking params, www/http, a trailing
 * slash, a different param order, or a job board's search link) is recognised as a duplicate.
 */
export function canonicalUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return trimmed;
  url.protocol = "https:";
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  const host = url.hostname;

  if (isHost(host, "linkedin.com")) {
    const id =
      url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1] ??
      url.searchParams.get("currentJobId");
    if (id && /^\d+$/.test(id)) return `https://www.linkedin.com/jobs/view/${id}`;
  }

  url.hostname = host.replace(/^www\./, "");

  if (isHost(host, "indeed.com")) {
    const key = url.searchParams.get("jk") ?? url.searchParams.get("vjk");
    if (key) return `https://${url.hostname}/viewjob?jk=${encodeURIComponent(key)}`;
  }

  if (isHost(host, "jobstreet.com")) url.search = "";

  for (const key of [...url.searchParams.keys()]) {
    const k = key.toLowerCase();
    if (k.startsWith("utm_") || TRACKING.has(k)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}

import { describe, expect, test } from "vitest";

import { canonicalUrl } from "@/lib/jobs/url";

describe("canonicalUrl", () => {
  test("LinkedIn view links with and without tracking match", () => {
    const canonical = "https://www.linkedin.com/jobs/view/4012345678";
    expect(
      canonicalUrl("https://www.linkedin.com/jobs/view/4012345678/?refId=abc&trackingId=x"),
    ).toBe(canonical);
    expect(canonicalUrl("https://linkedin.com/jobs/view/4012345678")).toBe(canonical);
  });

  test("a LinkedIn search link with currentJobId becomes the job's view link", () => {
    expect(
      canonicalUrl("https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=react"),
    ).toBe("https://www.linkedin.com/jobs/view/4012345678");
  });

  test("strips tracking params, hash and trailing slash; lowercases host", () => {
    expect(
      canonicalUrl(
        "https://Jobs.Example.COM/careers/123/?utm_source=x&utm_medium=y&ref=z&fbclid=1&gclid=2#apply",
      ),
    ).toBe("https://jobs.example.com/careers/123");
  });

  test("keeps params that identify the job", () => {
    expect(canonicalUrl("https://ph.indeed.com/viewjob?jk=abc123&utm_source=x")).toBe(
      "https://ph.indeed.com/viewjob?jk=abc123",
    );
  });

  test("returns non-URLs trimmed and unchanged", () => {
    expect(canonicalUrl("  not a url ")).toBe("not a url");
  });
});

describe("canonicalUrl — job boards", () => {
  test("Indeed keeps only the job key, whatever else is in the link", () => {
    const canonical = "https://ph.indeed.com/viewjob?jk=abc123";
    expect(canonicalUrl("https://ph.indeed.com/viewjob?jk=abc123&from=serp&tk=1x")).toBe(canonical);
    expect(canonicalUrl("https://ph.indeed.com/jobs?q=react&vjk=abc123")).toBe(canonical);
  });

  test("JobStreet ignores the query string", () => {
    expect(canonicalUrl("https://ph.jobstreet.com/job/81234567?type=standout&ref=search")).toBe(
      "https://ph.jobstreet.com/job/81234567",
    );
  });

  test("www, http and parameter order don't make a different job", () => {
    expect(canonicalUrl("http://www.example.com/jobs/1?b=2&a=1")).toBe(
      canonicalUrl("https://example.com/jobs/1?a=1&b=2"),
    );
  });
});

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { isAllowedEmail } from "@/lib/allowed-email";

describe("isAllowedEmail", () => {
  beforeEach(() => vi.stubEnv("ALLOWED_EMAIL", "luismichaelgoyone@gmail.com"));
  afterEach(() => vi.unstubAllEnvs());

  test("accepts the allowed, verified email", () => {
    expect(isAllowedEmail("luismichaelgoyone@gmail.com", true)).toBe(true);
  });

  test("ignores letter case", () => {
    expect(isAllowedEmail("LuisMichaelGoyone@Gmail.com", true)).toBe(true);
  });

  test("refuses an unverified email", () => {
    expect(isAllowedEmail("luismichaelgoyone@gmail.com", false)).toBe(false);
  });

  test("refuses any other email", () => {
    expect(isAllowedEmail("someone@gmail.com", true)).toBe(false);
  });

  test("refuses everyone when ALLOWED_EMAIL is unset", () => {
    vi.stubEnv("ALLOWED_EMAIL", "");
    expect(isAllowedEmail("luismichaelgoyone@gmail.com", true)).toBe(false);
    expect(isAllowedEmail("", true)).toBe(false);
  });
});

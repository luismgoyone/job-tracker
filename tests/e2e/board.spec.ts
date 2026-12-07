import { STATUSES } from "../../src/lib/jobs/model";

import {
  editCell,
  expect,
  failNextSheetsCall,
  jobRow,
  seedSheet,
  sheetState,
  test,
} from "./support/fixtures";

test.beforeEach(async ({ signInAs }) => {
  await signInAs();
  await seedSheet([
    jobRow({
      id: "job_applied1",
      company: "Acme",
      role: "Frontend Engineer",
      source: "LinkedIn",
      status: "Applied",
      appliedOn: "2026-12-01",
    }),
    jobRow({
      id: "job_screen01",
      company: "Foo",
      role: "FE Dev",
      source: "Wellfound",
      status: "Screening",
    }),
    jobRow({
      id: "job_screen02",
      company: "Bar",
      role: "Engineer II",
      source: "JobStreet",
      status: "Screening",
    }),
    jobRow({
      id: "job_handtyp1",
      company: "Baz",
      role: "Full-stack",
      source: "Indeed",
      status: "interviewing",
    }),
  ]);
});

test("shows a count per status, in order, plus Other for hand-typed statuses", async ({ page }) => {
  await page.goto("/");
  const counts = page.getByRole("list", { name: "Status counts" }).getByRole("listitem");
  await expect(counts).toHaveText([
    ...STATUSES.map((s) => `${s} ${s === "Applied" ? 1 : s === "Screening" ? 2 : 0}`),
    "Other 1",
  ]);
});

test("has a column per status, and keeps a hand-typed status visible under Other", async ({
  page,
}) => {
  await page.goto("/");
  const columns = page.getByRole("region");
  await expect(columns.locator("h2")).toHaveText(
    [...STATUSES, "Other"].map((s) => new RegExp(`^${s}`)),
  );
  const other = page.getByRole("region", { name: "Other" });
  await expect(other.getByRole("link", { name: /Baz/ })).toBeVisible();
  await expect(
    other.getByText("interviewing", { exact: true }).and(other.locator("span")),
  ).toBeVisible();
});

test("changing a card's status moves it and writes the Sheet", async ({ page }) => {
  await page.goto("/");
  const applied = page.getByRole("region", { name: "Applied" });
  await applied.getByRole("combobox", { name: "Status for Acme" }).selectOption("Interview");
  await expect(
    page.getByRole("region", { name: "Interview" }).getByRole("link", { name: /Acme/ }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Interview" }).getByRole("link", { name: /Acme/ }),
  ).toBeVisible();
  const state = await sheetState();
  const row = state.Applications.find((r) => r[0] === "job_applied1");
  expect(row?.[8]).toBe("Interview");
});

test("a hand edit in the Sheet shows up when you come back to the tab", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Screening" }).getByRole("link", { name: /Foo/ }),
  ).toBeVisible();
  await editCell("job_screen01", "Status", "Offer");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByRole("region", { name: "Offer" }).getByRole("link", { name: /Foo/ }),
  ).toBeVisible();
});

test("a Sheets outage shows an error with Retry, not an empty board", async ({ page }) => {
  await failNextSheetsCall(429);
  await page.goto("/");
  await expect(page.getByText("Couldn't load your Sheet")).toBeVisible();
  await expect(page.getByRole("list", { name: "Status counts" })).toHaveCount(0);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("list", { name: "Status counts" })).toBeVisible();
});

test("an empty Sheet says so and links to Add job", async ({ page }) => {
  await seedSheet([]);
  await page.goto("/");
  await expect(page.getByText("No jobs yet")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Add job" })).toHaveAttribute(
    "href",
    "/jobs/new",
  );
});

test("a card links to the job's page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Acme/ })).toHaveAttribute(
    "href",
    "/jobs/job_applied1",
  );
});

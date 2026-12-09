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

test("a Needs you card keeps a long reason inside the card and doesn't claim it was applied", async ({
  page,
}) => {
  const url =
    "https://freeaccinsighttherapysolutions.zohorecruit.com/jobs/Careers/702024000008863005/Full-Stack-Developer-PH";
  await seedSheet([
    jobRow({
      id: "job_needsyou1",
      company: "Insight",
      role: "Full-Stack Developer",
      source: "LinkedIn",
      status: "Needs you",
      appliedOn: "2026-12-08",
      needsYouReason: `Form requires a postal code, a cover letter file and an assessment step. ${"More detail. ".repeat(20)}Apply at ${url}`,
    }),
  ]);
  await page.goto("/");
  const column = page.getByRole("region", { name: "Needs you" });
  const card = column.getByRole("listitem").filter({ hasText: "Insight" });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("Applied 2026-12-08");
  await expect(card).toContainText("Added 2026-12-08");

  const reason = card.getByText(/Form requires a postal code/);
  const cardBox = (await card.boundingBox())!;
  const reasonBox = (await reason.boundingBox())!;
  expect(reasonBox.x + reasonBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
  expect(reasonBox.height).toBeLessThan(80); // clamped to a few lines
  // The full reason stays one click away.
  await expect(reason).toHaveAttribute("title", /Apply at https:/);

  await card.getByRole("link", { name: /Insight/ }).click();
  await expect(page.getByText("Added on")).toBeVisible();
  await expect(page.getByText("Applied on")).toHaveCount(0);
  const box = page.getByText(/^Needs you: Form requires/);
  const main = (await page.locator("article").boundingBox())!;
  const b = (await box.boundingBox())!;
  expect(b.x + b.width).toBeLessThanOrEqual(main.x + main.width);
});

test("date filter narrows the board by applied-on and lives in the URL", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Applied from").fill("2026-12-01");
  await expect(page).toHaveURL(/from=2026-12-01/);
  const board = page.getByRole("region", { name: "Applied" });
  await expect(board).toContainText("Acme");
  await expect(page.getByText("Foo")).toHaveCount(0);

  await page.getByLabel("to", { exact: true }).fill("2026-11-30");
  await expect(page.getByText("No jobs in these dates.")).toBeVisible();

  await page.getByRole("button", { name: "Clear dates" }).click();
  await expect(page).not.toHaveURL(/from=|to=/);
  await expect(page.getByText("Foo")).toBeVisible();
});

test("a long column scrolls inside itself instead of growing the page", async ({ page }) => {
  await seedSheet(
    Array.from({ length: 40 }, (_, i) =>
      jobRow({ id: `job_many${i}`, company: `Co ${i}`, role: "Engineer", status: "Applied" }),
    ),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const column = page.getByRole("region", { name: "Applied" });
  const box = await column.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
  const list = column.getByRole("list");
  const scrolls = await list.evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(scrolls).toBe(true);
});

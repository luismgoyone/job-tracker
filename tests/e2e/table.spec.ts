import { expect, jobRow, seedSheet, sheetState, test } from "./support/fixtures";

test.beforeEach(async ({ signInAs }) => {
  await signInAs();
  await seedSheet([
    jobRow({
      id: "job_t1",
      company: "Acme",
      role: "Frontend Engineer",
      source: "LinkedIn",
      workType: "Full-time",
      salary: "$3,000/mo",
      status: "Applied",
      appliedOn: "2026-12-01",
      lastUpdate: "2026-12-01",
    }),
    jobRow({
      id: "job_t2",
      company: "Foo",
      role: "Go Engineer",
      source: "Wellfound",
      workType: "Contract",
      status: "Screening",
      lastUpdate: "2026-12-04",
    }),
    jobRow({
      id: "job_t3",
      company: "Bar",
      role: "React Dev",
      source: "Wellfound",
      workType: "Full-time",
      status: "Applied",
      lastUpdate: "2026-12-03",
    }),
  ]);
});

const rows = (page: import("@playwright/test").Page) => page.getByRole("table").getByRole("row");

test("lists every job with the agreed columns", async ({ page }) => {
  await page.goto("/table");
  await expect(page.getByRole("columnheader")).toHaveText([
    "Company",
    "Role",
    "Source",
    "Work type",
    "Salary",
    "Status",
    "Applied on",
    "Last update",
  ]);
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).nth(1)).toContainText("Foo");
});

test("filters come from the URL", async ({ page }) => {
  await page.goto("/table?source=Wellfound");
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole("table")).not.toContainText("Acme");
  await expect(page.getByRole("combobox", { name: "Source", exact: true })).toHaveValue(
    "Wellfound",
  );
});

test("search narrows rows and updates the URL", async ({ page }) => {
  await page.goto("/table");
  await page.getByRole("searchbox", { name: "Search" }).fill("react");
  await expect(page).toHaveURL(/q=react/);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByRole("table")).toContainText("Bar");
});

test("choosing a filter updates the URL", async ({ page }) => {
  await page.goto("/table");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Screening");
  await expect(page).toHaveURL(/status=Screening/);
  await expect(rows(page)).toHaveCount(2);
});

test("status can be changed from the table", async ({ page }) => {
  await page.goto("/table");
  await page.getByRole("combobox", { name: "Status for Acme" }).selectOption("Rejected");
  await expect
    .poll(async () => (await sheetState()).Applications.find((r) => r[0] === "job_t1")?.[8])
    .toBe("Rejected");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Status for Acme" })).toHaveValue("Rejected");
});

test("no matches says so", async ({ page }) => {
  await page.goto("/table?q=zzz");
  await expect(page.getByText("No jobs match these filters.")).toBeVisible();
});

test("columns can be toggled and the choice survives a reload", async ({ page }) => {
  await page.goto("/table");
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Source" }).uncheck();
  await page.getByRole("checkbox", { name: "Location" }).check();
  await expect(page.getByRole("columnheader")).toHaveText([
    "Company",
    "Role",
    "Location",
    "Work type",
    "Salary",
    "Status",
    "Applied on",
    "Last update",
  ]);

  await page.reload();
  await expect(page.getByRole("columnheader", { name: "Location" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Source" })).toHaveCount(0);

  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByRole("columnheader", { name: "Source" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Location" })).toHaveCount(0);
});

test("date filter narrows rows by applied-on", async ({ page }) => {
  await page.goto("/table?from=2026-12-01");
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByRole("table")).toContainText("Acme");
  await expect(page.getByLabel("Applied from")).toHaveValue("2026-12-01");
});

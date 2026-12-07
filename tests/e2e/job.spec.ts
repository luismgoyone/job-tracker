import { editCell, expect, jobRow, seedSheet, sheetState, test } from "./support/fixtures";

const description = "About the role\nYou will build React apps.\n\nRequirements:\n- 4+ years";

test.beforeEach(async ({ signInAs }) => {
  await signInAs();
  await seedSheet(
    [
      jobRow({
        id: "job_detail1",
        company: "Acme",
        role: "Frontend Engineer",
        source: "LinkedIn",
        salary: "$3,000/mo",
        workType: "Full-time",
        url: "https://www.linkedin.com/jobs/view/111",
        status: "Applied",
        appliedOn: "2026-12-01",
        answersGiven: "Q: Why Acme?\nA: You ship fast.",
        notes: "Referred by Jane",
        description,
      }),
    ],
    [
      ["job_detail1", "2026-12-01", "Added", "Dashboard"],
      ["job_detail1", "2026-12-03", "Status → Applied", "Gmail"],
    ],
  );
});

test("shows everything saved about a job", async ({ page }) => {
  await page.goto("/jobs/job_detail1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Frontend Engineer");
  const main = page.getByRole("main");
  for (const text of ["Acme", "LinkedIn", "$3,000/mo", "Full-time", "Q: Why Acme?"]) {
    await expect(main.getByText(text, { exact: false }).first()).toBeVisible();
  }
  const original = page.getByRole("link", { name: "Open original posting" });
  await expect(original).toHaveAttribute("href", "https://www.linkedin.com/jobs/view/111");
  await expect(original).toHaveAttribute("target", "_blank");
  await expect(original).toHaveAttribute("rel", /noopener/);
  const posting = page.getByRole("region", { name: "Saved posting" });
  expect(await posting.locator("[data-description]").innerText()).toBe(description);
  await expect(page.getByRole("list", { name: "Timeline" }).getByRole("listitem")).toHaveText([
    /2026-12-03.*Status → Applied.*Gmail/,
    /2026-12-01.*Added.*Dashboard/,
  ]);
});

test("edits to notes and status are saved and logged", async ({ page }) => {
  await page.goto("/jobs/job_detail1");
  await page.getByRole("textbox", { name: "Notes" }).fill("Second round on Friday");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Offer");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Notes" })).toHaveValue("Second round on Friday");
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("Offer");
  await expect(
    page.getByRole("list", { name: "Timeline" }).getByRole("listitem").first(),
  ).toContainText("Status → Offer");
});

test("a job that's gone from the Sheet says so", async ({ page }) => {
  await page.goto("/jobs/job_missing0");
  await expect(page.getByText("This job isn't in your Sheet anymore.")).toBeVisible();
});

test("adding a job by hand lands on its page with sensible defaults", async ({ page }) => {
  await page.goto("/jobs/new");
  await page
    .getByRole("textbox", { name: "Job link" })
    .fill("https://foo.example.com/careers/42?utm_source=x");
  await page.getByRole("textbox", { name: "Company" }).fill("Foo");
  await page.getByRole("textbox", { name: "Role" }).fill("Go Engineer");
  await page.getByRole("combobox", { name: "Source" }).selectOption("Company site");
  await page.getByRole("combobox", { name: "Work type" }).selectOption("Contract");
  await page.getByRole("textbox", { name: "Description" }).fill("Build APIs in Go.");
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page).toHaveURL(/\/jobs\/job_[a-z0-9]{8}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Go Engineer");

  const row = (await sheetState()).Applications.find((r) => r[1] === "Foo");
  expect(row?.[7]).toBe("https://foo.example.com/careers/42");
  expect(row?.[8]).toBe("Applied");
  expect(row?.[10]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(row?.[12]).toBe("Luis");
});

test("adding the same posting twice points to the existing job", async ({ page }) => {
  await page.goto("/jobs/new");
  await page
    .getByRole("textbox", { name: "Job link" })
    .fill("https://linkedin.com/jobs/view/111/?utm_source=share");
  await page.getByRole("textbox", { name: "Company" }).fill("Acme");
  await page.getByRole("textbox", { name: "Role" }).fill("Frontend Engineer");
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.getByText("You already have this job")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open it" })).toHaveAttribute(
    "href",
    "/jobs/job_detail1",
  );
  expect((await sheetState()).Applications).toHaveLength(2);
});

test("company, role and a real link are required", async ({ page }) => {
  await page.goto("/jobs/new");
  await page.getByRole("textbox", { name: "Job link" }).fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.getByText("Enter a link that starts with http:// or https://")).toBeVisible();
  await expect(page.getByText("Company is required")).toBeVisible();
  await expect(page.getByText("Role is required")).toBeVisible();
  expect((await sheetState()).Applications).toHaveLength(2);
});

test("a very long description is saved with a truncation marker", async ({ page }) => {
  await page.goto("/jobs/new");
  await page.getByRole("textbox", { name: "Job link" }).fill("https://long.example.com/job/1");
  await page.getByRole("textbox", { name: "Company" }).fill("Long Co");
  await page.getByRole("textbox", { name: "Role" }).fill("Engineer");
  await page.getByRole("textbox", { name: "Description" }).fill("x".repeat(60000));
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page).toHaveURL(/\/jobs\/job_/);
  await expect(page.getByText("[…truncated]")).toBeVisible();
});

test("saving notes doesn't undo a status change made elsewhere", async ({ page }) => {
  await page.goto("/jobs/job_detail1");
  await editCell("job_detail1", "Status", "Interview");
  await page.getByRole("textbox", { name: "Notes" }).fill("Prep system design");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const row = (await sheetState()).Applications.find((r) => r[0] === "job_detail1");
  expect(row?.[8]).toBe("Interview");
  expect(row?.[14]).toBe("Prep system design");
});

test("notes can be saved on a job whose status was typed by hand", async ({ page }) => {
  await editCell("job_detail1", "Status", "interviewing");
  await page.goto("/jobs/job_detail1");
  await page.getByRole("textbox", { name: "Notes" }).fill("Call Jane back");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const row = (await sheetState()).Applications.find((r) => r[0] === "job_detail1");
  expect(row?.[8]).toBe("interviewing");
  expect(row?.[14]).toBe("Call Jane back");
});

import { expect, test } from "./support/fixtures";

test("signed-out visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("a deep link keeps where you were going", async ({ page }) => {
  await page.goto("/table?source=LinkedIn");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Ftable%3Fsource%3DLinkedIn$/);
});

test("the owner's session opens the dashboard", async ({ page, signInAs }) => {
  await signInAs();
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Job Tracker" })).toBeVisible();
});

test("a session for any other email is refused", async ({ page, signInAs }) => {
  await signInAs("someone@gmail.com");
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("a refused Google account sees why", async ({ page }) => {
  await page.goto("/sign-in?error=AccessDenied");
  await expect(
    page.getByRole("alert").filter({ hasText: "That account isn't allowed." }),
  ).toBeVisible();
});

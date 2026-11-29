import { test, expect, accessible, signIn, fitsViewport } from "./support";

test("identity forms use shadcn controls and preserve validation and payloads", async ({
  page,
}) => {
  await page.goto("/register");
  await expect(page.locator('[data-slot="input"]')).toHaveCount(4);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByText("Enter a valid email address.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("  Morgan Tester  ");
  await page.getByLabel("Email", { exact: true }).fill("morgan@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Test-password-123");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("Different-password-123");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByText("Passwords must match.", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("Test-password-123");
  const request = page.waitForRequest("**/api/v1/auth/register");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  expect((await request).postDataJSON()).toEqual({
    name: "Morgan Tester",
    email: "morgan@example.test",
    password: "Test-password-123",
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "Fixture request rejected." }),
  ).toBeVisible();
  await accessible(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await fitsViewport(page);
});

test("onboarding and password reset retain their validation", async ({
  page,
}) => {
  await signIn(page, "new");
  await page.goto("/onboarding");
  await expect(
    page.getByRole("heading", {
      name: "Create your organization",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByLabel("Organization name", { exact: true })
    .fill("  New Supply  ");
  await page.getByLabel("Currency code (for example, USD)").fill("usd");
  const creation = page.waitForRequest("**/api/v1/organizations");
  await page
    .getByRole("button", { name: "Create organization", exact: true })
    .click();
  expect((await creation).postDataJSON()).toEqual({
    name: "New Supply",
    currency: "USD",
  });
  await page.context().clearCookies();
  await page.goto("/reset-password/" + "A".repeat(43));
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(
    page.getByText("Use at least 12 characters.", { exact: true }),
  ).toHaveCount(2);
  await accessible(page);
  await page.goto("/reset-password/invalid");
  await expect(
    page.getByRole("alert").filter({ hasText: "This reset link is invalid." }),
  ).toBeVisible();
});

test("permission-denied screens share an accessible recovery action", async ({
  page,
}) => {
  await signIn(page, "warehouse_staff");
  for (const route of ["/customers", "/invoices", "/team"]) {
    await page.goto(route);
    await expect(
      page.getByRole("heading", { name: "Permission denied", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to dashboard", exact: true }),
    ).toHaveAttribute("href", "/dashboard");
    await expect(page.getByRole("main").locator("form")).toHaveCount(0);
    await accessible(page);
  }
});

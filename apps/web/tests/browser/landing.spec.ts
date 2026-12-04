import { test, expect, accessible, fitsViewport, signIn } from "./support";
import { webURL } from "../fixtures/urls.mjs";

test("landing previews, keyboard tabs, navigation and responsive layout", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const screenshot = page.getByRole("img", {
    name: "TradeFlow dashboard showing workspace navigation, order and sales totals, current operations, and recent activity.",
  });
  await expect(screenshot).toBeVisible();
  await expect
    .poll(() =>
      screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  const capabilities = page.getByRole("tablist", {
    name: "Explore product capabilities",
  });
  await capabilities
    .getByRole("tab", { name: "Inventory", exact: true })
    .focus();
  await page.keyboard.press("End");
  await expect(
    capabilities.getByRole("tab", { name: "Sales orders", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await accessible(page);
  for (const width of [320, 375, 768, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await fitsViewport(page);
  }
  await page.setViewportSize({ width: 375, height: 900 });
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeHidden();
  await accessible(page);
});

test("landing content is available without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:3100/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Get started", exact: true }).first(),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

for (const role of ["owner", "new", "expired"]) {
  test(`landing navigation reflects the ${role} session on desktop and mobile`, async ({
    page,
  }) => {
    await signIn(page, role);
    await page.goto("/");
    const label =
      role === "owner"
        ? "Dashboard"
        : role === "new"
          ? "Continue setup"
          : "Get started";
    const href =
      role === "owner"
        ? "/dashboard"
        : role === "new"
          ? "/onboarding"
          : "/register";
    const header = page.locator(".site-header");
    await expect(
      header.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", href);
    await expect(
      header.getByRole("link", {
        name: role === "expired" ? "Log in" : "Account settings",
        exact: true,
      }),
    ).toBeVisible();
    for (const width of [320, 375, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await fitsViewport(page);
    }
    await page.setViewportSize({ width: 375, height: 900 });
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
    const mobile = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(
      mobile.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", href);
    await accessible(page);
    await page.keyboard.press("Escape");
    await expect(mobile).toBeHidden();
  });
}

test("signed-in landing navigation is rendered without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await signIn(page);
    await page.goto(webURL);
    await expect(
      page
        .locator(".site-header")
        .getByRole("link", { name: "Dashboard", exact: true }),
    ).toHaveAttribute("href", "/dashboard");
    await expect(
      page
        .locator(".site-header")
        .getByRole("link", { name: "Log in", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("an open homepage updates when another tab logs in and out", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const header = page.locator(".site-header");
  await expect(
    header.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
  const accountTab = await context.newPage();
  await accountTab.goto(webURL + "/login");
  await accountTab
    .getByLabel("Email", { exact: true })
    .fill("alex@example.test");
  await accountTab
    .getByLabel("Password", { exact: true })
    .fill("Test-password-123");
  await accountTab.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(accountTab).toHaveURL(webURL + "/dashboard");
  await expect(
    header.getByRole("link", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await accountTab
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await expect(accountTab).toHaveURL(webURL + "/login");
  await expect(
    header.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
});

test("homepage revalidates an expired session on focus", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/");
  const header = page.locator(".site-header");
  await expect(
    header.getByRole("link", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  // Wait for hydration before dispatching a focus event to the client listener.
  const menu = page.getByRole("button", { name: /^(Open|Close) navigation$/ });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await signIn(page, "expired");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    header.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
});

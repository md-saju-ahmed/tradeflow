import { test, expect, accessible, fitsViewport } from "./support";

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

import { test, expect, signIn, accessible, fitsViewport } from "./support";

test("workspace is fluid and header menus dismiss independently of nested selects", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/dashboard");
  await expect(
    page.getByText("Welcome, Alex Morgan. Here's your operation at a glance.", {
      exact: true,
    }),
  ).toBeVisible();
  for (const width of [320, 375, 1920, 2560, 3440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.locator(".workspace-shell")).toHaveJSProperty(
      "clientWidth",
      width,
    );
    await fitsViewport(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const menus = page.locator(".workspace-header-tools > details");
  for (const menu of await menus.all()) {
    await menu.locator("summary").click();
    await page.keyboard.press("Escape");
    await expect(menu).not.toHaveAttribute("open", "");
    await expect(menu.locator("summary")).toBeFocused();
    await menu.locator("summary").click();
    await page.getByRole("heading", { name: "Dashboard", exact: true }).click();
    await expect(menu).not.toHaveAttribute("open", "");
  }
  const organization = page.locator(".workspace-organization-menu");
  await organization.locator("summary").click();
  const select = page.getByRole("combobox", {
    name: "Organization",
    exact: true,
  });
  await select.click();
  const popup = page.locator(".organization-choice-popup[data-open]");
  await expect(popup.getByRole("listbox")).toHaveAccessibleName("Organization");
  await popup.hover();
  await popup.evaluate((e) => {
    e.scrollTop = 0;
  });
  await page.mouse.wheel(0, 350);
  await expect
    .poll(() => popup.evaluate((e) => e.scrollTop))
    .toBeGreaterThan(0);
  await page.mouse.move(270, 850);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(organization).toHaveAttribute("open", "");
  await expect(popup).toBeHidden();
  await select.focus();
  await page.keyboard.press("ArrowDown");
  await expect(popup.getByRole("option", { selected: true })).toBeFocused();
  await page.keyboard.press("End");
  await expect(popup.getByRole("option").last()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator('input[name="organization_id"]')).toHaveValue(
    "10000000-0000-0000-0000-000000000030",
  );
  await expect(page.locator(".organization-choice-popup")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(organization).not.toHaveAttribute("open", "");
  await accessible(page);
});

test("mobile team cards retain owner controls and use shadcn confirmations", async ({
  page,
}) => {
  await signIn(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/team");
  const row = page.getByRole("row").filter({
    has: page.getByRole("combobox", {
      name: "Role for Alex Morgan",
      exact: true,
    }),
  });
  const deactivate = row.getByRole("button", {
    name: "Deactivate Alex Morgan",
    exact: true,
  });
  await expect(deactivate).toBeVisible();
  await fitsViewport(page);
  await row
    .getByRole("combobox", { name: "Role for Alex Morgan", exact: true })
    .click();
  await expect(page.getByRole("listbox")).toHaveAccessibleName(
    "Role for Alex Morgan",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await deactivate.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-starting-style", "");
  await expect(dialog).toHaveCSS("opacity", "1");
  await accessible(page);
  await dialog
    .getByRole("button", { name: "Keep unchanged", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(deactivate).toBeFocused();
  await accessible(page);
});

test("pagination displays a reduced-motion shadcn skeleton without replacing navigation", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/team");
  await page.getByRole("link", { name: "Next page", exact: true }).click();
  const loading = page.getByRole("status", {
    name: "Loading page",
    exact: true,
  });
  await expect(loading).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Workspace", exact: true }),
  ).toBeVisible();
  await expect(loading.locator('[data-slot="skeleton"]').first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(loading).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Team", exact: true }),
  ).toBeVisible();
});

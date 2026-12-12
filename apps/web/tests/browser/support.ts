import { test as base, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { apiURL, webURL } from "../fixtures/urls.mjs";

export const test = base.extend({
  context: async ({ context }, run) => {
    await context.route("**/api/v1/**", async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({
        url: apiURL + url.pathname + url.search,
      });
      await route.fulfill({ response });
    });
    await run(context);
  },
});
export { expect };

export async function signIn(page: Page, role = "owner") {
  await page
    .context()
    .addCookies([{ name: "tradeflow_session", value: role, url: webURL }]);
}

export async function accessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

export async function fitsViewport(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

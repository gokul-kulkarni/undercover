import { expect, test, type Page } from "@playwright/test";

const ROUTES = ["/#/", "/#/claims/CLM-1003", "/#/instructions"];
const WIDTHS = [320, 375, 768, 1200, 1600];

async function open(page: Page, route: string) {
  await page.goto(route);
  await expect(
    page.getByRole("region", { name: "Claim status" }),
  ).toContainText("Paid");
}

for (const width of WIDTHS) {
  test(`no page scrolls sideways at ${String(width)}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const route of ROUTES) {
      await open(page, route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, route).toBeLessThanOrEqual(0);
    }
  });
}

test("on a narrow screen the queue stacks into labelled rows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, "/#/");
  const row = page.getByRole("main").locator("tbody tr").first();
  await expect(row.locator("td").first()).toHaveCSS("display", "flex");
  await expect(row.locator("td").first()).toHaveAttribute(
    "data-label",
    "Claim",
  );
});

test("on a wide screen the queue is a table", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await open(page, "/#/");
  const cell = page.getByRole("main").locator("tbody td").first();
  await expect(cell).toHaveCSS("display", "table-cell");
  await expect(cell).toHaveCSS("white-space", "nowrap");
});

test("the token bar is fixed to the bottom and never covers the last row", async ({
  page,
}) => {
  for (const width of [375, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/#/");
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
    await page.waitForFunction(
      () =>
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1,
    );
    const gap = await page.evaluate(() => {
      const bar = document.querySelector(".tokenbar")?.getBoundingClientRect();
      const rows = [...document.querySelectorAll("tbody tr")];
      const last = rows.at(-1)?.getBoundingClientRect();
      return {
        barBottom: bar?.bottom ?? 0,
        height: window.innerHeight,
        barTop: bar?.top ?? 0,
        lastBottom: last?.bottom ?? 0,
      };
    });
    expect(gap.barBottom, String(width)).toBe(gap.height);
    expect(gap.lastBottom, String(width)).toBeLessThanOrEqual(gap.barTop);
  }
});

test("the status bar stays in view on wide screens and scrolls away on phones", async ({
  page,
}) => {
  const bar = page.getByRole("region", { name: "Claim status" });
  await page.setViewportSize({ width: 1200, height: 800 });
  await open(page, "/#/");
  await page.mouse.wheel(0, 600);
  await expect(bar).toBeInViewport();

  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, "/#/");
  await page.mouse.wheel(0, 600);
  await expect(bar).not.toBeInViewport();
});

test("prose lines stay readable on the claim page and the instructions page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const route of ["/#/claims/CLM-1003", "/#/instructions"]) {
    await open(page, route);
    const tooWide = await page.evaluate(
      () =>
        [...document.querySelectorAll(".panel p, .document p")].filter(
          (paragraph) => {
            const probe = document.createElement("div");
            probe.style.width = "52ch";
            paragraph.append(probe);
            const limit = probe.getBoundingClientRect().width;
            probe.remove();
            return paragraph.getBoundingClientRect().width > limit + 1;
          },
        ).length,
    );
    expect(tooWide, route).toBe(0);
  }
});

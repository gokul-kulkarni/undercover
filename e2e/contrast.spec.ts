import { expect, test } from "@playwright/test";

const SCHEMES = ["light", "dark"] as const;

for (const scheme of SCHEMES) {
  test(`state chips and error text meet AA contrast in ${scheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page.locator(".statusbar .chip")).toHaveCount(4);

    const ratios = await page.evaluate(() => {
      const channels = (css: string) =>
        (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const luminance = (css: string) => {
        const [r, g, b] = channels(css).map((value) => {
          const c = value / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrast = (a: string, b: string) => {
        const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
      };
      const probe = (value: string) => {
        const element = document.createElement("span");
        element.style.color = value;
        document.body.append(element);
        const resolved = getComputedStyle(element).color;
        element.remove();
        return resolved;
      };
      const root = getComputedStyle(document.documentElement);
      const error = probe(root.getPropertyValue("--error"));
      const surfaces = [
        probe(root.getPropertyValue("--panel")),
        probe(root.getPropertyValue("--stripe")),
      ];
      const chips = [...document.querySelectorAll(".statusbar .chip")].map(
        (chip) => {
          const style = getComputedStyle(chip);
          return {
            name: chip.className,
            ratio: contrast(style.color, style.backgroundColor),
          };
        },
      );
      return {
        chips,
        errors: surfaces.map((surface) => contrast(error, surface)),
      };
    });

    for (const chip of ratios.chips) {
      expect(chip.ratio, chip.name).toBeGreaterThanOrEqual(4.5);
    }
    for (const ratio of ratios.errors) {
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
}

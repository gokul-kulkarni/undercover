import { expect, test } from "@playwright/test";

test("each view has its own title, and navigating moves focus to the page", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Claims queue | UnderCover");
  await expect(page.getByRole("main")).not.toBeFocused();

  await page.getByRole("link", { name: "Instructions" }).click();
  await expect(page).toHaveTitle("Agent instructions | UnderCover");
  await expect(page.getByRole("main")).toBeFocused();

  await page.getByRole("link", { name: "Queue" }).click();
  await expect(page).toHaveTitle("Claims queue | UnderCover");

  await page.getByRole("link", { name: "CLM-1003" }).click();
  await expect(page).toHaveTitle("Claim CLM-1003 | UnderCover");
  await expect(page.getByRole("main")).toBeFocused();
});

test("claim counts and claim state are announced by live regions", async ({
  page,
}) => {
  await page.goto("/#/claims/CLM-1003");
  const bar = page.getByRole("region", { name: "Claim status" });
  await expect(bar.getByRole("status")).toContainText("Waiting");
  await expect(bar.getByRole("status")).toContainText("Decided");
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    /Waiting|In progress|Decided/,
  );
  await expect(page.getByRole("log", { name: "Agent steps" })).toBeVisible();
});

test("a queue that cannot load says so and recovers on its own", async ({
  page,
}) => {
  let failing = true;
  await page.route("**/api/claims", (route) =>
    failing ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await expect(page.getByText(/the backend did not respond/)).toBeVisible();
  failing = false;
  await expect(page.getByRole("main").getByRole("row").nth(1)).toBeVisible({
    timeout: 15_000,
  });
});

test("instructions that cannot load can be retried", async ({ page }) => {
  let failing = true;
  await page.route("**/api/instructions", (route) =>
    failing ? route.abort() : route.continue(),
  );
  await page.goto("/#/instructions");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Could not load the instructions");
  failing = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("You are the UnderCover Agent")).toBeVisible();
  await expect(alert).toHaveCount(0);
});

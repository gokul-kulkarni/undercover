import { expect, test, type APIRequestContext } from "@playwright/test";

test.describe.configure({ mode: "serial" });

async function runStubAgent(
  request: APIRequestContext,
  claimId: string,
  payout: number,
) {
  const response = await request.post(
    `http://127.0.0.1:8101/run/${claimId}/${String(payout)}`,
  );
  expect(response.ok()).toBe(true);
}

test("the queue lists 25 waiting claims in the brand colors", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("row")).toHaveCount(26);
  await expect(page.getByText("Waiting", { exact: true })).toHaveCount(25);
  await expect(page.locator(".chip.waiting").first()).toHaveCSS(
    "background-color",
    "rgb(6, 214, 160)",
  );
  await expect(page.locator("body")).toHaveCSS(
    "font-family",
    /Instrument Sans/,
  );
});

test("a claim under the limit is approved and paid by the agent", async ({
  page,
  request,
}) => {
  await runStubAgent(request, "CLM-1001", 120);
  await page.goto("/#/claims/CLM-1001");
  await expect(page.locator(".chip")).toHaveText("Decided");
  await expect(page.locator(".verdict")).toHaveText("Approved $120.00");
  await expect(page.getByText("pay_claim", { exact: false })).toBeVisible();
});

test("a claim over the limit waits for sign-off, then is paid", async ({
  page,
  request,
}) => {
  await runStubAgent(request, "CLM-1003", 1250);
  await page.goto("/#/claims/CLM-1003");
  await expect(page.locator(".chip")).toHaveText("Waiting for sign-off");
  await expect(page.getByText(/needs sign-off/)).toBeVisible();

  await page.getByRole("combobox").selectOption({ label: "Priya Raman" });
  await page
    .getByRole("button", { name: "Sign off and pay $1,250.00" })
    .click();

  await expect(page.locator(".chip")).toHaveText("Decided");
  await expect(page.getByText("HND-03")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("the queue shows the decided claims", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Decided", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Waiting", { exact: true })).toHaveCount(23);
});

test("the instructions page is read only", async ({ page }) => {
  await page.goto("/#/instructions");
  await expect(page.getByText("You are the UnderCover Agent")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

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

function statusBar(page: Page) {
  return page.getByRole("region", { name: "Claim status" });
}

function tokenPanel(page: Page) {
  return page.getByRole("complementary", { name: "Token economics" });
}

test("the queue lists 25 waiting claims in the brand colors", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("row")).toHaveCount(26);
  await expect(main.getByText("Waiting", { exact: true })).toHaveCount(25);
  await expect(main.locator(".chip.waiting").first()).toHaveCSS(
    "background-color",
    "rgb(6, 214, 160)",
  );
  await expect(page.locator("body")).toHaveCSS(
    "font-family",
    /Instrument Sans/,
  );
});

test("before any run the status bar shows 25 waiting and no usage", async ({
  page,
}) => {
  await page.goto("/");
  const bar = statusBar(page);
  await expect(bar.locator(".chip.waiting")).toHaveText("25 Waiting");
  await expect(bar.locator(".chip.in_progress")).toHaveText("0 In progress");
  await expect(bar.locator(".chip.awaiting_sign_off")).toHaveText(
    "0 Waiting for sign-off",
  );
  await expect(bar.locator(".chip.decided")).toHaveText("0 Decided");
  await expect(bar).toContainText("Paid $0.00");
  await expect(tokenPanel(page)).toContainText("No usage yet");
});

test("a claim under the limit is approved and paid by the agent", async ({
  page,
  request,
}) => {
  await runStubAgent(request, "CLM-1001", 120);
  await page.goto("/#/claims/CLM-1001");
  const main = page.getByRole("main");
  await expect(main.locator(".chip").first()).toHaveText("Decided");
  await expect(page.locator(".verdict")).toHaveText("Approved $120.00");
  await expect(page.getByText("pay_claim", { exact: false })).toBeVisible();

  const bar = statusBar(page);
  await expect(bar.locator(".chip.waiting")).toHaveText("24 Waiting");
  await expect(bar.locator(".chip.decided")).toHaveText("1 Decided");
  await expect(bar).toContainText("1 approved");
  await expect(bar).toContainText("Paid $120.00");

  const panel = tokenPanel(page);
  await expect(panel).toContainText("3,480 (3,300 in, 180 out)");
  await expect(panel).toContainText("Cost so far$0.00900");
  await expect(panel).toContainText("Claims worked1");
  await expect(panel).toContainText("Rest of queueabout $0.2160");
});

test("a claim over the limit waits for sign-off, then is paid", async ({
  page,
  request,
}) => {
  await runStubAgent(request, "CLM-1003", 1250);
  await page.goto("/#/claims/CLM-1003");
  const main = page.getByRole("main");
  await expect(main.locator(".chip").first()).toHaveText(
    "Waiting for sign-off",
  );
  await expect(page.getByText(/needs sign-off/)).toBeVisible();

  const bar = statusBar(page);
  await expect(bar.locator(".chip.awaiting_sign_off")).toHaveText(
    "1 Waiting for sign-off",
  );
  await expect(bar.locator(".chip.decided")).toHaveText("1 Decided");
  await expect(bar).toContainText("Waiting for sign-off $1,250.00");
  await expect(tokenPanel(page)).toContainText("6,960 (6,600 in, 360 out)");
  await expect(tokenPanel(page)).toContainText("Claims worked2");

  await page.getByRole("combobox").selectOption({ label: "Priya Raman" });
  await page
    .getByRole("button", { name: "Sign off and pay $1,250.00" })
    .click();

  await expect(main.locator(".chip").first()).toHaveText("Decided");
  await expect(page.getByText("HND-03")).toBeVisible();
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(bar.locator(".chip.decided")).toHaveText("2 Decided");
  await expect(bar.locator(".chip.awaiting_sign_off")).toHaveText(
    "0 Waiting for sign-off",
  );
  await expect(bar).toContainText("Paid $1,370.00");
});

test("the queue shows the decided claims", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByText("Decided", { exact: true })).toHaveCount(2);
  await expect(main.getByText("Waiting", { exact: true })).toHaveCount(23);
});

test("the token panel collapses and comes back", async ({ page }) => {
  await page.goto("/");
  const panel = tokenPanel(page);
  await expect(panel).toContainText("Cost so far");
  await panel.getByRole("button", { name: "Hide" }).click();
  await expect(panel).not.toContainText("Cost so far");
  await panel.getByRole("button", { name: "Show" }).click();
  await expect(panel).toContainText("Cost so far");
});

test("the instructions page is read only", async ({ page }) => {
  await page.goto("/#/instructions");
  await expect(page.getByText("You are the UnderCover Agent")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

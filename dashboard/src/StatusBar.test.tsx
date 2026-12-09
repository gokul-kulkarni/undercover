import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StatusBar } from "./StatusBar";
import { mockApi, SUMMARY_TOTALS } from "./testing";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("shows the count for every state, the decisions and the money", async () => {
  mockApi({ "GET /api/summary": SUMMARY_TOTALS });
  render(<StatusBar />);
  const bar = await screen.findByRole("region", { name: "Claim status" });
  expect(bar.querySelectorAll(".chip")).toHaveLength(4);
  expect(bar.querySelector(".chip.waiting")?.textContent).toBe("17 Waiting");
  expect(bar.querySelector(".chip.in_progress")?.textContent).toBe(
    "1 In progress",
  );
  expect(bar.querySelector(".chip.awaiting_sign_off")?.textContent).toBe(
    "1 Waiting for sign-off",
  );
  expect(bar.querySelector(".chip.decided")?.textContent).toBe("6 Decided");
  expect(bar.textContent).toContain("7 approved");
  expect(bar.textContent).toContain("1 declined");
  expect(bar.textContent).toContain("0 referred");
  expect(bar.textContent).toContain("Paid $1,792.00");
  expect(bar.textContent).toContain("Waiting for sign-off $3,750.50");
});

it("sizes the progress segments in proportion to the claims", async () => {
  mockApi({ "GET /api/summary": SUMMARY_TOTALS });
  render(<StatusBar />);
  const progress = await screen.findByRole("img", {
    name: "17 Waiting, 1 In progress, 1 Waiting for sign-off, 6 Decided",
  });
  const widths = [...progress.querySelectorAll<HTMLElement>(".segment")].map(
    (segment) => segment.style.width,
  );
  expect(widths).toEqual(["68%", "4%", "4%", "24%"]);
});

it("shows new numbers on the next poll", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const routes: Record<string, unknown> = {
    "GET /api/summary": SUMMARY_TOTALS,
  };
  mockApi(routes);
  render(<StatusBar />);
  const bar = await screen.findByRole("region", { name: "Claim status" });
  const waiting = () => bar.querySelector(".chip.waiting")?.textContent;
  expect(waiting()).toBe("17 Waiting");

  routes["GET /api/summary"] = {
    ...SUMMARY_TOTALS,
    by_status: {
      waiting: 16,
      in_progress: 2,
      awaiting_sign_off: 1,
      decided: 6,
    },
  };
  await vi.advanceTimersByTimeAsync(3000);
  await waitFor(() => {
    expect(waiting()).toBe("16 Waiting");
  });
});

it("shows a short message, not stale numbers, when the summary fails", async () => {
  mockApi({});
  render(<StatusBar />);
  expect(await screen.findByText("Claim status is unavailable.")).toBeDefined();
  expect(screen.queryByText("Paid")).toBeNull();
});

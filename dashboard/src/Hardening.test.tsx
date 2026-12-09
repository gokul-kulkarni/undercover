import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import {
  CLAIM,
  CUSTOMER,
  mockApi,
  POLICY,
  SUMMARY,
  SUMMARY_TOTALS,
  USAGE,
} from "./testing";

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  window.location.hash = "";
  document.title = "";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HANDLER = {
  handler_id: "HND-01",
  name: "Dana Whitfield",
  role: "Senior",
  can_approve_over_limit: true,
};

function routes(): Record<string, unknown> {
  return {
    "GET /api/health": { status: "ok" },
    "GET /api/summary": SUMMARY_TOTALS,
    "GET /api/usage": USAGE,
    "GET /api/claims": [SUMMARY],
    "GET /api/claims/CLM-1001": CLAIM,
    "GET /api/claims/CLM-1001/steps": [],
    "GET /api/policies/POL-2001": POLICY,
    "GET /api/customers/CUS-3001": CUSTOMER,
    "GET /api/instructions": { text: "You are the agent." },
    "GET /api/handlers": [HANDLER],
  };
}

function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
  });
}

it("sets a title for each view", async () => {
  mockApi(routes());
  render(<App />);
  expect(document.title).toBe("Claims queue | UnderCover");

  goTo("#/claims/CLM-1001");
  await waitFor(() => {
    expect(document.title).toBe("Claim CLM-1001 | UnderCover");
  });

  goTo("#/instructions");
  await waitFor(() => {
    expect(document.title).toBe("Agent instructions | UnderCover");
  });
});

it("moves focus to the page when the view changes, but not on first load", async () => {
  mockApi(routes());
  render(<App />);
  const main = screen.getByRole("main");
  expect(document.activeElement).not.toBe(main);

  goTo("#/instructions");
  await waitFor(() => {
    expect(document.activeElement).toBe(main);
  });
});

it("announces the claim counts and each claim's state", async () => {
  window.location.hash = "#/claims/CLM-1001";
  mockApi({
    ...routes(),
    "GET /api/claims/CLM-1001": {
      ...CLAIM,
      status: "decided",
      decision: "decline",
    },
  });
  render(<App />);
  const bar = await screen.findByRole("region", { name: "Claim status" });
  await waitFor(() => {
    expect(within(bar).getByRole("status").textContent).toBe(
      "17 Waiting, 1 In progress, 1 Waiting for sign-off, 6 Decided",
    );
  });
  const main = within(screen.getByRole("main"));
  expect((await main.findByRole("status")).textContent).toBe(
    "Decided, Declined",
  );
});

it("shows the agent's steps as a log", async () => {
  window.location.hash = "#/claims/CLM-1001";
  mockApi(routes());
  render(<App />);
  expect(await screen.findByRole("log", { name: "Agent steps" })).toBeDefined();
});

it("keeps the progress bar finite when there are no claims", async () => {
  mockApi({
    ...routes(),
    "GET /api/summary": {
      ...SUMMARY_TOTALS,
      total: 0,
      by_status: {
        waiting: 0,
        in_progress: 0,
        awaiting_sign_off: 0,
        decided: 0,
      },
    },
  });
  render(<App />);
  const progress = await screen.findByRole("img", { name: /0 Waiting/ });
  const widths = [...progress.querySelectorAll<HTMLElement>(".segment")].map(
    (segment) => segment.style.width,
  );
  expect(widths).toEqual(["0%", "0%", "0%", "0%"]);
});

it("says the queue is empty instead of showing an empty table", async () => {
  mockApi({ ...routes(), "GET /api/claims": [] });
  render(<App />);
  expect(await screen.findByText("No claims in the queue.")).toBeDefined();
  expect(within(screen.getByRole("main")).queryByRole("table")).toBeNull();
});

it("says the backend did not respond, and that the queue will retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
  );
  render(<App />);
  expect(
    await screen.findByText(
      "Could not load the queue: the backend did not respond. Trying again every few seconds.",
    ),
  ).toBeDefined();
});

it("names the status when the backend returns something that is not JSON", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(new Response("<html>oops</html>", { status: 500 })),
  );
  render(<App />);
  expect(await screen.findByText(/the backend returned 500/)).toBeDefined();
});

it("offers to try again when the instructions fail to load", async () => {
  window.location.hash = "#/instructions";
  const all = routes();
  const { "GET /api/instructions": instructions, ...broken } = all;
  const fetchMock = mockApi(broken);
  render(<App />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Could not load the instructions");

  fetchMock.mockImplementation((input: string) =>
    Promise.resolve(
      Response.json(input === "/api/instructions" ? instructions : {}),
    ),
  );
  fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("You are the agent.")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("offers to try again when the policy and customer fail to load", async () => {
  window.location.hash = "#/claims/CLM-1001";
  const { "GET /api/policies/POL-2001": policy, ...broken } = routes();
  const live = { ...broken } as Record<string, unknown>;
  mockApi(live);
  render(<App />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("the policy and customer");

  live["GET /api/policies/POL-2001"] = policy;
  fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/Maya Patel, since/)).toBeDefined();
});

it("says so, with a retry, when the handlers cannot be loaded for a sign-off", async () => {
  window.location.hash = "#/claims/CLM-1001";
  const { "GET /api/handlers": handlers, ...broken } = routes();
  const live = {
    ...broken,
    "GET /api/claims/CLM-1001": {
      ...CLAIM,
      status: "awaiting_sign_off",
      decision: "approve",
      payout: 1250,
    },
  } as Record<string, unknown>;
  mockApi(live);
  render(<App />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("the handlers");

  live["GET /api/handlers"] = handlers;
  fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("button", { name: "Sign off and pay $1,250.00" }),
  ).toBeDefined();
});

it("announces a failed sign-off as an alert", async () => {
  window.location.hash = "#/claims/CLM-1001";
  mockApi({
    ...routes(),
    "GET /api/claims/CLM-1001": {
      ...CLAIM,
      status: "awaiting_sign_off",
      decision: "approve",
      payout: 1250,
    },
  });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: /Sign off/ }));
  const alert = await screen.findByRole("alert");
  expect(alert.className).toBe("error");
  expect(alert.textContent).toContain("No route POST");
});

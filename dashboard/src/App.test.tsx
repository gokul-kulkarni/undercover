import {
  cleanup,
  fireEvent,
  render,
  screen,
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
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ROUTES = {
  "GET /api/health": { status: "ok" },
  "GET /api/summary": SUMMARY_TOTALS,
  "GET /api/usage": USAGE,
  "GET /api/claims": [
    SUMMARY,
    {
      ...SUMMARY,
      claim_id: "CLM-1002",
      customer_name: "Tom Okafor",
      status: "decided",
      decision: "approve",
      payout: 1250,
    },
  ],
  "GET /api/claims/CLM-1001/steps": [],
  "GET /api/policies/POL-2001": POLICY,
  "GET /api/customers/CUS-3001": CUSTOMER,
};

it("shows that the backend is up", async () => {
  mockApi(ROUTES);
  render(<App />);
  expect(await screen.findByText("Backend: up")).toBeDefined();
});

it("shows that the backend is down", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<App />);
  expect(await screen.findByText("Backend: down")).toBeDefined();
});

it("shows that the backend is down on an error response", async () => {
  mockApi({});
  render(<App />);
  expect(await screen.findByText("Backend: down")).toBeDefined();
});

it("lists every claim in the queue with its status and decision", async () => {
  mockApi(ROUTES);
  render(<App />);
  const rows = await screen.findAllByRole("row");
  expect(rows).toHaveLength(3);
  expect(within(rows[1]).getByText("Waiting")).toBeDefined();
  expect(within(rows[2]).getByText("Decided")).toBeDefined();
  expect(within(rows[2]).getByText("Approved")).toBeDefined();
  expect(within(rows[2]).getByText("$1,250.00")).toBeDefined();
  const labels = [...rows[1].querySelectorAll("td")].map((cell) =>
    cell.getAttribute("data-label"),
  );
  expect(labels).toEqual([
    "Claim",
    "Customer",
    "Type",
    "Claimed",
    "Status",
    "Decision",
  ]);
});

it("says when the queue cannot load", async () => {
  mockApi({});
  render(<App />);
  expect(await screen.findByText(/Could not load the queue/)).toBeDefined();
});

it("shows a waiting claim in full", async () => {
  window.location.hash = "#/claims/CLM-1001";
  mockApi({ ...ROUTES, "GET /api/claims/CLM-1001": CLAIM });
  render(<App />);
  expect(await screen.findByText(/My flight home from Rome/)).toBeDefined();
  expect(screen.getByText("No decision yet.")).toBeDefined();
  expect(screen.getByText("Airport hotel")).toBeDefined();
  expect(screen.getByText("Cancellation notice")).toBeDefined();
  expect(screen.getAllByText("$420.00").length).toBeGreaterThan(0);
  expect(await screen.findByText(/Maya Patel, since 2023-04-11/)).toBeDefined();
  expect(screen.getByText(/with electronics plus/)).toBeDefined();
  expect(screen.getByText(/Bag arrived late/)).toBeDefined();
});

it("shows a decided claim with its decision and reasons", async () => {
  window.location.hash = "#/claims/CLM-1001";
  const decided = {
    ...CLAIM,
    status: "decided",
    decision: "approve",
    payout: 1250,
    explanation: "Covered in full.",
    policy_section: "Section 3, Trip Delay",
    signed_off_by: "HND-01",
  };
  mockApi({
    ...ROUTES,
    "GET /api/claims/CLM-1001": decided,
    "GET /api/customers/CUS-3001": { ...CUSTOMER, previous_claims: [] },
    "GET /api/policies/POL-2001": { ...POLICY, add_ons: [] },
  });
  render(<App />);
  const main = within(screen.getByRole("main"));
  expect(await main.findByText("Approved")).toBeDefined();
  expect(main.getByText("$1,250.00")).toBeDefined();
  expect(screen.getByText("Covered in full.")).toBeDefined();
  expect(screen.getByText("Section 3, Trip Delay")).toBeDefined();
  expect(screen.getByText("HND-01")).toBeDefined();
  expect(await screen.findByText("None")).toBeDefined();
});

it("says when a claim cannot load", async () => {
  window.location.hash = "#/claims/CLM-0000";
  mockApi(ROUTES);
  render(<App />);
  expect(await screen.findByText(/Could not load CLM-0000/)).toBeDefined();
});

it("follows the hash from the queue to a claim", async () => {
  mockApi({ ...ROUTES, "GET /api/claims/CLM-1001": CLAIM });
  render(<App />);
  (await screen.findAllByText("CLM-1001"))[0].click();
  expect(await screen.findByText(/My flight home from Rome/)).toBeDefined();
});

const STEP = { thread_id: "t", created_at: "2026-12-08T10:00:00+00:00" };

it("adds steps as they arrive and stops polling once the claim is decided", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.location.hash = "#/claims/CLM-1001";
  const routes: Record<string, unknown> = {
    ...ROUTES,
    "GET /api/claims/CLM-1001": { ...CLAIM, status: "in_progress" },
    "GET /api/claims/CLM-1001/steps": [],
  };
  const fetchMock = mockApi(routes);
  const stepCalls = () =>
    fetchMock.mock.calls.filter(([url]) => url.endsWith("/steps")).length;
  render(<App />);
  expect(await screen.findByText("No steps yet.")).toBeDefined();

  routes["GET /api/claims/CLM-1001/steps"] = [
    { ...STEP, id: 1, kind: "tool_call", content: "get_claim CLM-1001" },
    { ...STEP, id: 2, kind: "tool_result", content: "x".repeat(200) },
  ];
  await vi.advanceTimersByTimeAsync(2000);
  const items = await screen.findAllByRole("listitem");
  expect(items[0].textContent).toContain("get_claim CLM-1001");
  expect(items[1].querySelector("details")).not.toBeNull();

  routes["GET /api/claims/CLM-1001"] = { ...CLAIM, status: "decided" };
  await vi.advanceTimersByTimeAsync(2000);
  expect((await screen.findAllByText("Decided")).length).toBeGreaterThan(0);
  await vi.advanceTimersByTimeAsync(0);
  const settled = stepCalls();
  await vi.advanceTimersByTimeAsync(10000);
  expect(stepCalls()).toBe(settled);
  vi.useRealTimers();
});

it("shows the agent's instructions with no way to edit them", async () => {
  window.location.hash = "#/instructions";
  mockApi({
    ...ROUTES,
    "GET /api/instructions": { text: "You are the agent." },
  });
  render(<App />);
  expect(await screen.findByText("You are the agent.")).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
});

it("says when the instructions cannot load", async () => {
  window.location.hash = "#/instructions";
  mockApi(ROUTES);
  render(<App />);
  expect(await screen.findByText(/Could not load/)).toBeDefined();
});

const HANDLERS = [
  {
    handler_id: "HND-01",
    name: "Dana Whitfield",
    role: "Senior",
    can_approve_over_limit: true,
  },
  {
    handler_id: "HND-02",
    name: "Marcus Oyelaran",
    role: "Handler",
    can_approve_over_limit: true,
  },
  {
    handler_id: "HND-03",
    name: "No Authority",
    role: "Handler",
    can_approve_over_limit: false,
  },
];
const AWAITING = {
  ...CLAIM,
  status: "awaiting_sign_off",
  decision: "approve",
  payout: 1250,
  explanation: "Covered.",
  policy_section: "Section 5",
};

it("signs off a payout over the limit", async () => {
  window.location.hash = "#/claims/CLM-1001";
  const routes: Record<string, unknown> = {
    ...ROUTES,
    "GET /api/claims/CLM-1001": AWAITING,
    "GET /api/claims/CLM-1001/steps": [],
    "GET /api/handlers": HANDLERS,
    "POST /api/claims/CLM-1001/sign-off": { amount: 1250 },
  };
  const fetchMock = mockApi(routes);
  render(<App />);
  const button = await screen.findByRole("button", {
    name: "Sign off and pay $1,250.00",
  });
  expect(screen.queryByText("No Authority")).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "HND-02" },
  });
  routes["GET /api/claims/CLM-1001"] = {
    ...AWAITING,
    status: "decided",
    signed_off_by: "HND-02",
  };
  fireEvent.click(button);
  expect(await screen.findByText("HND-02")).toBeDefined();
  expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
  expect(post?.[1]?.body).toBe(JSON.stringify({ handler_id: "HND-02" }));
});

it("shows why a sign-off failed", async () => {
  window.location.hash = "#/claims/CLM-1001";
  mockApi({
    ...ROUTES,
    "GET /api/claims/CLM-1001": AWAITING,
    "GET /api/claims/CLM-1001/steps": [],
    "GET /api/handlers": HANDLERS,
  });
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: /Sign off/ }));
  expect(await screen.findByText(/No route POST/)).toBeDefined();
});

it.each(["waiting", "in_progress", "decided"])(
  "has no sign-off button on a %s claim",
  async (status) => {
    window.location.hash = "#/claims/CLM-1001";
    mockApi({
      ...ROUTES,
      "GET /api/claims/CLM-1001": { ...CLAIM, status },
      "GET /api/claims/CLM-1001/steps": [],
      "GET /api/handlers": HANDLERS,
    });
    render(<App />);
    await screen.findByText("The claim");
    expect(within(screen.getByRole("main")).queryByRole("button")).toBeNull();
  },
);

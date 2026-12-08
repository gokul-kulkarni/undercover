import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { CLAIM, CUSTOMER, mockApi, POLICY, SUMMARY } from "./testing";

beforeEach(() => {
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ROUTES = {
  "GET /api/health": { status: "ok" },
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
  expect(await screen.findByText("Approved")).toBeDefined();
  expect(screen.getByText("$1,250.00")).toBeDefined();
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

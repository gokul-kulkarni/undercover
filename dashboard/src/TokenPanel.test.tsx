import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { preciseMoney } from "./format";
import { mockApi, USAGE } from "./testing";
import { TokenPanel } from "./TokenPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows tokens, cost, claims worked, averages and the estimate", async () => {
  mockApi({ "GET /api/usage": USAGE });
  render(<TokenPanel />);
  const panel = await screen.findByRole("complementary", {
    name: "Token economics",
  });
  const text = panel.textContent;
  expect(text).toContain("15,983");
  expect(text).toContain("(15,659 in, 324 out)");
  expect(text).toContain("$0.00045");
  expect(text).toContain("Claims worked2");
  expect(text).toContain("7,992 tokens, $0.00022");
  expect(text).toContain("about $0.0123");
});

it("says there is no usage yet, instead of showing free-looking zeros", async () => {
  mockApi({
    "GET /api/usage": { ...USAGE, calls: 0, claims_worked: 0, total_tokens: 0 },
  });
  render(<TokenPanel />);
  expect(await screen.findByText("No usage yet")).toBeDefined();
  expect(screen.queryByText("Cost so far")).toBeNull();
});

it("hides the numbers when collapsed and brings them back", async () => {
  mockApi({ "GET /api/usage": USAGE });
  render(<TokenPanel />);
  expect(await screen.findByText("Cost so far")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Hide" }));
  expect(screen.queryByText("Cost so far")).toBeNull();
  expect(screen.getByText("Token economics")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Show" }));
  expect(screen.getByText("Cost so far")).toBeDefined();
});

it("says when token costs cannot load", async () => {
  mockApi({});
  render(<TokenPanel />);
  expect(await screen.findByText("Token costs are unavailable.")).toBeDefined();
});

it.each([
  [0, "$0.00"],
  [0.00044989, "$0.00045"],
  [0.0123, "$0.0123"],
  [0.5, "$0.5000"],
  [1.234, "$1.23"],
  [1250, "$1,250.00"],
])("formats %s as %s", (amount, expected) => {
  expect(preciseMoney(amount)).toBe(expected);
});

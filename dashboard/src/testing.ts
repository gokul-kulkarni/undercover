import { vi } from "vitest";
import type {
  Claim,
  ClaimSummary,
  Customer,
  Policy,
  Summary,
  Usage,
} from "./api";

export const SUMMARY: ClaimSummary = {
  claim_id: "CLM-1001",
  customer_name: "Maya Patel",
  claim_type: "trip_delay",
  summary: "Flight home canceled",
  submitted_on: "2026-06-24",
  amount_claimed: 420,
  status: "waiting",
  decision: null,
  payout: null,
  explanation: null,
  policy_section: null,
  signed_off_by: null,
};

export const CLAIM: Claim = {
  claim_id: "CLM-1001",
  policy_id: "POL-2001",
  customer_id: "CUS-3001",
  claim_type: "trip_delay",
  submitted_on: "2026-06-24",
  incident_date: "2026-06-18",
  incident_location: "Rome, Italy",
  summary: "Flight home canceled",
  story: "My flight home from Rome was canceled.",
  items: [
    { description: "Airport hotel", category: "accommodation", amount: 245 },
    { description: "Taxis", category: "transport", amount: 175 },
  ],
  amount_claimed: 420,
  documents: [
    {
      name: "Cancellation notice",
      type: "carrier_report",
      content: "Canceled.",
    },
  ],
  status: "waiting",
  decision: null,
  payout: null,
  explanation: null,
  policy_section: null,
  signed_off_by: null,
};

export const POLICY: Policy = {
  policy_id: "POL-2001",
  plan: "premium",
  add_ons: ["electronics_plus"],
  purchased_on: "2026-04-22",
  trip: {
    destination: "Rome, Italy",
    departs_on: "2026-06-10",
    returns_on: "2026-06-18",
    trip_cost: 3100,
  },
  travelers: ["Maya Patel"],
};

export const CUSTOMER: Customer = {
  customer_id: "CUS-3001",
  name: "Maya Patel",
  customer_since: "2023-04-11",
  previous_claims: [
    {
      claim_id: "CLM-0412",
      filed_on: "2024-08-19",
      claim_type: "baggage_delay",
      summary: "Bag arrived late",
      outcome: "approved",
      amount_paid: 140,
    },
  ],
};

export function mockApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn((input: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${input}`;
    if (!(key in routes)) {
      return Promise.resolve(
        Response.json({ detail: `No route ${key}` }, { status: 404 }),
      );
    }
    const route = routes[key];
    const body = route;
    return Promise.resolve(Response.json(body));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const SUMMARY_TOTALS: Summary = {
  total: 25,
  by_status: { waiting: 17, in_progress: 1, awaiting_sign_off: 1, decided: 6 },
  by_decision: { approve: 7, decline: 1, refer: 0 },
  paid_total: 1792,
  awaiting_sign_off_total: 3750.5,
};

export const USAGE: Usage = {
  calls: 5,
  claims_worked: 2,
  input_tokens: 15659,
  output_tokens: 324,
  total_tokens: 15983,
  cost: 0.00044989,
  average_tokens_per_claim: 7991.5,
  average_cost_per_claim: 0.00022494,
  estimated_cost_to_clear_queue: 0.0123,
};

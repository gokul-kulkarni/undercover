export type Status =
  "waiting" | "in_progress" | "awaiting_sign_off" | "decided";
export type Decision = "approve" | "decline" | "refer";

export interface ClaimState {
  status: Status;
  decision: Decision | null;
  payout: number | null;
  explanation: string | null;
  policy_section: string | null;
  signed_off_by: string | null;
}

export interface ClaimSummary extends ClaimState {
  claim_id: string;
  customer_name: string;
  claim_type: string;
  summary: string;
  submitted_on: string;
  amount_claimed: number;
}

export interface ClaimItem {
  description: string;
  category: string;
  amount: number;
}

export interface ClaimDocument {
  name: string;
  type: string;
  content: string;
}

export interface Claim extends ClaimState {
  claim_id: string;
  policy_id: string;
  customer_id: string;
  claim_type: string;
  submitted_on: string;
  incident_date: string;
  incident_location: string;
  summary: string;
  story: string;
  items: ClaimItem[];
  amount_claimed: number;
  documents: ClaimDocument[];
}

export interface Policy {
  policy_id: string;
  plan: string;
  add_ons: string[];
  purchased_on: string;
  trip: {
    destination: string;
    departs_on: string;
    returns_on: string;
    trip_cost: number;
  };
  travelers: string[];
}

export interface PreviousClaim {
  claim_id: string;
  filed_on: string;
  claim_type: string;
  summary: string;
  outcome: string;
  amount_paid: number;
}

export interface Customer {
  customer_id: string;
  name: string;
  customer_since: string;
  previous_claims: PreviousClaim[];
}

export interface Handler {
  handler_id: string;
  name: string;
  role: string;
  can_approve_over_limit: boolean;
}

export interface Step {
  id: number;
  thread_id: string;
  kind: "tool_call" | "tool_result" | "message";
  content: string;
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init).catch(() => {
    throw new Error("the backend did not respond");
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      detail?: unknown;
    } | null;
    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `the backend returned ${String(response.status)}`,
    );
  }
  return (await response.json()) as T;
}

export const listClaims = () => request<ClaimSummary[]>("/api/claims");
export const getClaim = (id: string) => request<Claim>(`/api/claims/${id}`);
export const getPolicy = (id: string) => request<Policy>(`/api/policies/${id}`);
export const getCustomer = (id: string) =>
  request<Customer>(`/api/customers/${id}`);
export const listSteps = (id: string) =>
  request<Step[]>(`/api/claims/${id}/steps`);
export const listHandlers = () => request<Handler[]>("/api/handlers");
export const getInstructions = () =>
  request<{ text: string }>("/api/instructions");
export const signOff = (claimId: string, handlerId: string) =>
  request<{ amount: number }>(`/api/claims/${claimId}/sign-off`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ handler_id: handlerId }),
  });

export interface Summary {
  total: number;
  by_status: Record<Status, number>;
  by_decision: Record<Decision, number>;
  paid_total: number;
  awaiting_sign_off_total: number;
}

export interface Usage {
  calls: number;
  claims_worked: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cost: number;
  average_tokens_per_claim: number;
  average_cost_per_claim: number;
  estimated_cost_to_clear_queue: number;
}

export const getSummary = () => request<Summary>("/api/summary");
export const getUsage = () => request<Usage>("/api/usage");

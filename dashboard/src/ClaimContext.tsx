import { useCallback } from "react";
import { getCustomer, getPolicy, type Claim } from "./api";
import { money, words } from "./format";
import { LoadError } from "./LoadError";
import { useLoad } from "./useLoad";

export function ClaimContext({ claim }: Readonly<{ claim: Claim }>) {
  const load = useCallback(
    () =>
      Promise.all([getPolicy(claim.policy_id), getCustomer(claim.customer_id)]),
    [claim.policy_id, claim.customer_id],
  );
  const { data, error, reload } = useLoad(load);
  if (error) {
    return (
      <LoadError what="the policy and customer" error={error} retry={reload} />
    );
  }
  if (!data) return null;
  const [policy, customer] = data;

  return (
    <section className="panel">
      <h2>Policy and customer</h2>
      <dl>
        <dt>Customer</dt>
        <dd>
          {customer.name}, since {customer.customer_since}
        </dd>
        <dt>Policy</dt>
        <dd>
          <span className="mono">{policy.policy_id}</span>, {policy.plan} plan
          {policy.add_ons.length > 0 &&
            `, with ${policy.add_ons.map(words).join(", ")}`}
        </dd>
        <dt>Trip</dt>
        <dd>
          {policy.trip.destination}, {policy.trip.departs_on} to{" "}
          {policy.trip.returns_on}, {money(policy.trip.trip_cost)}
        </dd>
        <dt>Travelers</dt>
        <dd>{policy.travelers.join(", ")}</dd>
        <dt>Earlier claims</dt>
        <dd>
          {customer.previous_claims.length === 0
            ? "None"
            : customer.previous_claims.map((previous) => (
                <span className="line" key={previous.claim_id}>
                  {previous.filed_on}: {previous.summary} ({previous.outcome},{" "}
                  {money(previous.amount_paid)})
                </span>
              ))}
        </dd>
      </dl>
    </section>
  );
}

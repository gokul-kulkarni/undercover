import { listClaims } from "./api";
import { DECISION_LABELS, money, words } from "./format";
import { StatusChip } from "./StatusChip";
import { useLoad } from "./useLoad";

const REFRESH_MS = 3000;

export function QueuePage() {
  const { data: claims, error } = useLoad(listClaims, REFRESH_MS);
  if (error)
    return (
      <p className="notice">
        Could not load the queue: {error}. Trying again every few seconds.
      </p>
    );
  if (!claims) return <p className="notice">Loading the queue</p>;

  return (
    <section className="panel">
      <h2>Claims queue</h2>
      {claims.length === 0 ? (
        <p className="muted">No claims in the queue.</p>
      ) : (
        <table className="queue">
          <thead>
            <tr>
              <th>Claim</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Claimed</th>
              <th>Status</th>
              <th>Decision</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr key={claim.claim_id}>
                <td className="mono" data-label="Claim">
                  <a href={`#/claims/${claim.claim_id}`}>{claim.claim_id}</a>
                </td>
                <td data-label="Customer">{claim.customer_name}</td>
                <td data-label="Type">{words(claim.claim_type)}</td>
                <td className="mono" data-label="Claimed">
                  {money(claim.amount_claimed)}
                </td>
                <td data-label="Status">
                  <StatusChip status={claim.status} />
                </td>
                <td data-label="Decision">
                  {claim.decision ? DECISION_LABELS[claim.decision] : ""}
                  {claim.payout ? (
                    <span className="mono"> {money(claim.payout)}</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

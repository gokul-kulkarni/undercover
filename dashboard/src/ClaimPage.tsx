import { useCallback } from "react";
import { getClaim, listSteps, type Claim } from "./api";
import { ClaimContext } from "./ClaimContext";
import { DECISION_LABELS, money, STATUS_LABELS, words } from "./format";
import { SignOff } from "./SignOff";
import { StatusChip } from "./StatusChip";
import { StepsPanel } from "./StepsPanel";
import { useLoad } from "./useLoad";

const POLL_MS = 2000;
const SETTLED = new Set(["awaiting_sign_off", "decided"]);

function Decision({ claim }: Readonly<{ claim: Claim }>) {
  if (!claim.decision) {
    return <p className="muted">No decision yet.</p>;
  }
  return (
    <>
      <p className="verdict">
        {DECISION_LABELS[claim.decision]}
        {claim.decision === "approve" && claim.payout !== null && (
          <span className="mono"> {money(claim.payout)}</span>
        )}
      </p>
      <p>{claim.explanation}</p>
      <p className="muted">{claim.policy_section}</p>
      {claim.signed_off_by && (
        <p className="muted">
          Signed off by <span className="mono">{claim.signed_off_by}</span>
        </p>
      )}
    </>
  );
}

export function ClaimPage({ id }: Readonly<{ id: string }>) {
  const load = useCallback(
    () => Promise.all([getClaim(id), listSteps(id)]),
    [id],
  );
  const { data, error, reload } = useLoad(load, POLL_MS, ([claim]) =>
    SETTLED.has(claim.status),
  );
  if (error)
    return (
      <p className="notice">
        Could not load {id}: {error}. Trying again every few seconds.
      </p>
    );
  if (!data) return <p className="notice">Loading {id}</p>;
  const [claim, steps] = data;

  return (
    <>
      <p>
        <a href="#/" className="back">
          Back to the queue
        </a>
      </p>
      <p className="sr-only" role="status">
        {STATUS_LABELS[claim.status]}
        {claim.decision && `, ${DECISION_LABELS[claim.decision]}`}
      </p>
      <section className="panel">
        <h2>
          <span className="mono">{claim.claim_id}</span>{" "}
          <StatusChip status={claim.status} />
        </h2>
        <p className="muted">
          {words(claim.claim_type)}, filed {claim.submitted_on}, incident{" "}
          {claim.incident_date} in {claim.incident_location}
        </p>
        <h3>Decision</h3>
        <Decision claim={claim} />
        {claim.status === "awaiting_sign_off" && (
          <>
            <h3>Waiting for sign-off</h3>
            <p className="muted">
              A payout over $1,000.00 is paid only after a handler signs off.
            </p>
            <SignOff claim={claim} onDone={reload} />
          </>
        )}
      </section>
      <StepsPanel steps={steps} />
      <section className="panel">
        <h2>The claim</h2>
        <p>{claim.story}</p>
        <h3>Items claimed</h3>
        <table>
          <tbody>
            {claim.items.map((item) => (
              <tr key={item.description}>
                <td>{item.description}</td>
                <td className="mono">{money(item.amount)}</td>
              </tr>
            ))}
            <tr>
              <th>Total claimed</th>
              <td className="mono">{money(claim.amount_claimed)}</td>
            </tr>
          </tbody>
        </table>
        <h3>Documents</h3>
        {claim.documents.map((document) => (
          <article className="document" key={document.name}>
            <h4>{document.name}</h4>
            <p>{document.content}</p>
          </article>
        ))}
      </section>
      <ClaimContext claim={claim} />
    </>
  );
}

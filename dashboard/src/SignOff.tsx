import { useState } from "react";
import { listHandlers, signOff, type Claim } from "./api";
import { money } from "./format";
import { LoadError } from "./LoadError";
import { useLoad } from "./useLoad";

export function SignOff({
  claim,
  onDone,
}: Readonly<{ claim: Claim; onDone: () => void }>) {
  const { data: handlers, error: loadError, reload } = useLoad(listHandlers);
  const [chosen, setChosen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (loadError && !handlers) {
    return <LoadError what="the handlers" error={loadError} retry={reload} />;
  }
  if (!handlers || claim.payout === null) return null;

  const approvers = handlers.filter((h) => h.can_approve_over_limit);
  const handlerId = chosen || (approvers.at(0)?.handler_id ?? "");

  const submit = () => {
    setBusy(true);
    void signOff(claim.claim_id, handlerId)
      .then(onDone)
      .catch((failure: unknown) => {
        setError(failure instanceof Error ? failure.message : "Failed");
      })
      .then(() => {
        setBusy(false);
      });
  };

  return (
    <div className="signoff">
      <label>
        Handler{" "}
        <select
          value={handlerId}
          onChange={(event) => {
            setChosen(event.target.value);
          }}
        >
          {approvers.map((handler) => (
            <option key={handler.handler_id} value={handler.handler_id}>
              {handler.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={submit}>
        Sign off and pay {money(claim.payout)}
      </button>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

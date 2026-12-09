import { useState } from "react";
import { getUsage, type Usage } from "./api";
import { preciseMoney, tokens } from "./format";
import { useLoad } from "./useLoad";

const REFRESH_MS = 3000;

function Figures({ usage }: Readonly<{ usage: Usage }>) {
  return (
    <dl>
      <dt>Tokens</dt>
      <dd>
        <span className="mono">{tokens(usage.total_tokens)}</span>
        <span className="muted">
          {" "}
          ({tokens(usage.input_tokens)} in, {tokens(usage.output_tokens)} out)
        </span>
      </dd>
      <dt>Cost so far</dt>
      <dd className="mono">{preciseMoney(usage.cost)}</dd>
      <dt>Claims worked</dt>
      <dd className="mono">{usage.claims_worked}</dd>
      <dt>Per claim</dt>
      <dd>
        <span className="mono">{tokens(usage.average_tokens_per_claim)}</span>{" "}
        tokens,{" "}
        <span className="mono">
          {preciseMoney(usage.average_cost_per_claim)}
        </span>
      </dd>
      <dt>Rest of queue</dt>
      <dd>
        about{" "}
        <span className="mono">
          {preciseMoney(usage.estimated_cost_to_clear_queue)}
        </span>
      </dd>
    </dl>
  );
}

export function TokenPanel() {
  const { data, error } = useLoad(getUsage, REFRESH_MS);
  const [open, setOpen] = useState(true);

  let body = <p className="muted">Loading token costs</p>;
  if (error) body = <p className="muted">Token costs are unavailable.</p>;
  else if (data?.calls === 0) body = <p className="muted">No usage yet</p>;
  else if (data) body = <Figures usage={data} />;

  return (
    <aside className="rail" aria-label="Token economics">
      <section className="token-panel">
        <div className="token-head">
          <h2>Token economics</h2>
          <button
            type="button"
            className="quiet"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? "Hide" : "Show"}
          </button>
        </div>
        {open && body}
      </section>
    </aside>
  );
}

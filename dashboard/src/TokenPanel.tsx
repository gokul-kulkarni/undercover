import { getUsage, type Usage } from "./api";
import { preciseMoney, tokens } from "./format";
import { useLoad } from "./useLoad";

const REFRESH_MS = 3000;

function Figures({ usage }: Readonly<{ usage: Usage }>) {
  return (
    <dl>
      <div>
        <dt>Tokens</dt>
        <dd>
          <span className="mono">{tokens(usage.total_tokens)}</span>
          <span className="muted detail">
            {" "}
            ({tokens(usage.input_tokens)} in, {tokens(usage.output_tokens)} out)
          </span>
        </dd>
      </div>
      <div>
        <dt>Cost so far</dt>
        <dd className="mono">{preciseMoney(usage.cost)}</dd>
      </div>
      <div className="detail">
        <dt>Claims worked</dt>
        <dd className="mono">{usage.claims_worked}</dd>
      </div>
      <div className="detail">
        <dt>Per claim</dt>
        <dd>
          <span className="mono">{tokens(usage.average_tokens_per_claim)}</span>{" "}
          tokens,{" "}
          <span className="mono">
            {preciseMoney(usage.average_cost_per_claim)}
          </span>
        </dd>
      </div>
      <div className="detail">
        <dt>Rest of queue</dt>
        <dd>
          about{" "}
          <span className="mono">
            {preciseMoney(usage.estimated_cost_to_clear_queue)}
          </span>
        </dd>
      </div>
    </dl>
  );
}

export function TokenPanel() {
  const { data, error } = useLoad(getUsage, REFRESH_MS);

  let body = <span className="muted">Loading token costs</span>;
  if (error) body = <span className="muted">Token costs are unavailable.</span>;
  else if (data?.calls === 0)
    body = <span className="muted">No usage yet</span>;
  else if (data) body = <Figures usage={data} />;

  return (
    <aside className="tokenbar" aria-label="Token economics">
      <h2>Token economics</h2>
      {body}
    </aside>
  );
}

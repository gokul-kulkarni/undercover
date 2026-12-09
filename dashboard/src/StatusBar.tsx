import { getSummary, type Status } from "./api";
import { DECISION_LABELS, money, STATUS_LABELS } from "./format";
import { useLoad } from "./useLoad";

const REFRESH_MS = 3000;
const ORDER: Status[] = [
  "waiting",
  "in_progress",
  "awaiting_sign_off",
  "decided",
];

export function StatusBar() {
  const { data, error } = useLoad(getSummary, REFRESH_MS);

  const spoken =
    data && !error
      ? ORDER.map(
          (status) =>
            `${String(data.by_status[status])} ${STATUS_LABELS[status]}`,
        ).join(", ")
      : "";

  let content = <span className="muted">Loading claim status</span>;
  if (error) {
    content = <span className="muted">Claim status is unavailable.</span>;
  } else if (data) {
    const counts = ORDER.map((status) => data.by_status[status]);
    const label = ORDER.map(
      (status, i) => `${String(counts[i])} ${STATUS_LABELS[status]}`,
    ).join(", ");
    content = (
      <>
        <div className="states">
          {ORDER.map((status) => (
            <span key={status} className={`chip ${status}`}>
              <span className="mono">{data.by_status[status]}</span>{" "}
              <span>{STATUS_LABELS[status]}</span>
            </span>
          ))}
        </div>
        <div className="progress" role="img" aria-label={label}>
          {ORDER.map((status) => (
            <span
              key={status}
              className={`segment ${status}`}
              style={{
                width: `${String(data.total ? (data.by_status[status] / data.total) * 100 : 0)}%`,
              }}
            />
          ))}
        </div>
        <div className="figures">
          {(["approve", "decline", "refer"] as const).map((decision) => (
            <span key={decision}>
              <span className="mono">{data.by_decision[decision]}</span>{" "}
              {DECISION_LABELS[decision].toLowerCase()}
            </span>
          ))}
          <span>
            Paid <span className="mono">{money(data.paid_total)}</span>
          </span>
          <span>
            Waiting for sign-off{" "}
            <span className="mono">{money(data.awaiting_sign_off_total)}</span>
          </span>
        </div>
      </>
    );
  }

  return (
    <div className="statusbar-wrap">
      <section className="statusbar" aria-label="Claim status">
        {content}
        <p className="sr-only" role="status">
          {spoken}
        </p>
      </section>
    </div>
  );
}

import type { Step } from "./api";

const KIND_LABELS: Record<Step["kind"], string> = {
  tool_call: "Call",
  tool_result: "Result",
  message: "Agent",
};
const PREVIEW_LENGTH = 140;

function StepLine({ step }: Readonly<{ step: Step }>) {
  const long = step.content.length > PREVIEW_LENGTH;
  return (
    <li>
      <span className="kind mono">{KIND_LABELS[step.kind]}</span>
      {long ? (
        <details>
          <summary>{step.content.slice(0, PREVIEW_LENGTH)}...</summary>
          {step.content}
        </details>
      ) : (
        step.content
      )}
    </li>
  );
}

export function StepsPanel({ steps }: Readonly<{ steps: Step[] }>) {
  return (
    <section className="panel">
      <h2>What the agent did</h2>
      <div role="log" aria-label="Agent steps">
        {steps.length === 0 ? (
          <p className="muted">No steps yet.</p>
        ) : (
          <ol className="steps">
            {steps.map((step) => (
              <StepLine key={step.id} step={step} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

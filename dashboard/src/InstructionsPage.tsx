import { getInstructions } from "./api";
import { useLoad } from "./useLoad";

export function InstructionsPage() {
  const { data, error } = useLoad(getInstructions);
  if (error) return <p className="notice">Could not load: {error}</p>;
  if (!data) return <p className="notice">Loading the instructions</p>;

  return (
    <section className="panel">
      <h2>The agent&apos;s instructions</h2>
      <p className="muted">
        Read only. The agent also gets the policy wording with these.
      </p>
      <p className="instructions">{data.text}</p>
    </section>
  );
}

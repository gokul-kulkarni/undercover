import { getInstructions } from "./api";
import { LoadError } from "./LoadError";
import { useLoad } from "./useLoad";

export function InstructionsPage() {
  const { data, error, reload } = useLoad(getInstructions);
  if (error) {
    return <LoadError what="the instructions" error={error} retry={reload} />;
  }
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

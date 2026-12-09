export function LoadError({
  what,
  error,
  retry,
}: Readonly<{ what: string; error: string; retry: () => void }>) {
  return (
    <p className="notice" role="alert">
      Could not load {what}: {error}.{" "}
      <button type="button" onClick={retry}>
        Try again
      </button>
    </p>
  );
}

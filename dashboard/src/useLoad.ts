import { useEffect, useState } from "react";

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  reload: () => void;
}

export function useLoad<T>(
  load: () => Promise<T>,
  pollMs: number | null = null,
  settled: (data: T) => boolean = () => false,
): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const polling = pollMs !== null && !(data !== null && settled(data));

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      load()
        .then((loaded) => {
          if (!cancelled) {
            setData(loaded);
            setError(null);
          }
        })
        .catch((failure: unknown) => {
          if (!cancelled) {
            setError(failure instanceof Error ? failure.message : "Failed");
          }
        });
    };
    run();
    const timer = polling ? setInterval(run, pollMs) : undefined;
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [load, polling, pollMs, version]);

  return {
    data,
    error,
    reload: () => {
      setVersion((v) => v + 1);
    },
  };
}

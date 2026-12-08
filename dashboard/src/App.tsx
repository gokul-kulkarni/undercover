import { useEffect, useState } from "react";
import { ClaimPage } from "./ClaimPage";
import { QueuePage } from "./QueuePage";

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => {
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", update);
    return () => {
      window.removeEventListener("hashchange", update);
    };
  }, []);
  return hash;
}

function useBackendStatus() {
  const [status, setStatus] = useState("checking");
  useEffect(() => {
    void fetch("/api/health")
      .then((response) => (response.ok ? "up" : "down"))
      .catch(() => "down")
      .then(setStatus);
  }, []);
  return status;
}

export function App() {
  const hash = useHash();
  const backend = useBackendStatus();
  const claimId = /^#\/claims\/(.+)$/.exec(hash)?.[1];

  return (
    <>
      <header>
        <a href="#/" className="brand">
          UnderCover
        </a>
        <span className="tagline">Claims, worked straight through.</span>
        <span className="mono backend">Backend: {backend}</span>
      </header>
      <main>
        {claimId ? <ClaimPage key={claimId} id={claimId} /> : <QueuePage />}
      </main>
    </>
  );
}

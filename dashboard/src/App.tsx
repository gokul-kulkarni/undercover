import { useEffect, useState } from "react";
import { ClaimPage } from "./ClaimPage";
import { InstructionsPage } from "./InstructionsPage";
import { QueuePage } from "./QueuePage";
import { StatusBar } from "./StatusBar";
import { TokenPanel } from "./TokenPanel";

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

  let page = <QueuePage />;
  if (hash === "#/instructions") page = <InstructionsPage />;
  else if (claimId) page = <ClaimPage key={claimId} id={claimId} />;

  return (
    <div className="shell">
      <StatusBar />
      <header>
        <a href="#/" className="brand">
          UnderCover
        </a>
        <span className="tagline">Claims, worked straight through.</span>
        <nav>
          <a href="#/">Queue</a>
          <a href="#/instructions">Instructions</a>
        </nav>
        <span className="mono backend">Backend: {backend}</span>
      </header>
      <main>{page}</main>
      <TokenPanel />
    </div>
  );
}

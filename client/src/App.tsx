import { useEffect, useState } from "react";

type Health = { status: string; timestamp: string };

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Health>;
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <main className="container">
      <h1>Helpdesk</h1>
      <p>AI-powered ticket management</p>
      <section className="card">
        <h2>API status</h2>
        {error && <p className="error">Server unreachable: {error}</p>}
        {!error && !health && <p>Checking…</p>}
        {health && (
          <p className="ok">
            {health.status} — {new Date(health.timestamp).toLocaleTimeString()}
          </p>
        )}
      </section>
    </main>
  );
}

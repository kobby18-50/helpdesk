import { useSession } from "../lib/auth-client";

export function HomePage() {
  const { data: session } = useSession();

  return (
    <>
      <h1>Welcome, {session?.user.name}</h1>
      <p>AI-powered ticket management</p>
    </>
  );
}

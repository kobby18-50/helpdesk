import { useSession } from "@/lib/auth-client";

export function HomePage() {
  const { data: session } = useSession();

  return (
    <>
      <h1 className="font-heading text-2xl font-semibold">Welcome, {session?.user.name}</h1>
      <p className="mt-2 text-muted-foreground">AI-powered ticket management</p>
    </>
  );
}

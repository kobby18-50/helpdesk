import { LogOutIcon } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signOut, useSession } from "@/lib/auth-client";

export function Layout() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <>
      <header className="flex items-center justify-between border-b bg-background px-6 py-3">
        <Link to="/" className="text-lg font-semibold">
          Helpdesk
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">{session?.user.name}</span>
          <Button variant="outline" onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? <Spinner data-icon="inline-start" /> : <LogOutIcon data-icon="inline-start" />}
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </>
  );
}

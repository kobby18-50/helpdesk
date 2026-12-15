import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router";
import { signOut, useSession } from "../lib/auth-client";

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
      <header className="navbar">
        <Link to="/" className="brand">
          Helpdesk
        </Link>
        <div className="navbar-user">
          <span>{session?.user.name}</span>
          <button type="button" className="button secondary" onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}

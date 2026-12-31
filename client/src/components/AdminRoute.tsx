import { Navigate, Outlet } from "react-router";
import { Roles } from "core";
import { useSession } from "@/lib/auth-client";

/**
 * Renders child routes only for admins; other signed-in users go to the home page.
 * Nest inside ProtectedRoute, which handles loading and signed-out users.
 * This only hides UI - admin-only API routes must also check the role on the server.
 */
export function AdminRoute() {
  const { data: session } = useSession();

  if (session?.user.role !== Roles.ADMIN) return <Navigate to="/" replace />;
  return <Outlet />;
}

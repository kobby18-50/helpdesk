import { Navigate, Outlet, useLocation } from "react-router";
import { LayoutSkeleton } from "@/components/LayoutSkeleton";
import { useSession } from "@/lib/auth-client";

/** Renders child routes only for signed-in users; otherwise redirects to /login. */
export function ProtectedRoute() {
  const { data: session, isPending } = useSession();
  const location = useLocation();

  if (isPending) return <LayoutSkeleton />;
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Wraps every /admin page. Anyone who isn't a signed-in admin is sent to the
 * access-code page first, before they can reach a login or sign-up form.
 */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user || user.role !== "admin") {
    return <Navigate to="/admin-access" replace />;
  }
  return <>{children}</>;
}

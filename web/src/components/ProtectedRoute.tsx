import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ redirectTo: location.pathname }} />;
  }
  // Admins only see the admin area (and their own account security page).
  if (user.role === "admin") {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
}

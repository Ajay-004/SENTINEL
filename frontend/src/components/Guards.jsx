import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, FullScreenLoader } from "./ui";

function SessionProblem({ message }) {
  const { logout, refreshProfile } = useAuth();
  const [retrying, setRetrying] = React.useState(false);
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--bg)] p-5">
      <div className="nb-card max-w-md p-6 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--yellow)]">
          <ShieldAlert size={26} />
        </div>
        <h1 className="display mt-4 text-2xl font-black">Session verification failed</h1>
        <p className="mt-2 text-sm font-medium nb-muted">{message}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            variant="primary"
            icon={RefreshCw}
            loading={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await refreshProfile();
              } finally {
                setRetrying(false);
              }
            }}
          >
            Retry
          </Button>
          <Button icon={LogOut} onClick={logout}>
            Sign out
          </Button>
        </div>
        <p className="mt-4 text-xs font-semibold nb-muted">
          Make sure the Sentinel API is running and reachable at the configured API URL.
        </p>
      </div>
    </div>
  );
}

function ProtectedRoute({ admin = false }) {
  const { loading, verifying, firebaseUser, profile, error } = useAuth();
  const location = useLocation();

  if (loading || verifying) {
    return <FullScreenLoader label={admin ? "Opening admin console…" : "Preparing your workspace…"} />;
  }
  if (!firebaseUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!profile) return <SessionProblem message={error || "Your account could not be verified."} />;
  if (admin && profile.role !== "admin") return <Navigate to="/app/assistant" replace />;
  return <Outlet />;
}

export function EmployeeRoutes() {
  return <ProtectedRoute />;
}

export function AdminRoutes() {
  return <ProtectedRoute admin />;
}

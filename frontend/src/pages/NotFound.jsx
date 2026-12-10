import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Home, SearchX } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import Logo from "../components/Logo";
import { Button, Card } from "../components/ui";

export default function NotFound() {
  const navigate = useNavigate();
  const { firebaseUser, profile } = useAuth();
  const home = firebaseUser ? (profile?.role === "admin" ? "/admin/documents" : "/app/assistant") : "/";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[var(--bg)]">
      <div className="nb-grid absolute inset-0 opacity-60" />
      <div className="nb-dots absolute inset-0 opacity-30" />
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo size={40} subtitle="Secure enclave" />
        </Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 grid flex-1 place-items-center px-5 py-10">
        <Card className="w-full max-w-lg p-7 text-center sm:p-10">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-[1.4rem] border-[3px] border-[var(--border)] bg-[var(--yellow)] shadow-[var(--shadow)]">
            <SearchX size={36} strokeWidth={2.4} />
          </div>
          <p className="mt-5 text-[0.62rem] font-black uppercase tracking-[0.24em] nb-muted">Error 404</p>
          <h1 className="display mt-1 text-4xl font-black tracking-tight sm:text-5xl">Page not found</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm font-medium leading-relaxed nb-muted">
            This route is not part of the Sentinel enclave. It may have moved, or the link is incorrect.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="primary" icon={Home} onClick={() => navigate(home)}>
              {firebaseUser ? "Back to workspace" : "Back to home"}
            </Button>
            <Button icon={ArrowLeft} onClick={() => navigate(-1)}>
              Go back
            </Button>
          </div>
          <div className="mt-6 flex items-center justify-center gap-1.5 border-t-2 border-[var(--border-soft)] pt-4">
            <span className="h-2 w-2 rounded-full bg-[var(--lime)]" />
            <span className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">Secure enclave · route rejected</span>
          </div>
        </Card>
      </main>
    </div>
  );
}

import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Database, LockKeyhole, Zap } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import Logo, { LogoMark } from "../components/Logo";

export default function Landing() {
  const { profile } = useAuth();
  const dashboard = profile?.role === "admin" ? "/admin/documents" : "/app/assistant";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)]">
      <header className="relative z-30 shrink-0 border-b-[3px] border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur">
        <div className="mx-auto flex h-[74px] max-w-7xl items-center justify-between gap-4 px-4">
          <Link to="/" aria-label="Sentinel home" className="shrink-0">
            <Logo size={46} subtitle={null} />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {profile ? (
              <Link to={dashboard} className="nb-btn nb-btn-primary !px-3 !py-2 !text-[0.66rem] sm:!px-4">
                Open dashboard
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <section className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden no-scrollbar">
        <div className="absolute -left-24 top-20 h-72 w-72 rounded-full bg-[var(--violet)]/20 blur-3xl" />
        <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-[var(--cyan)]/20 blur-3xl" />
        <div className="relative mx-auto grid min-h-full max-w-7xl items-center gap-10 px-4 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:py-14">
          <div className="flex flex-col justify-center">
            
            <h1 className="display max-w-2xl text-4xl font-black leading-[0.95] min-[380px]:text-5xl sm:text-6xl lg:text-7xl">
              Every answer.
              <span className="relative mx-2 inline-block">
                <span className="relative z-10 text-[var(--ink)]">Verified.</span>
                
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base font-medium leading-relaxed nb-muted sm:text-lg">
              Sentinel turns your private handbook into a role-aware AI assistant. Employees get fast answers with
              exact page citations. Admins keep control of access, versions, and knowledge gaps.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={profile ? dashboard : "/signup"} className="nb-btn nb-btn-primary !px-6 !py-3.5">
                {profile ? "Go to workspace" : "Create employee account"} <ArrowRight size={17} />
              </Link>
              
            </div>
            <div className="mt-8 grid max-w-lg grid-cols-3 gap-2">
              {[
                ["Private", "Local PDF vault"],
                ["Role-aware", "Server-side ACL"],
                ["Page proof", "Rendered citations"],
              ].map(([title, sub]) => (
                <div key={title} className="rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 shadow-[3px_3px_0_var(--shadow-color)]">
                  <p className="text-[0.64rem] font-black uppercase tracking-wide">{title}</p>
                  <p className="mt-0.5 text-[0.6rem] font-semibold nb-muted">{sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mx-auto flex w-full max-w-[520px] items-center justify-center py-4 sm:py-6">
            <div className="relative aspect-square w-full max-w-[300px] min-[380px]:max-w-[340px] sm:max-w-[440px]">
              <div className="absolute inset-6 rounded-full border-2 border-dashed border-[var(--border-soft)] nb-ring" />
              <div className="absolute inset-16 rounded-full border-2 border-dashed border-[var(--border-soft)] nb-ring" style={{ animationDirection: "reverse", animationDuration: "34s" }} />
              <div className="absolute inset-0 grid place-items-center">
                <div
                  className="relative grid h-44 w-44 place-items-center rounded-[2rem] border-4 border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)] nb-glow"
                  style={{ transform: "rotate(-8deg)" }}
                >
                  <LogoMark size={128} className="relative z-10" />
                  <span className="absolute -right-3 -top-3 z-20 grid h-10 w-10 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--lime)] text-[#111] shadow-[3px_3px_0_var(--shadow-color)]">
                    <LockKeyhole size={18} />
                  </span>
                  <span className="absolute -bottom-4 -left-4 z-20 grid h-11 w-11 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--cyan)] text-[#111] shadow-[3px_3px_0_var(--shadow-color)]">
                    <Database size={18} />
                  </span>
                </div>
              </div>
              <div className="nb-card-sm absolute -left-2 top-6 hidden max-w-[180px] -rotate-6 p-3 nb-float sm:block">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--lime)] ring-2 ring-[var(--border)]" />
                  <p className="text-[0.6rem] font-black uppercase tracking-wide">Citation verified</p>
                </div>
                <p className="mt-1 text-xs font-bold">Leave Policy · Page 14</p>
              </div>
              <div className="nb-card-sm absolute -right-2 top-24 hidden max-w-[170px] rotate-3 p-3 nb-float sm:block" style={{ animationDelay: "1.2s" }}>
                <div className="flex items-center gap-2">
                  <LockKeyhole size={13} />
                  <p className="text-[0.6rem] font-black uppercase tracking-wide">Access scope</p>
                </div>
                <p className="mt-1 text-xs font-bold">HR department only</p>
              </div>
              <div className="nb-card-sm absolute bottom-8 left-4 hidden max-w-[200px] rotate-2 p-3 nb-float sm:block" style={{ animationDelay: "2s" }}>
                <p className="text-[0.6rem] font-black uppercase tracking-wide nb-muted">Grounded answer</p>
                <p className="mt-1 text-xs font-bold leading-snug">Eligible after 90 days of continuous service.</p>
              </div>
              <div className="nb-card-sm absolute bottom-16 right-0 hidden max-w-[160px] -rotate-3 p-3 nb-float sm:block" style={{ animationDelay: "0.6s" }}>
                <div className="flex items-center gap-1.5">
                  <Zap size={14} className="text-[var(--violet)]" />
                  <p className="text-[0.58rem] font-black uppercase tracking-wide">Response</p>
                </div>
                <p className="display mt-1 text-xl font-black">1.2s</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

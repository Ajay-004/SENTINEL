import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  CheckCheck,
  ChevronRight,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  MessagesSquare,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { relativeTime } from "../lib/format";
import ThemeToggle from "./ThemeToggle";
import Logo from "./Logo";
import { Avatar, Badge, cn, Spinner } from "./ui";

const EMPLOYEE_NAV = [
  {
    label: "Workspace",
    items: [
      { to: "/app/assistant", label: "Ask Sentinel", icon: MessageSquareText },
      { to: "/app/conversations", label: "Conversations", icon: MessagesSquare },
    ],
  },
];

const ADMIN_NAV = [
  {
    label: "Admin console",
    items: [
      { to: "/admin/documents", label: "Documents", icon: Files },
      { to: "/admin/overview", label: "Knowledge Operations", icon: LayoutDashboard },
      { to: "/admin/insights", label: "Issues & Analytics", icon: BarChart3 },
      { to: "/admin/employees", label: "Users", icon: Users },
    ],
  },
  {
    label: "Admin testing",
    items: [
      { to: "/admin/assistant", label: "Assistant", icon: MessageSquareText },
      { to: "/admin/conversations", label: "Conversations", icon: MessagesSquare },
    ],
  },
];

function Brand({ compact = false }) {
  return <Logo size={44} compact={compact} subtitle="AI Knowledge OS" />;
}

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-all",
          isActive
            ? "border-[var(--border)] bg-[var(--lime)] text-[#111] shadow-[3px_3px_0_var(--shadow-color)]"
            : "border-transparent text-[var(--ink-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-2)]",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              "grid h-7 w-7 place-items-center rounded-lg border-2",
              isActive ? "border-[#111] bg-white/60" : "border-[var(--border-soft)] bg-[var(--surface-2)]",
            )}
          >
            <Icon size={15} />
          </span>
          <span className="flex-1">{item.label}</span>
          <ChevronRight size={14} className={cn("opacity-0 transition-opacity", isActive && "opacity-100")} />
        </>
      )}
    </NavLink>
  );
}

function HeaderNavItem({ item }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-[0.68rem] font-black uppercase tracking-wide transition-all",
          isActive
            ? "border-[var(--border)] bg-[var(--lime)] text-[#111] shadow-[2px_2px_0_var(--shadow-color)]"
            : "border-transparent text-[var(--ink-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-2)]",
        )
      }
    >
      <Icon size={13} />
      <span className="whitespace-nowrap">{item.label}</span>
    </NavLink>
  );
}

function SidebarContent({ variant, onNavigate }) {
  const nav = variant === "admin" ? ADMIN_NAV : EMPLOYEE_NAV;
  const { profile, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col">
      <div className="border-b-[3px] border-[var(--border)] px-4 py-4">
        <Brand />
      </div>
      <div className="nb-scroll flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-5">
          {nav.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[0.58rem] font-black uppercase tracking-[0.2em] nb-muted">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavItem key={item.to} item={item} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          ))}
        </div>
        {isAdmin && variant !== "admin" ? (
          <div className="mt-5">
            <NavLink
              to="/admin/documents"
              onClick={onNavigate}
              className="flex items-center justify-between gap-2 rounded-xl border-[3px] border-[var(--border)] bg-[var(--cyan)] px-3 py-2.5 text-xs font-black uppercase tracking-wide text-[#111] shadow-[var(--shadow-sm)]"
            >
              Admin console
              <ArrowUpRight size={15} />
            </NavLink>
          </div>
        ) : null}
      </div>
      <div className="border-t-[3px] border-[var(--border)] p-3">
        <div className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3">
          <div className="flex items-center gap-2.5">
            <Avatar name={profile?.name} email={profile?.email} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold">{profile?.name || "Employee"}</p>
              <p className="truncate text-[0.65rem] font-semibold nb-muted">{profile?.email}</p>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge tone={isAdmin ? "magenta" : "cyan"}>{isAdmin ? "Admin" : "Employee"}</Badge>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
              className="inline-flex items-center gap-1 text-[0.65rem] font-black uppercase tracking-wide text-[var(--danger)] hover:underline"
            >
              <LogOut size={12} /> Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ items: [], unread: 0 });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const panelRef = useRef(null);

  async function load() {
    setLoading(true);
    try {
      const data = await api("/api/admin/notifications?limit=20");
      setState({ items: data.items || [], unread: data.unread || 0 });
    } catch {
      setState({ items: [], unread: 0 });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 45000);
    return () => clearInterval(interval);
  }, []);

  async function markRead(item) {
    try {
      if (!item.read) await api(`/api/admin/notifications/${item.id}/read`, { method: "POST" });
      setState((current) => ({
        unread: Math.max(0, current.unread - (item.read ? 0 : 1)),
        items: current.items.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)),
      }));
    } catch {
      /* ignore */
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  }

  async function markAll() {
    try {
      await api("/api/admin/notifications/read-all", { method: "POST" });
      setState((current) => ({
        unread: 0,
        items: current.items.map((entry) => ({ ...entry, read: true })),
      }));
    } catch {
      /* ignore */
    }
  }

  async function removeOne(item) {
    try {
      await api(`/api/admin/notifications/${item.id}`, { method: "DELETE" });
      setState((current) => ({
        unread: Math.max(0, current.unread - (item.read ? 0 : 1)),
        items: current.items.filter((entry) => entry.id !== item.id),
      }));
    } catch {
      /* ignore */
    }
  }

  async function clearAll() {
    if (state.items.length === 0) return;
    if (!window.confirm("Clear all notifications?")) return;
    try {
      await api("/api/admin/notifications", { method: "DELETE" });
      setState({ items: [], unread: 0 });
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-10 w-10 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]"
        aria-label="Notifications"
      >
        <Bell size={18} />
        {state.unread > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[var(--border)] bg-[var(--danger)] px-1 text-[0.6rem] font-black text-white">
            {state.unread > 9 ? "9+" : state.unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-30 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            ref={panelRef}
            className="nb-card-sm fixed inset-x-3 top-[76px] z-40 w-auto overflow-hidden sm:absolute sm:inset-auto sm:right-0 sm:mt-2 sm:w-[min(20rem,calc(100vw-2rem))]"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--border)] bg-[var(--surface-2)] px-3 py-2">
              <p className="text-xs font-black uppercase tracking-[0.14em]">Notifications</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAll}
                  className="inline-flex items-center gap-1 text-[0.62rem] font-black uppercase tracking-wide text-[var(--violet)] hover:underline"
                >
                  <CheckCheck size={12} /> Read all
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={state.items.length === 0}
                  className="inline-flex items-center gap-1 text-[0.62rem] font-black uppercase tracking-wide text-[var(--danger)] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={12} /> Clear all
                </button>
              </div>
            </div>
            <div className="nb-scroll max-h-80 overflow-y-auto">
              {loading ? (
                <div className="p-4">
                  <Spinner label="Loading" />
                </div>
              ) : state.items.length === 0 ? (
                <p className="p-4 text-sm font-semibold nb-muted">No notifications yet.</p>
              ) : (
                state.items.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-start gap-1 border-b-2 border-[var(--border-soft)] px-2 py-2.5 transition-colors hover:bg-[var(--surface-2)]",
                      !item.read && "bg-[var(--yellow)]/20",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => markRead(item)}
                      className="min-w-0 flex-1 px-1 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold">{item.title}</p>
                        {!item.read ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--danger)]" /> : null}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[0.7rem] font-medium nb-muted">{item.body}</p>
                      <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide nb-muted">
                        {relativeTime(item.createdAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOne(item)}
                      aria-label={`Delete notification: ${item.title}`}
                      title="Delete notification"
                      className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 border-transparent text-[var(--danger)] transition-colors hover:border-[var(--border)] hover:bg-[var(--surface)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function AppShell({ variant = "employee" }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { profile, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const nav = variant === "admin" ? ADMIN_NAV : EMPLOYEE_NAV;
  const current = nav.flatMap((group) => group.items).find((item) => location.pathname.startsWith(item.to));

  useEffect(() => {
    setSidebarOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (media.matches) setSidebarOpen(false);
    };
    closeOnDesktop();
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/55 backdrop-blur-sm transition-opacity duration-300 md:hidden",
          sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[300px] max-w-[86vw] flex-col border-r-[3px] border-[var(--border)] bg-[var(--surface)] shadow-[12px_0_40px_rgba(0,0,0,0.28)] transition-transform duration-300 ease-out md:hidden",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label={`${variant === "admin" ? "Admin" : "Employee"} navigation`}
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
      >
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface-2)]"
          aria-label="Close sidebar"
          tabIndex={sidebarOpen ? 0 : -1}
        >
          <X size={16} />
        </button>
        <SidebarContent variant={variant} onNavigate={() => setSidebarOpen(false)} />
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b-[3px] border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur">
          <div className="flex h-[72px] items-center justify-between gap-3 px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] md:hidden"
                aria-label="Open sidebar"
                aria-expanded={sidebarOpen}
              >
                <Menu size={18} />
              </button>
              <div className="min-w-0">
                <p className="text-[0.58rem] font-black uppercase tracking-[0.2em] nb-muted">
                  {variant === "admin" ? "Admin console" : "Employee workspace"}
                </p>
                <h2 className="display truncate text-lg font-black">{current?.label || "Sentinel"}</h2>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              {isAdmin ? <NotificationBell /> : null}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((value) => !value)}
                  className="flex items-center gap-2 rounded-xl border-[3px] border-[var(--border)] bg-[var(--surface)] py-1 pl-1 pr-2 shadow-[var(--shadow-sm)] sm:pr-3"
                >
                  <Avatar name={profile?.name} email={profile?.email} size="sm" />
                  <span className="hidden max-w-[120px] truncate text-xs font-extrabold sm:block">
                    {profile?.name?.split(" ")[0] || "Profile"}
                  </span>
                </button>
                {profileOpen ? (
                  <>
                    <button
                      type="button"
                      aria-label="Close profile menu"
                      className="fixed inset-0 z-30 cursor-default"
                      onClick={() => setProfileOpen(false)}
                    />
                    <div className="nb-card-sm absolute right-0 z-40 mt-2 w-56 overflow-hidden">
                      <div className="border-b-2 border-[var(--border)] bg-[var(--surface-2)] p-3">
                        <p className="truncate text-sm font-extrabold">{profile?.name}</p>
                        <p className="truncate text-[0.68rem] font-semibold nb-muted">{profile?.email}</p>
                        <div className="mt-2">
                          <Badge tone={isAdmin ? "magenta" : "cyan"}>{profile?.role}</Badge>
                        </div>
                      </div>
                      {variant === "admin" ? (
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-bold hover:bg-[var(--surface-2)]"
                          onClick={() => navigate("/admin/profile")}
                        >
                          <UserRound size={14} /> My profile
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-bold text-[var(--danger)] hover:bg-[var(--surface-2)]"
                        onClick={async () => {
                          await logout();
                          navigate("/login");
                        }}
                      >
                        <LogOut size={14} /> Sign out
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
          <nav
            className="hidden border-t-2 border-[var(--border-soft)] md:block"
            aria-label={`${variant === "admin" ? "Admin" : "Employee"} sections`}
          >
            <div className="nb-scroll mx-auto flex w-full max-w-[1400px] items-center gap-1.5 overflow-x-auto px-3 py-2 sm:px-5">
              {nav.map((group, groupIndex) => (
                <React.Fragment key={group.label}>
                  {groupIndex > 0 ? (
                    <span
                      aria-hidden="true"
                      className="mx-1 h-5 w-px shrink-0 bg-[var(--border-soft)]"
                    />
                  ) : null}
                  {group.items.map((item) => (
                    <HeaderNavItem key={item.to} item={item} />
                  ))}
                </React.Fragment>
              ))}
              {isAdmin && variant !== "admin" ? (
                <>
                  <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-[var(--border-soft)]" />
                  <NavLink
                    to="/admin/documents"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-[var(--border)] bg-[var(--cyan)] px-2.5 py-1.5 text-[0.68rem] font-black uppercase tracking-wide text-[#111] shadow-[2px_2px_0_var(--shadow-color)]"
                  >
                    Admin console <ArrowUpRight size={13} />
                  </NavLink>
                </>
              ) : null}
            </div>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 sm:px-5 sm:py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

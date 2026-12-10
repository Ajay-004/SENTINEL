import React, { useEffect, useMemo, useState } from "react";
import { Download, Search, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { formatDate, formatNumber } from "../../lib/format";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Spinner,
} from "../../components/ui";

export default function AdminEmployees() {
  const { profile } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setUsers(await api("/api/admin/users"));
    } catch (caught) {
      setError(caught.message || "Could not load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (!needle) return true;
      return (
        String(user.name || "").toLowerCase().includes(needle) ||
        String(user.email || "").toLowerCase().includes(needle) ||
        String(user.department || "").toLowerCase().includes(needle) ||
        String(user.empId || "").toLowerCase().includes(needle)
      );
    });
  }, [users, search, roleFilter]);

  const stats = useMemo(() => {
    return {
      total: users.length,
      admins: users.filter((user) => user.role === "admin").length,
      active: users.filter((user) => user.active !== false).length,
      inactive: users.filter((user) => user.active === false).length,
    };
  }, [users]);

  function flash(message) {
    setNotice(message);
    setTimeout(() => setNotice(""), 3500);
  }

  function exportCsv() {
    const rows = filtered.length > 0 ? filtered : users;
    if (rows.length === 0) return;
    const escapeCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const header = ["Name", "Email", "Department", "Employee ID", "Role", "Status", "Joined", "Last login"];
    const lines = [header.join(",")].concat(
      rows.map((user) =>
        [
          user.name || "",
          user.email || "",
          user.department || "",
          user.empId || "",
          user.role || "",
          user.active === false ? "Inactive" : "Active",
          formatDate(user.createdAt),
          user.lastLoginAt ? formatDate(user.lastLoginAt) : "",
        ]
          .map(escapeCell)
          .join(","),
      ),
    );
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sentinel-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    flash(`Exported ${rows.length} user${rows.length === 1 ? "" : "s"} to CSV.`);
  }

  async function remove() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api(`/api/admin/users/${deleting.uid}`, { method: "DELETE" });
      setUsers((current) => current.filter((user) => user.uid !== deleting.uid));
      flash("Employee account deleted.");
      setDeleting(null);
    } catch (caught) {
      setError(caught.message || "Could not delete employee.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Access management"
        title="Users"
        description="View every employee who has signed in, including their latest login. Download the roster or remove an account."
        actions={
          <Button icon={Download} onClick={exportCsv} disabled={users.length === 0}>
            Download details
          </Button>
        }
      />

      {notice ? (
        <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-3 py-2 text-xs font-bold">{notice}</div>
      ) : null}
      {error ? <ErrorState title="Action failed" description={error} onRetry={() => setError("")} /> : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ["All accounts", stats.total, "violet"],
          ["Admins", stats.admins, "magenta"],
          ["Active", stats.active, "lime"],
          ["Deactivated", stats.inactive, "danger"],
        ].map(([label, value, tone]) => (
          <Card key={label} className="p-3">
            <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">{label}</p>
            <div className="mt-1 flex items-center justify-between">
              <p className="display text-2xl font-black">{formatNumber(value)}</p>
              <Badge tone={tone}>{label.split(" ")[0]}</Badge>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, department, employee ID…" className="!pl-9" />
          </div>
          <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="!w-auto">
            <option value="all">All roles</option>
            <option value="admin">Admins</option>
            <option value="employee">Employees</option>
          </Select>
        </div>
      </Card>

      {loading ? (
        <Card className="grid place-items-center p-10"><Spinner label="Loading users" /></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={Users}
            title={users.length === 0 ? "No users yet" : "No matching users"}
            description={
              users.length === 0
                ? "Employee details appear here automatically after they sign in with their work email."
                : "Try a different search or role filter."
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] text-[0.58rem] font-black uppercase tracking-[0.14em] nb-muted">
                  <th className="px-3 py-2.5">Employee</th>
                  <th className="px-3 py-2.5">Department</th>
                  <th className="px-3 py-2.5">Employee ID</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Joined</th>
                  <th className="px-3 py-2.5">Last login</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => {
                  const self = user.uid === profile?.uid;
                  return (
                    <tr key={user.uid} className="border-b-2 border-[var(--border-soft)] hover:bg-[var(--surface-2)]/60">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={user.name} email={user.email} size="sm" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-xs font-extrabold">
                              {user.name || "Employee"}
                              {self ? <span className="rounded bg-[var(--violet)] px-1 py-0.5 text-[0.5rem] font-black uppercase text-white">You</span> : null}
                            </p>
                            <p className="truncate text-[0.62rem] font-semibold nb-muted">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[0.68rem] font-bold">{user.department || "—"}</td>
                      <td className="px-3 py-3 text-[0.68rem] font-bold">{user.empId || "—"}</td>
                      <td className="px-3 py-3">
                        <Badge tone={user.role === "admin" ? "magenta" : "cyan"}>
                          {user.role === "admin" ? <ShieldCheck size={10} /> : <UserRound size={10} />}
                          {user.role}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={user.active === false ? "danger" : "lime"}>
                          {user.active === false ? "Inactive" : "Active"}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 text-[0.66rem] font-bold">{formatDate(user.createdAt)}</td>
                      <td className="px-3 py-3 text-[0.66rem] font-bold">
                        {user.lastLoginAt ? formatDate(user.lastLoginAt) : "—"}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            disabled={self}
                            onClick={() => setDeleting(user)}
                            className="nb-btn nb-btn-danger !px-2 !py-1.5 !text-[0.58rem]"
                            title={self ? "You cannot delete your own account" : "Delete account"}
                          >
                            <Trash2 size={12} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y-2 divide-[var(--border-soft)] lg:hidden">
            {filtered.map((user) => {
              const self = user.uid === profile?.uid;
              return (
                <div key={user.uid} className="p-3">
                  <div className="flex items-start gap-2.5">
                    <Avatar name={user.name} email={user.email} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold">
                        <span className="truncate">{user.name || "Employee"}</span>
                        {self ? <span className="shrink-0 rounded bg-[var(--violet)] px-1 py-0.5 text-[0.5rem] font-black uppercase text-white">You</span> : null}
                      </p>
                      <p className="truncate text-[0.62rem] font-semibold nb-muted">{user.email}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={user.role === "admin" ? "magenta" : "cyan"}>
                      {user.role === "admin" ? <ShieldCheck size={10} /> : <UserRound size={10} />}
                      {user.role}
                    </Badge>
                    <Badge tone={user.active === false ? "danger" : "lime"}>
                      {user.active === false ? "Inactive" : "Active"}
                    </Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2 text-[0.64rem] font-bold">
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Department</p>
                      <p className="truncate">{user.department || "—"}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Employee ID</p>
                      <p className="truncate">{user.empId || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Joined</p>
                      <p>{formatDate(user.createdAt)}</p>
                    </div>
                    <div>
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Last login</p>
                      <p>{user.lastLoginAt ? formatDate(user.lastLoginAt) : "—"}</p>
                    </div>
                  </div>
                  <div className="mt-2 border-t-2 border-[var(--border-soft)] pt-2">
                    <button
                      type="button"
                      disabled={self}
                      onClick={() => setDeleting(user)}
                      className="nb-btn nb-btn-danger w-full !px-2 !py-1.5 !text-[0.6rem]"
                      title={self ? "You cannot delete your own account" : "Delete account"}
                    >
                      <Trash2 size={12} /> Delete account
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete employee account?"
        description={`This removes ${deleting?.name || deleting?.email || "this account"} from Firebase Auth and MongoDB. Their conversations and queries may remain for audit history. This cannot be undone.`}
        confirmLabel="Delete account"
        loading={deleteBusy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

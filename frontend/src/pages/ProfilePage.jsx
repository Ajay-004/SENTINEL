import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  Building2,
  IdCard,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { formatDate } from "../lib/format";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
} from "../components/ui";

const DEPARTMENTS = [
  "Human Resources",
  "Engineering",
  "Finance",
  "Sales",
  "Marketing",
  "Operations",
  "Customer Support",
  "Legal",
  "IT",
  "General",
];

export default function ProfilePage() {
  const { profile, isAdmin, refreshProfile } = useAuth();
  const [form, setForm] = useState({ name: "", phone: "", department: "General", empId: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name || "",
      phone: profile.phone || "",
      department: profile.department || "General",
      empId: profile.empId || "",
    });
  }, [profile]);

  function update(field, value) {
    setSaved(false);
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function save(event) {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (!form.name.trim()) {
      setError("Your name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/auth/profile", {
        method: "PUT",
        body: {
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          department: form.department || null,
          empId: form.empId.trim() || null,
        },
      });
      await refreshProfile();
      setSaved(true);
    } catch (caught) {
      setError(caught.message || "Could not update your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Keep your employee details current so document access rules and analytics stay accurate."
      />

      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <Card className="overflow-hidden">
          <div className="relative border-b-[3px] border-[var(--border)] bg-[var(--violet)] p-5 text-white">
            <div className="nb-dots-bg absolute inset-0 opacity-20" />
            <div className="relative flex items-center gap-4">
              <Avatar name={profile?.name} email={profile?.email} size="lg" className="!border-white/80" />
              <div className="min-w-0">
                <h2 className="display truncate text-2xl font-black">{profile?.name || "Employee"}</h2>
                <p className="truncate text-xs font-semibold text-white/80">{profile?.email}</p>
                <div className="mt-2">
                  <Badge tone={isAdmin ? "magenta" : "lime"}>
                    {isAdmin ? <ShieldCheck size={11} /> : <UserRound size={11} />}
                    {profile?.role || "employee"}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-3 p-4">
            <div className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
              <Mail size={15} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">Email</p>
                <p className="truncate text-sm font-bold">{profile?.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
              <BadgeCheck size={15} className="shrink-0" />
              <div>
                <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">Account status</p>
                <p className="text-sm font-bold">{profile?.active === false ? "Deactivated" : "Active"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
              <KeyRound size={15} className="shrink-0" />
              <div>
                <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">Member since</p>
                <p className="text-sm font-bold">{formatDate(profile?.createdAt)}</p>
              </div>
            </div>
            <Link
              to={isAdmin ? "/admin/overview" : "/app/assistant"}
              className="nb-btn w-full !py-2.5 !text-[0.68rem]"
            >
              {isAdmin ? "Open admin console" : "Back to workspace"}
            </Link>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="display text-xl font-black">Employee details</h2>
            <p className="mt-0.5 text-xs font-medium nb-muted">
              Department is used for document access. Email and role are managed by the server.
            </p>
            <form onSubmit={save} className="mt-4 space-y-3.5">
              <Field label="Full name" required>
                <div className="relative">
                  <UserRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                  <Input value={form.name} onChange={(event) => update("name", event.target.value)} className="!pl-10" required />
                </div>
              </Field>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Employee ID">
                  <div className="relative">
                    <IdCard size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                    <Input value={form.empId} onChange={(event) => update("empId", event.target.value)} className="!pl-10" placeholder="EMP-1042" />
                  </div>
                </Field>
                <Field label="Phone">
                  <div className="relative">
                    <Phone size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                    <Input value={form.phone} onChange={(event) => update("phone", event.target.value)} className="!pl-10" placeholder="+91 98765 43210" />
                  </div>
                </Field>
              </div>
              <Field label="Department">
                <div className="relative">
                  <Building2 size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                  <Select value={form.department} onChange={(event) => update("department", event.target.value)} className="!pl-10">
                    {DEPARTMENTS.map((department) => (
                      <option key={department} value={department}>{department}</option>
                    ))}
                  </Select>
                </div>
              </Field>
              {error ? (
                <p className="rounded-lg border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-2.5 py-1.5 text-xs font-bold text-[var(--danger)]">
                  {error}
                </p>
              ) : null}
              {saved ? (
                <p className="rounded-lg border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-2.5 py-1.5 text-xs font-bold">
                  Profile updated successfully.
                </p>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" variant="primary" icon={Save} loading={saving}>
                  Save changes
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <LockKeyhole size={17} />
              <h2 className="display text-lg font-black">Server-enforced account</h2>
            </div>
            <p className="mt-1 text-xs font-medium leading-relaxed nb-muted">
              Your browser never decides your role. Sentinel verifies your Firebase ID token on every request and reads
              your role and department from MongoDB. Role changes are performed by an authorized administrator and
              recorded in the audit log.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(profile?.permissions || []).map((permission) => (
                <Badge key={permission} tone="surface">{permission}</Badge>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

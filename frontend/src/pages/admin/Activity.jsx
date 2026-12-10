import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity as ActivityIcon,
  Download,
  FileText,
  Filter,
  GitBranch,
  LifeBuoy,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCog,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, formatNumber, humanize, relativeTime } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
} from "../../components/ui";

const CATEGORIES = [
  { key: "all", label: "All activity" },
  { key: "user", label: "Accounts & access" },
  { key: "document", label: "Documents" },
  { key: "settings", label: "Security settings" },
  { key: "unanswered", label: "Knowledge gaps" },
];

function actionIcon(action = "") {
  if (action.startsWith("user.")) return UserCog;
  if (action === "document.uploaded") return UploadCloud;
  if (action === "document.new_version") return GitBranch;
  if (action === "document.retry") return RotateCcw;
  if (action === "document.deleted") return Trash2;
  if (action === "document.downloaded") return Download;
  if (action === "document.updated") return FileText;
  if (action.startsWith("settings.")) return Settings2;
  if (action.startsWith("unanswered.")) return LifeBuoy;
  return ActivityIcon;
}

function actionTone(action = "") {
  if (action.includes("delete") || action.includes("deleted")) return "danger";
  if (action.includes("role") || action.includes("settings")) return "magenta";
  if (action.includes("uploaded") || action.includes("version")) return "lime";
  if (action.includes("reported")) return "yellow";
  if (action.includes("download") || action.includes("retry")) return "cyan";
  if (action.startsWith("user.")) return "violet";
  return "surface";
}

function actorLabel(item) {
  if (item.actorEmail) return item.actorEmail;
  if (item.actorId) return item.actorId;
  return "System";
}

export default function AdminActivity() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [limit, setLimit] = useState(200);
  const [details, setDetails] = useState(null);

  const load = useCallback(async (nextLimit) => {
    setLoading(true);
    setError("");
    try {
      setLogs(await api(`/api/admin/audit?limit=${nextLimit}`));
    } catch (caught) {
      setError(caught.message || "Could not load the audit trail.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(limit);
  }, [limit, load]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return logs.filter((item) => {
      if (category !== "all" && !String(item.action || "").startsWith(`${category}.`)) return false;
      if (!needle) return true;
      return (
        String(item.action || "").toLowerCase().includes(needle) ||
        actorLabel(item).toLowerCase().includes(needle) ||
        String(item.targetType || "").toLowerCase().includes(needle) ||
        String(item.targetId || "").toLowerCase().includes(needle) ||
        String(item.ip || "").toLowerCase().includes(needle)
      );
    });
  }, [logs, category, search]);

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    return {
      loaded: logs.length,
      today: logs.filter((item) => item.createdAt && new Date(item.createdAt).toDateString() === today).length,
      accounts: logs.filter((item) => String(item.action || "").startsWith("user.")).length,
      documents: logs.filter((item) => String(item.action || "").startsWith("document.")).length,
    };
  }, [logs]);

  function exportCsv() {
    const rows = filtered.length ? filtered : logs;
    const header = ["time", "actor", "role", "action", "targetType", "targetId", "ip", "metadata"];
    const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [
      header.join(","),
      ...rows.map((item) =>
        [
          item.createdAt,
          actorLabel(item),
          item.actorRole,
          item.action,
          item.targetType,
          item.targetId,
          item.ip,
          JSON.stringify(item.metadata || {}),
        ]
          .map(escape)
          .join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sentinel-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Audit trail"
        title="Activity log"
        description="Immutable record of account, document, security, and knowledge-gap events. Metadata is stored server-side for every action."
        actions={
          <div className="flex gap-2">
            <Button icon={RefreshCw} onClick={() => load(limit)} loading={loading}>Refresh</Button>
            <Button icon={Download} onClick={exportCsv} disabled={!logs.length}>Export CSV</Button>
          </div>
        }
      />

      {error ? <ErrorState title="Audit trail unavailable" description={error} onRetry={() => load(limit)} /> : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ["Loaded events", stats.loaded, "violet"],
          ["Today", stats.today, "lime"],
          ["Account events", stats.accounts, "magenta"],
          ["Document events", stats.documents, "cyan"],
        ].map(([label, value, tone]) => (
          <Card key={label} className="p-3">
            <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">{label}</p>
            <div className="mt-1 flex items-center justify-between">
              <p className="display text-2xl font-black">{formatNumber(value)}</p>
              <Badge tone={tone}><ListChecks size={10} /></Badge>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search actor, action, target, IP…" className="!pl-9" />
          </div>
          <div className="relative">
            <Filter size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Select value={category} onChange={(event) => setCategory(event.target.value)} className="!pl-8 !w-auto">
              {CATEGORIES.map((item) => (
                <option key={item.key} value={item.key}>{item.label}</option>
              ))}
            </Select>
          </div>
          <Select value={limit} onChange={(event) => setLimit(Number(event.target.value))} className="!w-auto">
            <option value={100}>Last 100</option>
            <option value={200}>Last 200</option>
            <option value={500}>Last 500</option>
          </Select>
        </div>
      </Card>

      {loading ? (
        <Card className="grid place-items-center p-10"><Spinner label="Loading audit events" /></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={ShieldCheck}
            title={logs.length ? "No matching events" : "No audit events yet"}
            description={logs.length ? "Try a different search or category filter." : "Account, document, and security actions will appear here as they happen."}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] text-[0.58rem] font-black uppercase tracking-[0.14em] nb-muted">
                  <th className="px-3 py-2.5">When</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Target</th>
                  <th className="px-3 py-2.5">IP</th>
                  <th className="px-3 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const Icon = actionIcon(item.action);
                  return (
                    <tr key={item.id} className="border-b-2 border-[var(--border-soft)] align-top hover:bg-[var(--surface-2)]/60">
                      <td className="px-3 py-2.5">
                        <p className="text-[0.68rem] font-bold">{formatDateTime(item.createdAt)}</p>
                        <p className="text-[0.56rem] font-semibold nb-muted">{relativeTime(item.createdAt)}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="max-w-[190px] truncate text-[0.66rem] font-bold">{actorLabel(item)}</p>
                        {item.actorRole ? <Badge tone={item.actorRole === "admin" ? "magenta" : "cyan"}>{item.actorRole}</Badge> : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface-2)]">
                            <Icon size={12} />
                          </span>
                          <div>
                            <p className="text-[0.66rem] font-bold">{humanize(item.action || "")}</p>
                            <Badge tone={actionTone(item.action)}>{item.action}</Badge>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-[0.64rem] font-bold">{humanize(item.targetType || "event")}</p>
                        <p className="max-w-[160px] truncate text-[0.56rem] font-semibold nb-muted">{item.targetId || "—"}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[0.6rem] font-semibold nb-muted">{item.ip || "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" onClick={() => setDetails(item)}>Inspect</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y-2 divide-[var(--border-soft)] lg:hidden">
            {filtered.map((item) => {
              const Icon = actionIcon(item.action);
              return (
                <div key={item.id} className="p-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface-2)]">
                      <Icon size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[0.68rem] font-extrabold">{humanize(item.action || "")}</p>
                      <p className="mt-0.5 break-words text-[0.6rem] font-semibold nb-muted">
                        {formatDateTime(item.createdAt)} · {relativeTime(item.createdAt)}
                      </p>
                    </div>
                    <Button size="sm" onClick={() => setDetails(item)}>Inspect</Button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2 text-[0.62rem] font-bold">
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Actor</p>
                      <p className="truncate">{actorLabel(item)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Action</p>
                      <p className="truncate">{item.action}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Target</p>
                      <p className="truncate">{humanize(item.targetType || "event")} / {item.targetId || "—"}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">IP</p>
                      <p className="truncate">{item.ip || "—"}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t-2 border-[var(--border-soft)] px-3 py-2 text-[0.58rem] font-bold uppercase tracking-wide nb-muted">
            Showing {formatNumber(filtered.length)} of {formatNumber(logs.length)} loaded events
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(details)}
        onClose={() => setDetails(null)}
        title="Audit event"
        description={details?.action}
        footer={<div className="flex justify-end"><Button onClick={() => setDetails(null)}>Close</Button></div>}
      >
        {details ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Event ID", details.id],
                ["Timestamp", formatDateTime(details.createdAt)],
                ["Actor", actorLabel(details)],
                ["Actor role", details.actorRole || "—"],
                ["Target", `${details.targetType || "—"} / ${details.targetId || "—"}`],
                ["IP address", details.ip || "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2">
                  <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">{label}</p>
                  <p className="mt-0.5 break-all text-[0.64rem] font-bold">{value}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1 text-[0.55rem] font-black uppercase tracking-wide nb-muted">Metadata</p>
              <pre className="max-h-60 overflow-auto rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-[0.6rem] font-semibold leading-relaxed">
{JSON.stringify(details.metadata || {}, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

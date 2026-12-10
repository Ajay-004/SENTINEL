import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download,
  Eye,
  FileText,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api, downloadDocument } from "../../lib/api";
import { formatDate, formatNumber, relativeTime } from "../../lib/format";
import { DocumentViewerModalBody } from "../../components/PdfViewer";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  StatusBadge,
  Toggle,
} from "../../components/ui";

const DEPARTMENTS = [
  "ALL",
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

const STATUS_OPTIONS = ["all", "indexed", "processing", "queued", "failed"];

function accessLabel(document) {
  const acl = document.acl || {};
  const departments = acl.departments || ["ALL"];
  if (!acl.employee) return "Admin only";
  if (departments.includes("ALL")) return "All employees";
  return departments.join(", ");
}

export default function AdminDocuments() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ category: "General", employee: true, admin: true, department: "ALL", active: true });
  const [savingMeta, setSavingMeta] = useState(false);
  const [retrying, setRetrying] = useState("");
  const [versioning, setVersioning] = useState("");
  const [downloadingId, setDownloadingId] = useState("");

  const fileInputRef = useRef(null);
  const pendingVersion = useRef(null);

  async function refresh(silent = false) {
    if (!silent) setLoading(true);
    try {
      const items = await api("/api/documents");
      setDocuments(items);
      if (!silent) setError("");
    } catch (caught) {
      if (!silent) setError(caught.message || "Could not load the document library.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(() => refresh(true), 15000);
    return () => clearInterval(interval);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(documents.map((document) => document.category || "General"))).sort(),
    [documents],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return documents.filter((document) => {
      if (statusFilter !== "all" && document.status !== statusFilter) return false;
      if (categoryFilter !== "all" && (document.category || "General") !== categoryFilter) return false;
      if (!needle) return true;
      return (
        String(document.name || "").toLowerCase().includes(needle) ||
        String(document.category || "").toLowerCase().includes(needle) ||
        String(document.uploadedByName || "").toLowerCase().includes(needle)
      );
    });
  }, [documents, search, statusFilter, categoryFilter]);

  const stats = useMemo(() => {
    const counts = { total: documents.length, indexed: 0, processing: 0, failed: 0 };
    documents.forEach((document) => {
      if (document.status === "indexed") counts.indexed += 1;
      else if (["queued", "processing"].includes(document.status)) counts.processing += 1;
      else if (document.status === "failed") counts.failed += 1;
    });
    return counts;
  }, [documents]);

  function flash(message) {
    setNotice(message);
    setTimeout(() => setNotice(""), 3500);
  }

  async function retry(document) {
    setRetrying(document.id);
    try {
      await api(`/api/documents/${document.id}/retry`, { method: "POST" });
      flash(`Reprocessing ${document.name}.`);
      await refresh(true);
    } catch (caught) {
      setError(caught.message || "Retry failed.");
    } finally {
      setRetrying("");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api(`/api/documents/${deleting.id}`, { method: "DELETE" });
      setDocuments((current) => current.filter((document) => document.id !== deleting.id));
      flash(`${deleting.name} deleted.`);
      setDeleting(null);
    } catch (caught) {
      setError(caught.message || "Delete failed.");
    } finally {
      setDeleteBusy(false);
    }
  }

  function startVersion(document) {
    pendingVersion.current = document;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  }

  async function handleVersionFile(event) {
    const file = event.target.files?.[0];
    const target = pendingVersion.current;
    if (!file || !target) return;
    setVersioning(target.id);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api(`/api/documents/${target.id}/version`, { method: "POST", body: formData });
      flash(`New version uploaded for ${target.name}. Indexing started.`);
      await refresh(true);
    } catch (caught) {
      setError(caught.message || "Version upload failed.");
    } finally {
      setVersioning("");
      pendingVersion.current = null;
      event.target.value = "";
    }
  }

  function startEdit(document) {
    const acl = document.acl || {};
    const departments = acl.departments || ["ALL"];
    setEditing(document);
    setEditForm({
      category: document.category || "General",
      employee: acl.employee !== false,
      admin: acl.admin !== false,
      department: departments.includes("ALL") ? "ALL" : departments[0] || "ALL",
      active: document.active !== false,
    });
  }

  async function saveMetadata() {
    if (!editing) return;
    setSavingMeta(true);
    setError("");
    try {
      await api(`/api/documents/${editing.id}`, {
        method: "PATCH",
        body: {
          category: editForm.category,
          aclEmployee: editForm.employee,
          aclAdmin: editForm.admin,
          departments: [editForm.department],
          active: editForm.active,
        },
      });
      flash("Document metadata updated. Re-indexing may be triggered.");
      setEditing(null);
      await refresh(true);
    } catch (caught) {
      setError(caught.message || "Could not update metadata.");
    } finally {
      setSavingMeta(false);
    }
  }

  async function download(document) {
    setDownloadingId(document.id);
    try {
      await downloadDocument(document.id, document.originalName || document.name);
    } catch (caught) {
      setError(caught.message || "Download failed.");
    } finally {
      setDownloadingId("");
    }
  }

  function documentActions(document, withLabels = false) {
    const label = (text) => (withLabels ? <span>{text}</span> : null);
    return (
      <div className={withLabels ? "flex flex-wrap gap-1.5" : "flex flex-wrap justify-end gap-1"}>
        <button type="button" onClick={() => setViewing(document)} className="nb-btn !px-2 !py-1.5 !text-[0.58rem]" title="View">
          <Eye size={12} /> {label("View")}
        </button>
        <button type="button" onClick={() => download(document)} className="nb-btn !px-2 !py-1.5 !text-[0.58rem]" title="Download" disabled={downloadingId === document.id}>
          <Download size={12} /> {label("Download")}
        </button>
        <button type="button" onClick={() => startEdit(document)} className="nb-btn !px-2 !py-1.5 !text-[0.58rem]" title="Edit access">
          <Settings2 size={12} /> {label("Access")}
        </button>
        <button type="button" onClick={() => startVersion(document)} className="nb-btn !px-2 !py-1.5 !text-[0.58rem]" title="Upload new version" disabled={versioning === document.id}>
          {versioning === document.id ? <RefreshCw size={12} className="animate-spin" /> : <GitBranch size={12} />} {label("Version")}
        </button>
        {document.status === "failed" ? (
          <button type="button" onClick={() => retry(document)} className="nb-btn nb-btn-accent !px-2 !py-1.5 !text-[0.58rem]" title="Retry processing" disabled={retrying === document.id}>
            <RotateCcw size={12} className={retrying === document.id ? "animate-spin" : ""} /> {label("Retry")}
          </button>
        ) : null}
        <button type="button" onClick={() => setDeleting(document)} className="nb-btn nb-btn-danger !px-2 !py-1.5 !text-[0.58rem]" title="Delete">
          <Trash2 size={12} /> {label("Delete")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Knowledge base"
        title="Documents"
        description="Manage every handbook edition, access scope, processing state, and version in one place."
        actions={
          <>
            <Button icon={RefreshCw} onClick={() => refresh()} loading={loading}>Refresh</Button>
            <Button variant="primary" icon={UploadCloud} onClick={() => navigate("/admin/upload")}>
              Upload document
            </Button>
          </>
        }
      />

      <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleVersionFile} />

      {notice ? (
        <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-3 py-2 text-xs font-bold">
          {notice}
        </div>
      ) : null}
      {error ? <ErrorState title="Action failed" description={error} onRetry={() => setError("")} /> : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ["Total", stats.total, "surface"],
          ["Indexed", stats.indexed, "lime"],
          ["Processing", stats.processing, "yellow"],
          ["Failed", stats.failed, "danger"],
        ].map(([label, value, tone]) => (
          <Card key={label} className="p-3">
            <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">{label}</p>
            <div className="mt-1 flex items-center justify-between">
              <p className="display text-2xl font-black">{formatNumber(value)}</p>
              <Badge tone={tone}>{label}</Badge>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search documents, uploader, category…" className="!pl-9" />
          </div>
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="!w-auto">
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>{status === "all" ? "All statuses" : status}</option>
            ))}
          </Select>
          <Select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="!w-auto">
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </Select>
        </div>
      </Card>

      {loading && documents.length === 0 ? (
        <Card className="grid place-items-center p-10"><Spinner label="Loading document library" /></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={FileText}
            title={documents.length === 0 ? "No documents yet" : "No matching documents"}
            description={documents.length === 0 ? "Upload the first handbook PDF to start building the knowledge base." : "Adjust the search or filters."}
            action={
              documents.length === 0 ? (
                <Button variant="primary" icon={UploadCloud} onClick={() => navigate("/admin/upload")}>Upload document</Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] text-[0.58rem] font-black uppercase tracking-[0.14em] nb-muted">
                  <th className="px-3 py-2.5">Document</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Access</th>
                  <th className="px-3 py-2.5">Pages / chunks</th>
                  <th className="px-3 py-2.5">Version</th>
                  <th className="px-3 py-2.5">Updated</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((document) => (
                  <tr key={document.id} className="border-b-2 border-[var(--border-soft)] align-top hover:bg-[var(--surface-2)]/60">
                    <td className="px-3 py-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface-2)]">
                          <FileText size={14} />
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-[260px] truncate text-xs font-extrabold">{document.name}</p>
                          <p className="text-[0.6rem] font-semibold nb-muted">
                            {document.uploadedByName ? `By ${document.uploadedByName}` : ""}
                            {document.sizeBytes ? ` · ${(Number(document.sizeBytes) / (1024 * 1024)).toFixed(1)} MB` : ""}
                          </p>
                          {document.error ? (
                            <p className="mt-0.5 max-w-[260px] truncate text-[0.6rem] font-bold text-[var(--danger)]" title={document.error}>
                              {document.error}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3"><Badge tone="surface">{document.category || "General"}</Badge></td>
                    <td className="px-3 py-3"><StatusBadge status={document.status} /></td>
                    <td className="px-3 py-3 text-[0.68rem] font-bold">{accessLabel(document)}</td>
                    <td className="px-3 py-3 text-[0.68rem] font-bold">
                      {document.pageCount || 0} / {document.chunkCount || 0}
                    </td>
                    <td className="px-3 py-3"><Badge tone="surface">v{document.version || 1}</Badge></td>
                    <td className="px-3 py-3">
                      <p className="text-[0.68rem] font-bold">{formatDate(document.updatedAt || document.createdAt)}</p>
                      <p className="text-[0.58rem] font-semibold nb-muted">{relativeTime(document.updatedAt || document.createdAt)}</p>
                    </td>
                    <td className="px-3 py-3">{documentActions(document)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y-2 divide-[var(--border-soft)] lg:hidden">
            {filtered.map((document) => (
              <div key={document.id} className="p-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface-2)]">
                    <FileText size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs font-extrabold">{document.name}</p>
                    <p className="mt-0.5 text-[0.6rem] font-semibold nb-muted">
                      {document.uploadedByName ? `By ${document.uploadedByName}` : ""}
                      {document.sizeBytes ? ` · ${(Number(document.sizeBytes) / (1024 * 1024)).toFixed(1)} MB` : ""}
                    </p>
                    {document.error ? (
                      <p className="mt-0.5 break-words text-[0.6rem] font-bold text-[var(--danger)]">{document.error}</p>
                    ) : null}
                  </div>
                  <StatusBadge status={document.status} />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2 text-[0.64rem] font-bold">
                  <div className="min-w-0">
                    <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Category</p>
                    <p className="truncate">{document.category || "General"}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Access</p>
                    <p className="truncate">{accessLabel(document)}</p>
                  </div>
                  <div>
                    <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Pages / chunks</p>
                    <p>{document.pageCount || 0} / {document.chunkCount || 0}</p>
                  </div>
                  <div>
                    <p className="text-[0.52rem] font-black uppercase tracking-wide nb-muted">Version</p>
                    <p>v{document.version || 1} · {relativeTime(document.updatedAt || document.createdAt)}</p>
                  </div>
                </div>
                <div className="mt-2 border-t-2 border-[var(--border-soft)] pt-2">
                  {documentActions(document, true)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || "Document"}
        description={viewing ? `${viewing.category || "General"} · Version ${viewing.version || 1} · ${accessLabel(viewing)}` : undefined}
        size="xl"
      >
        {viewing ? (
          <DocumentViewerModalBody
            document={viewing}
            onAsk={(document) => {
              setViewing(null);
              navigate(`/admin/assistant?documentId=${document.id}`);
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Document access & metadata"
        description={editing?.name}
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditing(null)} disabled={savingMeta}>Cancel</Button>
            <Button variant="primary" onClick={saveMetadata} loading={savingMeta}>Save changes</Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <Field label="Category">
            <Input value={editForm.category} onChange={(event) => setEditForm((current) => ({ ...current, category: event.target.value }))} />
          </Field>
          <Field label="Employee access department" hint="Choose ALL to make this document available to every employee.">
            <Select value={editForm.department} onChange={(event) => setEditForm((current) => ({ ...current, department: event.target.value }))}>
              {DEPARTMENTS.map((department) => (
                <option key={department} value={department}>{department === "ALL" ? "All departments" : department}</option>
              ))}
            </Select>
          </Field>
          <div className="space-y-3 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3">
            <Toggle
              checked={editForm.employee}
              onChange={(value) => setEditForm((current) => ({ ...current, employee: value }))}
              label="Available to employees"
              description="When disabled, only admins can access this document."
            />
            <Toggle
              checked={editForm.admin}
              onChange={(value) => setEditForm((current) => ({ ...current, admin: value }))}
              label="Available to admins"
              description="Admins can always retrieve metadata; this flag is stored with the document ACL."
            />
            <Toggle
              checked={editForm.active}
              onChange={(value) => setEditForm((current) => ({ ...current, active: value }))}
              label="Active document"
              description="Inactive documents are excluded from employee retrieval."
            />
          </div>
          <p className="text-[0.65rem] font-semibold leading-relaxed nb-muted">
            Changing category or access scope triggers re-indexing so the vector metadata matches the new rules.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete document?"
        description={`This permanently removes ${deleting?.name || "this document"}, its stored PDF, page cache, and vector chunks. This cannot be undone.`}
        confirmLabel="Delete document"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock,
  FileText,
  LifeBuoy,
  MessageSquareText,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  UserRound,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, formatNumber, relativeTime } from "../../lib/format";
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
  Textarea,
  Toggle,
  cn,
} from "../../components/ui";

const FILTERS = [
  { key: "open", label: "Open" },
  { key: "resolved", label: "Resolved" },
  { key: "all", label: "All" },
];

const OPERATIONS = [
  { value: "replace", label: "Replace (use edited content as the new answer)" },
  { value: "append", label: "Append (keep source and add update below)" },
  { value: "prepend", label: "Prepend (add update above source)" },
];

export default function AdminUnanswered() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [editorLoadingText, setEditorLoadingText] = useState(false);
  const [editorTarget, setEditorTarget] = useState(null);
  const [editorForm, setEditorForm] = useState({
    title: "",
    content: "",
    sourceDocumentId: "",
    operation: "replace",
    category: "General",
    description: "",
    department: "ALL",
    aclEmployee: true,
  });

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await api("/api/admin/unanswered"));
    } catch (caught) {
      setError(caught.message || "Could not load unanswered queries.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    api("/api/documents")
      .then((items) => setDocuments(Array.isArray(items) ? items : []))
      .catch(() => setDocuments([]));
  }, []);

  const counts = useMemo(() => {
    return {
      open: items.filter((item) => item.status !== "resolved").length,
      resolved: items.filter((item) => item.status === "resolved").length,
      all: items.length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "open" && item.status === "resolved") return false;
      if (filter === "resolved" && item.status !== "resolved") return false;
      if (!needle) return true;
      return (
        String(item.question || "").toLowerCase().includes(needle) ||
        String(item.userName || "").toLowerCase().includes(needle) ||
        String(item.userEmail || "").toLowerCase().includes(needle) ||
        String(item.department || "").toLowerCase().includes(needle)
      );
    });
  }, [items, filter, search]);

  function flash(message) {
    setNotice(message);
    setTimeout(() => setNotice(""), 3500);
  }

  async function resolve() {
    if (!target) return;
    setBusy(true);
    try {
      const updated = await api(`/api/admin/unanswered/${target.id}`, {
        method: "PATCH",
        body: { status: "resolved", notes: notes.trim() || null },
      });
      setItems((current) => current.map((item) => (item.id === target.id ? { ...item, ...updated } : item)));
      setTarget(null);
      setNotes("");
      flash("Unanswered query marked as resolved.");
    } catch (caught) {
      setError(caught.message || "Could not resolve this query.");
    } finally {
      setBusy(false);
    }
  }

  async function reopen(item) {
    setRowBusy(item.id);
    try {
      const updated = await api(`/api/admin/unanswered/${item.id}`, {
        method: "PATCH",
        body: { status: "open", notes: item.notes || null },
      });
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, ...updated } : entry)));
      flash("Query reopened.");
    } catch (caught) {
      setError(caught.message || "Could not reopen this query.");
    } finally {
      setRowBusy("");
    }
  }

  async function removeUnanswered() {
    if (!deleting) return;
    setDeleteBusy(true);
    setError("");
    try {
      await api(`/api/admin/unanswered/${deleting.id}`, { method: "DELETE" });
      setItems((current) => current.filter((entry) => entry.id !== deleting.id));
      if (editorTarget?.id === deleting.id) {
        setEditorOpen(false);
        setEditorTarget(null);
      }
      if (target?.id === deleting.id) setTarget(null);
      setDeleting(null);
      flash("Unanswered query deleted.");
    } catch (caught) {
      setError(caught.message || "Could not delete the unanswered query.");
    } finally {
      setDeleteBusy(false);
    }
  }

  function updateEditor(field, value) {
    setEditorForm((current) => ({ ...current, [field]: value }));
  }

  async function openEditor(item) {
    setError("");
    setEditorTarget(item);
    const suggestedTitle = `Answer: ${String(item.question || "").trim().slice(0, 70) || "Knowledge update"}`;
    const sourceIdFromItem = item?.sources?.[0]?.documentId || "";
    const source =
      documents.find((document) => document.id === sourceIdFromItem) ||
      documents.find((document) => document.name === item.sourceDocumentName);
    setEditorForm({
      title: suggestedTitle,
      content: `Question: ${item.question || ""}\n\nAnswer:\n`,
      sourceDocumentId: source?.id || "",
      operation: "replace",
      category: source?.category || "General",
      description: `Published answer for unanswered query: ${item.question || ""}`,
      department: item.department || "ALL",
      aclEmployee: true,
    });
    setEditorOpen(true);
  }

  async function loadEditorText() {
    if (!editorForm.sourceDocumentId) return;
    setEditorLoadingText(true);
    try {
      const data = await api(`/api/documents/${editorForm.sourceDocumentId}/text`);
      updateEditor("content", `${data.text || ""}\n\n--- Admin answer ---\n${editorForm.content}`);
      flash("Source PDF text loaded into the editor.");
    } catch (caught) {
      setError(caught.message || "Could not load source PDF text.");
    } finally {
      setEditorLoadingText(false);
    }
  }

  async function publishEditor() {
    if (!editorForm.title.trim() || !editorForm.content.trim()) {
      setError("Enter a title and edited content before publishing.");
      return;
    }
    setEditorBusy(true);
    setError("");
    try {
      const created = await api("/api/documents/editor/publish", {
        method: "POST",
        body: {
          title: editorForm.title.trim(),
          content: editorForm.content.trim(),
          sourceDocumentId: editorForm.sourceDocumentId || null,
          unansweredId: editorTarget?.id || null,
          operation: editorForm.operation,
          category: editorForm.category,
          description: editorForm.description,
          aclEmployee: Boolean(editorForm.aclEmployee),
          department: editorForm.department || "ALL",
        },
      });
      if (editorTarget) {
        setItems((current) =>
          current.map((item) =>
            item.id === editorTarget.id
              ? { ...item, status: "resolved", resolvedDocumentId: created.id }
              : item,
          ),
        );
      }
      setDocuments((current) => [created, ...current.filter((document) => document.id !== created.id)]);
      setEditorOpen(false);
      setEditorTarget(null);
      flash("Edited PDF published. It is being indexed for employee answers.");
    } catch (caught) {
      setError(caught.message || "Could not publish the edited PDF.");
    } finally {
      setEditorBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Knowledge gaps"
        title="Unanswered queries"
        description="Questions Sentinel could not answer from available documents. Review them with the source context, resolve them, and close the gap in the next handbook update."
        actions={<Badge tone="surface">{formatNumber(counts.open)} open</Badge>}
      />

      {notice ? (
        <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-3 py-2 text-xs font-bold">{notice}</div>
      ) : null}
      {error ? <ErrorState title="Action failed" description={error} onRetry={() => setError("")} /> : null}

      <div className="grid gap-2.5 sm:grid-cols-3">
        {[["Open", counts.open, "yellow"], ["Resolved", counts.resolved, "lime"], ["Total recorded", counts.all, "violet"]].map(([label, value, tone]) => (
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
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions, employees, departments…" className="!pl-9" />
          </div>
          <div className="flex gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={cn(
                  "rounded-lg border-2 px-2.5 py-2 text-[0.62rem] font-black uppercase tracking-wide",
                  filter === item.key
                    ? "border-[var(--border)] bg-[var(--violet)] text-white"
                    : "border-[var(--border-soft)] bg-[var(--surface-2)]",
                )}
              >
                {item.label} · {counts[item.key]}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="grid place-items-center p-10"><Spinner label="Loading unanswered queries" /></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={filter === "open" ? CheckCircle2 : LifeBuoy}
            title={filter === "open" ? "No open knowledge gaps" : "No queries in this view"}
            description={filter === "open" ? "Every recorded unanswered question has been resolved." : "Try another filter or clear the search."}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)]",
                    item.status === "resolved" ? "bg-[var(--lime)]" : "bg-[var(--yellow)]",
                  )}>
                    {item.status === "resolved" ? <CheckCircle2 size={16} /> : <LifeBuoy size={16} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold leading-snug">{item.question}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={item.status === "resolved" ? "lime" : "yellow"}>{item.status || "open"}</Badge>
                      {item.notified ? <Badge tone="cyan"><BellRing size={10} /> Admin notified</Badge> : <Badge tone="surface">Not notified</Badge>}
                      {item.department ? <Badge tone="surface">{item.department}</Badge> : null}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    icon={Save}
                    onClick={() => openEditor(item)}
                    title="Edit and publish a PDF answer for this query"
                  >
                    Edit PDF
                  </Button>
                  {item.status !== "resolved" ? (
                    <Button
                      size="sm"
                      variant="accent"
                      icon={CheckCircle2}
                      onClick={() => {
                        setTarget(item);
                        setNotes(item.notes || "");
                      }}
                    >
                      Resolve
                    </Button>
                  ) : (
                    <Button size="sm" icon={RotateCcw} loading={rowBusy === item.id} onClick={() => reopen(item)}>
                      Reopen
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger"
                    icon={Trash2}
                    onClick={() => setDeleting(item)}
                    title="Delete this unanswered query"
                  >
                    Delete
                  </Button>
                </div>
              </div>

              <div className="mt-3 grid gap-2 border-t-2 border-[var(--border-soft)] pt-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center gap-2">
                  <UserRound size={14} className="shrink-0 nb-muted" />
                  <div className="min-w-0">
                    <p className="text-[0.55rem] font-black uppercase tracking-wide nb-muted">Employee</p>
                    <p className="truncate text-[0.68rem] font-bold">{item.userName || item.userEmail || "Unknown"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Clock size={14} className="shrink-0 nb-muted" />
                  <div>
                    <p className="text-[0.55rem] font-black uppercase tracking-wide nb-muted">Asked</p>
                    <p className="text-[0.68rem] font-bold">{formatDateTime(item.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <MessageSquareText size={14} className="shrink-0 nb-muted" />
                  <div>
                    <p className="text-[0.55rem] font-black uppercase tracking-wide nb-muted">Top score</p>
                    <p className="text-[0.68rem] font-bold">{Number(item.topScore || 0).toFixed(3)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <FileText size={14} className="shrink-0 nb-muted" />
                  <div>
                    <p className="text-[0.55rem] font-black uppercase tracking-wide nb-muted">Sources searched</p>
                    <p className="text-[0.68rem] font-bold">{item.sources?.length || 0}</p>
                  </div>
                </div>
              </div>

              {item.sources?.length ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {item.sources.map((source, index) => (
                    <span key={`${source.documentId}-${index}`} className="inline-flex items-center gap-1 rounded-md border-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-2 py-1 text-[0.6rem] font-bold">
                      <FileText size={10} /> {source.documentName} · p.{source.page}
                    </span>
                  ))}
                </div>
              ) : null}

              {item.notes ? (
                <div className="mt-2.5 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
                  <p className="text-[0.55rem] font-black uppercase tracking-wide nb-muted">Resolution notes</p>
                  <p className="mt-0.5 text-[0.7rem] font-semibold">{item.notes}</p>
                </div>
              ) : null}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.58rem] font-bold uppercase tracking-wide nb-muted">
                <span>{relativeTime(item.createdAt)}</span>
                {item.resolvedAt ? <span>Resolved {relativeTime(item.resolvedAt)}</span> : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Resolve unanswered query"
        description={target?.question}
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setTarget(null)} disabled={busy}>Cancel</Button>
            <Button variant="primary" icon={CheckCircle2} loading={busy} onClick={resolve}>Mark resolved</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3 text-[0.7rem] font-semibold leading-relaxed">
            <p><span className="font-black">Employee:</span> {target?.userName || target?.userEmail || "Unknown"}</p>
            <p><span className="font-black">Department:</span> {target?.department || "Not set"}</p>
            <p><span className="font-black">Asked:</span> {formatDateTime(target?.createdAt)}</p>
          </div>
          <Field label="Resolution notes" hint="Record what content should be added or how the question was answered manually.">
            <Textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="e.g. Add remote-work eligibility details to the HR policy section." />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete unanswered query?"
        description={`This permanently removes "${deleting?.question || "this unanswered query"}" from the admin list.`}
        confirmLabel="Delete query"
        loading={deleteBusy}
        onConfirm={removeUnanswered}
        onClose={() => setDeleting(null)}
      />

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title="Edit & publish PDF answer"
        description={editorTarget?.question}
        size="lg"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setEditorOpen(false)} disabled={editorBusy}>Cancel</Button>
            <Button
              variant="accent"
              icon={UploadCloud}
              loading={editorBusy}
              onClick={publishEditor}
            >
              Publish to website
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3 text-[0.68rem] font-semibold leading-relaxed">
            Write the corrected answer below, optionally load text from an existing PDF, then publish. The edited PDF is
            saved in the vault, indexed for retrieval, and shown to employees through Sentinel.
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Document title" required>
              <Input value={editorForm.title} onChange={(event) => updateEditor("title", event.target.value)} maxLength={160} />
            </Field>
            <Field label="Category">
              <Input value={editorForm.category} onChange={(event) => updateEditor("category", event.target.value)} maxLength={80} />
            </Field>
          </div>
          <Field label="Source PDF (optional)" hint="Choose a document whose text you want to edit or extend.">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={editorForm.sourceDocumentId} onChange={(event) => updateEditor("sourceDocumentId", event.target.value)} className="sm:flex-1">
                <option value="">Create a new document</option>
                {documents.map((document) => (
                  <option key={document.id} value={document.id}>{document.name}</option>
                ))}
              </Select>
              <Button
                icon={FileText}
                loading={editorLoadingText}
                disabled={!editorForm.sourceDocumentId}
                onClick={loadEditorText}
                className="w-full sm:w-auto"
              >
                Load text
              </Button>
            </div>
          </Field>
          <Field label="Edit operation" hint="Replace writes only your edited content; append/prepend merge it with the source PDF.">
            <Select value={editorForm.operation} onChange={(event) => updateEditor("operation", event.target.value)}>
              {OPERATIONS.map((operation) => (
                <option key={operation.value} value={operation.value}>{operation.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Edited content" required>
            <Textarea rows={9} value={editorForm.content} onChange={(event) => updateEditor("content", event.target.value)} placeholder="Write the answer that should be added to the knowledge base." />
          </Field>
          <Field label="Description" hint="Shown in the document library.">
            <Input value={editorForm.description} onChange={(event) => updateEditor("description", event.target.value)} maxLength={1000} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Department access">
              <Select value={editorForm.department} onChange={(event) => updateEditor("department", event.target.value)}>
                <option value="ALL">All employees</option>
                <option value="Human Resources">Human Resources</option>
                <option value="Engineering">Engineering</option>
                <option value="Finance">Finance</option>
                <option value="Sales">Sales</option>
                <option value="Marketing">Marketing</option>
                <option value="Operations">Operations</option>
                <option value="Customer Support">Customer Support</option>
                <option value="Legal">Legal</option>
                <option value="IT">IT</option>
                <option value="General">General</option>
              </Select>
            </Field>
            <div className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3">
              <Toggle
                checked={editorForm.aclEmployee}
                onChange={(value) => updateEditor("aclEmployee", value)}
                label="Employee access"
                description="Allow employees to ask questions from this PDF."
              />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

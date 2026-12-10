import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  FileText,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  StatusBadge,
  Textarea,
  Toggle,
  cn,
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

const PIPELINE = [
  { key: "uploaded", label: "File uploaded to private vault" },
  { key: "validated", label: "PDF validation & active-content checks" },
  { key: "extract", label: "Page text and table extraction" },
  { key: "chunk", label: "Page-preserving chunking" },
  { key: "embed", label: "Gemini embeddings generated" },
  { key: "index", label: "ChromaDB vectors indexed with access scope" },
  { key: "ready", label: "Document ready for employees" },
];

function stageIndex(status) {
  if (status === "indexed") return PIPELINE.length;
  if (status === "processing") return 4;
  if (status === "queued") return 2;
  return 1;
}

export default function AdminUpload() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [form, setForm] = useState({
    category: "General",
    description: "",
    department: "ALL",
    employee: true,
    admin: true,
    allowDuplicate: false,
  });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [activeDocument, setActiveDocument] = useState(null);
  const [status, setStatus] = useState(null);
  const activeId = activeDocument?.id;

  useEffect(() => {
    if (!activeId) return undefined;
    let cancelled = false;
    let timer = null;
    async function poll() {
      try {
        const next = await api(`/api/documents/${activeId}/status`);
        if (cancelled) return;
        setStatus(next);
        if (next.status === "indexed" || next.status === "failed") {
          if (timer) clearInterval(timer);
        }
      } catch {
        if (!cancelled) setStatus((current) => current || { status: "queued" });
      }
    }
    poll();
    timer = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [activeId]);

  function chooseFile(next) {
    if (!next) return;
    setError("");
    const isPdf = next.type === "application/pdf" || next.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Only PDF files are supported.");
      return;
    }
    setFile(next);
  }

  async function submit(event) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF file to upload.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", form.category || "General");
      formData.append("description", form.description);
      formData.append("department", form.department);
      formData.append("aclEmployee", String(form.employee));
      formData.append("aclAdmin", String(form.admin));
      formData.append("allowDuplicate", String(form.allowDuplicate));
      const document = await api("/api/documents", { method: "POST", body: formData });
      setActiveDocument(document);
      setStatus({ status: document.status || "queued", pageCount: document.pageCount, chunkCount: document.chunkCount, version: document.version });
      setFile(null);
    } catch (caught) {
      setError(caught.message || "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function reset() {
    setActiveDocument(null);
    setStatus(null);
    setError("");
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const currentStage = stageIndex(status?.status);
  const progress = status?.status === "indexed" ? 100 : status?.status === "failed" ? 100 : status?.status === "processing" ? 65 : 25;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Knowledge ingestion"
        title="Upload documents"
        description="Publish a new handbook edition into the private vault. Validation, extraction, embedding, and indexing run in the background."
        actions={
          <Link to="/admin/documents" className="nb-btn !px-3 !py-2 !text-[0.66rem]">
            Manage library <ArrowRight size={14} />
          </Link>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <Card className="p-4 sm:p-5">
          {activeDocument ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={cn(
                    "grid h-12 w-12 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)]",
                    status?.status === "indexed" ? "bg-[var(--lime)]" : status?.status === "failed" ? "bg-[var(--danger)] text-white" : "bg-[var(--cyan)]",
                  )}>
                    {status?.status === "indexed" ? <CheckCircle2 size={22} /> : status?.status === "failed" ? <AlertCircle size={22} /> : <Loader2 size={22} className="animate-spin" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold">{activeDocument.name}</p>
                    <p className="text-[0.62rem] font-bold uppercase tracking-wide nb-muted">
                      {activeDocument.category || "General"} · v{activeDocument.version || 1} · {activeDocument.pageCount || 0} pages
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={status?.status || "queued"} />
                      {status?.chunkCount ? <Badge tone="surface">{status.chunkCount} chunks</Badge> : null}
                      <Badge tone="surface">{form.department === "ALL" ? "All employees" : form.department}</Badge>
                    </div>
                  </div>
                </div>
                <Button size="sm" icon={RefreshCw} onClick={reset}>Upload another</Button>
              </div>

              <ProgressBar
                value={progress}
                tone={status?.status === "failed" ? "var(--danger)" : status?.status === "indexed" ? "var(--lime)" : "var(--violet)"}
              />

              {status?.status === "failed" ? (
                <div className="rounded-xl border-2 border-[var(--danger)] bg-[var(--danger)]/10 p-3">
                  <p className="text-xs font-extrabold text-[var(--danger)]">Processing failed</p>
                  <p className="mt-1 text-[0.7rem] font-semibold leading-relaxed">
                    {status.error || activeDocument.error || "The server could not process this PDF."}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link to="/admin/documents" className="nb-btn !px-3 !py-1.5 !text-[0.62rem]">Open document manager</Link>
                  </div>
                </div>
              ) : status?.status === "indexed" ? (
                <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 p-3">
                  <p className="text-xs font-extrabold">Indexing complete</p>
                  <p className="mt-1 text-[0.7rem] font-semibold">
                    {formatNumber(status.pageCount)} pages and {formatNumber(status.chunkCount)} chunks are now available
                    to {form.employee ? (form.department === "ALL" ? "all employees" : `${form.department} employees`) : "administrators only"}.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link to="/admin/documents" className="nb-btn nb-btn-accent !px-3 !py-1.5 !text-[0.62rem]">View in library</Link>
                    <Link to={`/app/assistant?documentId=${activeDocument.id}`} className="nb-btn !px-3 !py-1.5 !text-[0.62rem]">
                      <Sparkles size={12} /> Test with assistant
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-[0.68rem] font-semibold nb-muted">
                  Processing runs in the background. This page updates automatically every two seconds.
                </p>
              )}

              <div className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3">
                <p className="mb-2 text-[0.6rem] font-black uppercase tracking-[0.16em] nb-muted">Pipeline</p>
                <div className="space-y-2">
                  {PIPELINE.map((step, index) => {
                    const done = currentStage > index;
                    const active = currentStage === index && status?.status !== "failed";
                    return (
                      <div key={step.key} className="flex items-center gap-2.5">
                        <span className={cn(
                          "grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[var(--border)]",
                          done ? "bg-[var(--lime)]" : active ? "bg-[var(--cyan)]" : "bg-[var(--surface)]",
                        )}>
                          {done ? <CheckCircle2 size={12} /> : active ? <Loader2 size={12} className="animate-spin" /> : <span className="text-[0.55rem] font-black">{index + 1}</span>}
                        </span>
                        <span className={cn("text-[0.7rem] font-bold", !done && !active && "nb-muted")}>{step.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  chooseFile(event.dataTransfer.files?.[0]);
                }}
                onClick={() => inputRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-[3px] border-dashed p-6 text-center transition-colors",
                  dragging ? "border-[var(--violet)] bg-[var(--violet)]/10" : "border-[var(--border-soft)] bg-[var(--surface-2)] hover:border-[var(--border)]",
                )}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                />
                <div className="grid h-14 w-14 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--violet)] text-white shadow-[var(--shadow-sm)]">
                  <CloudUpload size={26} />
                </div>
                <p className="mt-3 text-sm font-extrabold">Drop a PDF here or click to choose</p>
                <p className="mt-1 text-[0.68rem] font-semibold nb-muted">PDF only · validated before storage · max upload size enforced by the server</p>
              </div>

              {file ? (
                <div className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--border)] bg-[var(--cyan)]/20 p-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface)]">
                    <FileText size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold">{file.name}</p>
                    <p className="text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="grid h-7 w-7 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)]"
                    aria-label="Remove file"
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : null}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Category" required>
                  <Input value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} placeholder="e.g. Leave Policy" />
                </Field>
                <Field label="Employee access department">
                  <Select value={form.department} onChange={(event) => setForm((current) => ({ ...current, department: event.target.value }))}>
                    {DEPARTMENTS.map((department) => (
                      <option key={department} value={department}>{department === "ALL" ? "All departments" : department}</option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Description">
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="What does this document cover? This helps admins and employees understand its contents."
                />
              </Field>

              <div className="space-y-3 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-3">
                <Toggle
                  checked={form.employee}
                  onChange={(value) => setForm((current) => ({ ...current, employee: value }))}
                  label="Make available to employees"
                  description="Employees in scope can retrieve and cite this document."
                />
                <Toggle
                  checked={form.admin}
                  onChange={(value) => setForm((current) => ({ ...current, admin: value }))}
                  label="Store admin ACL"
                  description="Admins always manage documents; this flag is written to the ACL metadata."
                />
                <Toggle
                  checked={form.allowDuplicate}
                  onChange={(value) => setForm((current) => ({ ...current, allowDuplicate: value }))}
                  label="Allow duplicate file"
                  description="By default, an identical PDF hash is rejected to prevent duplicate chunks."
                />
              </div>

              {error ? (
                <div className="rounded-xl border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-xs font-bold text-[var(--danger)]">
                  {error}
                </div>
              ) : null}

              <Button type="submit" variant="primary" size="lg" icon={UploadCloud} loading={uploading} disabled={!file} className="w-full">
                Upload & process PDF
              </Button>
            </form>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} />
              <h2 className="display text-lg font-black">What happens next</h2>
            </div>
            <div className="mt-3 space-y-2.5">
              {[
                ["Validation", "Extension, MIME type, magic bytes, JavaScript, and embedded files are checked."],
                ["Private storage", "The PDF is written to the local vault, never a public bucket."],
                ["Page extraction", "Text and tables are extracted while preserving page numbers."],
                ["Grounded indexing", "Chunks carry document, page, category, and ACL metadata."],
                ["Citation ready", "The stored page can be rendered for verification on demand."],
              ].map(([title, text]) => (
                <div key={title} className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
                  <p className="text-[0.66rem] font-black uppercase tracking-wide">{title}</p>
                  <p className="mt-0.5 text-[0.66rem] font-medium leading-relaxed nb-muted">{text}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card tone="yellow" className="p-4 text-[#111]">
            <div className="flex items-center gap-2">
              <LockKeyhole size={17} />
              <h2 className="display text-base font-black">Replacing a document?</h2>
            </div>
            <p className="mt-1 text-[0.68rem] font-semibold leading-relaxed">
              Uploading a new version keeps the document ID stable, increments the version, and re-indexes chunks so
              citations always point to the active edition.
            </p>
            <Link to="/admin/updated" className="nb-btn mt-3 !px-3 !py-1.5 !text-[0.62rem]">
              Updated versions <ArrowRight size={12} />
            </Link>
          </Card>

          <Card className="flex items-center gap-3 p-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--cyan)]">
              <Trash2 size={17} />
            </div>
            <p className="text-[0.68rem] font-semibold leading-relaxed nb-muted">
              Deleting a document removes its stored PDF, rendered page cache, and all vector chunks.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

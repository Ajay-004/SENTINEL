import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  GitBranch,
  History,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDate, formatNumber, relativeTime } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  ProgressBar,
  Select,
  Spinner,
  StatusBadge,
} from "../../components/ui";

export default function AdminUpdated() {
  const inputRef = useRef(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [targetId, setTargetId] = useState("");
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [active, setActive] = useState(null);
  const [status, setStatus] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const items = await api("/api/documents");
      setDocuments(items);
      setError("");
    } catch (caught) {
      setError(caught.message || "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  const activeId = active?.id;

  useEffect(() => {
    load();
  }, [load]);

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
          load();
        }
      } catch {
        /* ignore transient */
      }
    }
    poll();
    timer = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [activeId, load]);

  const updated = useMemo(
    () => documents.filter((document) => Number(document.version || 1) > 1).sort((a, b) => Number(b.version) - Number(a.version)),
    [documents],
  );

  const target = documents.find((document) => document.id === targetId);

  async function submit(event) {
    event.preventDefault();
    if (!target || !file) {
      setError("Select a document and a replacement PDF.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      await api(`/api/documents/${target.id}/version`, { method: "POST", body: formData });
      setActive(target);
      setStatus({ status: "queued", version: Number(target.version || 1) + 1 });
      setNotice(`New version uploaded for ${target.name}. Processing started.`);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      await load();
    } catch (caught) {
      setError(caught.message || "Version upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Version control"
        title="Updated documents"
        description="Replace a handbook edition without changing its document ID. Sentinel keeps the stable identity, increments the version, and re-indexes the active content."
        actions={
          <Button icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
        }
      />

      {notice ? (
        <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-3 py-2 text-xs font-bold">{notice}</div>
      ) : null}
      {error ? <ErrorState title="Version operation failed" description={error} onRetry={() => setError("")} /> : null}

      <div className="grid gap-4 xl:grid-cols-[1fr_0.8fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <GitBranch size={18} />
            <h2 className="display text-xl font-black">Publish a new version</h2>
          </div>
          <p className="mt-1 text-xs font-medium nb-muted">
            Existing citations stay tied to the document. After indexing, retrieval uses only the new version's chunks.
          </p>
          <form onSubmit={submit} className="mt-4 space-y-3.5">
            <Field label="Document" required>
              <Select
                value={targetId}
                onChange={(event) => {
                  setTargetId(event.target.value);
                  setActive(null);
                  setStatus(null);
                }}
              >
                <option value="">Select an existing document…</option>
                {documents.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.name} · v{document.version || 1}
                  </option>
                ))}
              </Select>
            </Field>

            {target ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5 text-[0.65rem] font-bold">
                <Badge tone="surface">{target.category || "General"}</Badge>
                <Badge tone="surface">Current v{target.version || 1}</Badge>
                <Badge tone="surface">{target.pageCount || 0} pages</Badge>
                <StatusBadge status={target.status} />
                <span className="ml-auto nb-muted">Updated {relativeTime(target.updatedAt || target.createdAt)}</span>
              </div>
            ) : null}

            <div className="rounded-2xl border-[3px] border-dashed border-[var(--border-soft)] bg-[var(--surface-2)] p-4 text-center">
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
              {file ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[var(--border)] bg-[var(--cyan)]/20 p-2.5 text-left">
                  <div className="min-w-0">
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
              ) : (
                <>
                  <Button type="button" icon={UploadCloud} onClick={() => inputRef.current?.click()}>
                    Choose replacement PDF
                  </Button>
                  <p className="mt-2 text-[0.65rem] font-semibold nb-muted">A new version is queued and processed in the background.</p>
                </>
              )}
            </div>

            <Button type="submit" variant="primary" size="lg" icon={GitBranch} loading={uploading} disabled={!target || !file} className="w-full">
              Publish new version
            </Button>
          </form>

          {active ? (
            <div className="mt-4 rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {status?.status === "indexed" ? (
                    <GitBranch size={16} />
                  ) : status?.status === "failed" ? (
                    <X size={16} className="text-[var(--danger)]" />
                  ) : (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  <p className="text-xs font-extrabold">{active.name}</p>
                </div>
                <StatusBadge status={status?.status || "queued"} />
              </div>
              <ProgressBar
                value={status?.status === "indexed" ? 100 : status?.status === "failed" ? 100 : status?.status === "processing" ? 65 : 25}
                tone={status?.status === "failed" ? "var(--danger)" : status?.status === "indexed" ? "var(--lime)" : "var(--violet)"}
                className="mt-2"
              />
              <p className="mt-1.5 text-[0.62rem] font-semibold nb-muted">
                {status?.status === "indexed"
                  ? `Version ${status.version} indexed · ${formatNumber(status.pageCount)} pages · ${formatNumber(status.chunkCount)} chunks`
                  : status?.status === "failed"
                    ? status.error || "Processing failed. Open documents to retry."
                    : `Processing version ${status?.version || ""}…`}
              </p>
              {status?.status === "failed" ? (
                <Link to="/admin/documents" className="nb-btn mt-2 !px-2.5 !py-1.5 !text-[0.6rem]">Open documents</Link>
              ) : null}
            </div>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">History</p>
                <h2 className="display text-xl font-black">Updated documents</h2>
              </div>
              <History size={18} className="nb-muted" />
            </div>
            {loading ? (
              <div className="py-6"><Spinner label="Loading" /></div>
            ) : updated.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  icon={History}
                  title="No updated versions yet"
                  description="Once a document receives a replacement PDF, it will appear here with its latest version number."
                />
              </div>
            ) : (
              <div className="mt-3 divide-y-2 divide-[var(--border-soft)]">
                {updated.map((document) => (
                  <div key={document.id} className="flex items-start gap-2.5 py-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--lime)] text-[0.62rem] font-black">
                      v{document.version}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold">{document.name}</p>
                      <p className="text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                        {document.category || "General"} · {document.pageCount || 0} pages · {relativeTime(document.updatedAt || document.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={document.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="display text-lg font-black">Versioning guarantees</h2>
            <div className="mt-3 space-y-2 text-[0.68rem] font-semibold leading-relaxed nb-muted">
              <p><span className="font-black text-[var(--ink)]">Stable document ID.</span> Conversations and citations keep the same reference.</p>
              <p><span className="font-black text-[var(--ink)]">Fresh chunks.</span> Old vector chunks are removed before the new version is indexed.</p>
              <p><span className="font-black text-[var(--ink)]">Private storage.</span> The previous PDF is removed after successful processing.</p>
              <p><span className="font-black text-[var(--ink)]">Audited.</span> Every version upload is recorded in the activity log.</p>
            </div>
          </Card>
        </div>
      </div>

      {!loading && documents.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="display text-lg font-black">All indexed documents</h2>
            <span className="text-[0.62rem] font-black uppercase tracking-wide nb-muted">{documents.length} documents</span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {documents.map((document) => (
              <button
                key={document.id}
                type="button"
                onClick={() => {
                  setTargetId(document.id);
                  setFile(null);
                  setActive(null);
                  setStatus(null);
                }}
                className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5 text-left transition-colors hover:border-[var(--border)]"
              >
                <p className="truncate text-xs font-extrabold">{document.name}</p>
                <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                  v{document.version || 1} · {formatDate(document.updatedAt || document.createdAt)}
                </p>
              </button>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

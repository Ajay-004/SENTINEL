import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  Download,
  FileSearch,
  FileText,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api, downloadDocument } from "../lib/api";
import { formatDate } from "../lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Spinner,
  cn,
} from "./ui";
import { DocumentViewerModalBody } from "./PdfViewer";

const CARD_TONES = ["violet", "cyan", "lime", "magenta", "yellow"];
const STRIPES = {
  violet: "bg-[var(--violet)]",
  cyan: "bg-[var(--cyan)]",
  lime: "bg-[var(--lime)]",
  magenta: "bg-[var(--magenta)]",
  yellow: "bg-[var(--yellow)]",
};

function toneFor(index) {
  return CARD_TONES[index % CARD_TONES.length];
}

export default function DocumentLibrary({ mode = "documents" }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isHandbook = mode === "handbook";
  const [documents, setDocuments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState("All");
  const [viewing, setViewing] = useState(null);
  const [downloading, setDownloading] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [items, categoryItems] = await Promise.all([
        api("/api/documents"),
        api("/api/documents/categories"),
      ]);
      setDocuments(items);
      setCategories(categoryItems);
    } catch (caught) {
      setError(caught.message || "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const value = searchParams.get("search");
    if (value !== null) setSearch(value);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return documents.filter((document) => {
      if (category !== "All" && (document.category || "General") !== category) return false;
      if (!needle) return true;
      return (
        String(document.name || "").toLowerCase().includes(needle) ||
        String(document.category || "").toLowerCase().includes(needle) ||
        String(document.description || "").toLowerCase().includes(needle)
      );
    });
  }, [documents, search, category]);

  async function ask(document) {
    navigate(`/app/assistant?documentId=${document.id}`);
  }

  async function download(document) {
    setDownloading(document.id);
    try {
      await downloadDocument(document.id, document.originalName || document.name);
    } catch (caught) {
      setError(caught.message || "Download failed.");
    } finally {
      setDownloading("");
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={isHandbook ? "Official knowledge base" : "Your accessible library"}
        title={isHandbook ? "Employee handbook" : "Available documents"}
        description={
          isHandbook
            ? "Browse the current handbook editions approved for your department, then ask Sentinel to explain any section."
            : "Every indexed document your role can access. Open it, download it, or ask Sentinel about a specific file."
        }
        actions={
          <Button variant="primary" icon={Sparkles} onClick={() => navigate("/app/assistant")}>
            Ask Sentinel
          </Button>
        }
      />

      <Card className="p-3 sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={isHandbook ? "Search policies, benefits, procedures…" : "Search documents by name or category…"}
              className="!pl-10"
            />
          </div>
          <div className={cn("flex flex-wrap gap-1.5", isHandbook && "hidden")}>
            <button
              type="button"
              onClick={() => setCategory("All")}
              className={cn(
                "rounded-lg border-2 px-2.5 py-1.5 text-[0.64rem] font-black uppercase tracking-wide",
                category === "All"
                  ? "border-[var(--border)] bg-[var(--violet)] text-white"
                  : "border-[var(--border-soft)] bg-[var(--surface-2)]",
              )}
            >
              All · {documents.length}
            </button>
            {categories.map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() => setCategory(item.category)}
                className={cn(
                  "rounded-lg border-2 px-2.5 py-1.5 text-[0.64rem] font-black uppercase tracking-wide",
                  category === item.category
                    ? "border-[var(--border)] bg-[var(--lime)] text-[#111]"
                    : "border-[var(--border-soft)] bg-[var(--surface-2)]",
                )}
              >
                {item.category} · {item.count}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error ? <ErrorState title="Documents unavailable" description={error} onRetry={load} /> : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="nb-card-sm h-48 animate-pulse bg-[var(--surface-2)]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={isHandbook ? BookOpen : FileSearch}
            title={documents.length === 0 ? "No documents available" : "No matching documents"}
            description={
              documents.length === 0
                ? "An administrator needs to upload and index a handbook before it appears here."
                : "Try a different search term or category filter."
            }
            action={
              documents.length > 0 ? (
                <Button
                  size="sm"
                  icon={X}
                  onClick={() => {
                    setSearch("");
                    setCategory("All");
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((document, index) => {
            const tone = toneFor(index);
            return (
              <Card key={document.id} className="group flex flex-col overflow-hidden">
                <div className={cn("h-2.5 border-b-[3px] border-[var(--border)]", STRIPES[tone])} />
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start gap-3">
                    <div className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] shadow-[3px_3px_0_var(--shadow-color)]", STRIPES[tone])}>
                      <FileText size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-sm font-extrabold leading-snug">{document.name}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <Badge tone="surface">{document.category || "General"}</Badge>
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 flex-1 text-xs font-medium leading-relaxed nb-muted">
                    {document.description || "No description provided for this document."}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-[var(--border-soft)] pt-2.5 text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                    <span>{document.pageCount || 0} pages</span>
                    <span>{formatDate(document.updatedAt || document.createdAt)}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="primary" onClick={() => setViewing(document)}>
                      Open document
                    </Button>
                    <Button size="sm" icon={Sparkles} onClick={() => ask(document)}>
                      Ask AI
                    </Button>
                    <Button
                      size="sm"
                      icon={Download}
                      loading={downloading === document.id}
                      onClick={() => download(document)}
                      aria-label={`Download ${document.name}`}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || "Document viewer"}
        description={viewing ? `${viewing.category || "General"}` : undefined}
        size="xl"
      >
        {viewing ? (
          <DocumentViewerModalBody
            document={viewing}
            onAsk={(document) => {
              setViewing(null);
              ask(document);
            }}
          />
        ) : (
          <Spinner label="Opening document" />
        )}
      </Modal>
    </div>
  );
}

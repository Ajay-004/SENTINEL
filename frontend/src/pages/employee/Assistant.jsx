import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  BellRing,
  Check,
  ChevronRight,
  Copy,
  FileSearch,
  FileText,
  MessageSquarePlus,
  MessagesSquare,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api, apiStream } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import { LogoMark } from "../../components/Logo";
import { PdfPageViewer } from "../../components/PdfViewer";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  Spinner,
  cn,
} from "../../components/ui";

const START_SUGGESTIONS = [
  "What is the annual leave policy?",
  "How do I apply for reimbursement?",
  "What are the working hours?",
  "What is the maternity leave benefit?",
];

let pendingCounter = 0;

function nextPendingId() {
  pendingCounter += 1;
  return `pending-${pendingCounter}`;
}

const INVALID_SOURCE_IDS = new Set(["", "none", "null", "undefined", "nan"]);

function dedupeSources(sources = [], validIds = null) {
  const seenIds = new Set();
  const seenPages = new Set();
  const result = [];
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    const documentId = String(source.documentId || source.document_id || "").trim();
    if (INVALID_SOURCE_IDS.has(documentId.toLowerCase())) continue;
    // Drop citations whose source document no longer exists/renders. Keeping
    // them caused "p.2 / p.2" entries where the first page image failed.
    if (validIds && !validIds.has(documentId)) continue;
    const page = Number(source.page);
    if (!Number.isFinite(page) || page < 1) continue;
    const documentName = String(source.documentName || source.document_name || "Document").trim() || "Document";
    const idKey = `${documentId}:${Math.trunc(page)}`;
    const pageKey = `${documentName.toLowerCase()}:${Math.trunc(page)}`;
    if (seenIds.has(idKey) || seenPages.has(pageKey)) continue;
    seenIds.add(idKey);
    seenPages.add(pageKey);
    result.push({ ...source, documentId, documentName, page: Math.trunc(page) });
  }
  return result;
}

function Typewriter({ text, animate }) {
  const [shown, setShown] = useState(animate ? 0 : String(text || "").length);

  useEffect(() => {
    const content = String(text || "");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduce) {
      setShown(content.length);
      return undefined;
    }
    setShown(0);
    let cursor = 0;
    const interval = setInterval(() => {
      cursor = Math.min(content.length, cursor + 5);
      setShown(cursor);
      if (cursor >= content.length) clearInterval(interval);
    }, 18);
    return () => clearInterval(interval);
  }, [text, animate]);

  const content = String(text || "");
  return (
    <span className="whitespace-pre-wrap">
      {content.slice(0, shown)}
      {shown < content.length ? <span className="inline-block animate-pulse">▍</span> : null}
    </span>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex gap-2.5">
      <div className="relative mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--lime)] text-[#111]">
        <Sparkles size={14} className="animate-pulse" />
      </div>
      <div className="w-full max-w-sm rounded-2xl rounded-tl-md border-[3px] border-[var(--border)] bg-[var(--surface)] p-3 shadow-[3px_3px_0_var(--shadow-color)]">
        <div className="flex items-center gap-2.5">
          <span className="nb-think-ring inline-block h-5 w-5 shrink-0 rounded-full border-[3px] border-[var(--border-soft)] border-t-[var(--violet)]" />
          <div className="min-w-0">
            <p className="text-[0.66rem] font-black uppercase tracking-[0.14em]">Generating grounded answer</p>
            <p className="text-[0.6rem] font-bold nb-muted">Retrieving sources &amp; verifying exact PDF pages…</p>
          </div>
        </div>
        <div className="mt-2.5 space-y-1.5">
          <div className="nb-shimmer h-2 rounded-full" />
          <div className="nb-shimmer h-2 w-4/5 rounded-full" />
          <div className="nb-shimmer h-2 w-3/5 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function SourceButton({ source, onSelect, active }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(source)}
      className={cn(
        "flex w-full items-start gap-2 rounded-lg border-2 px-2.5 py-2 text-left transition-colors",
        active
          ? "border-[var(--border)] bg-[var(--lime)] text-[#111]"
          : "border-[var(--border-soft)] bg-[var(--surface-2)] hover:border-[var(--border)]",
      )}
    >
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)]">
        <FileText size={12} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.7rem] font-extrabold">{source.documentName}</span>
        <span className="block text-[0.6rem] font-bold uppercase tracking-wide opacity-70">
          Page {source.page}
          {source.category ? ` · ${source.category}` : ""}
          {source.score ? ` · ${Math.round(Number(source.score) * 100)}% match` : ""}
        </span>
      </span>
      <ChevronRight size={13} className="mt-0.5 shrink-0" />
    </button>
  );
}

export default function Assistant() {
  const { conversationId: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin") ? "/admin" : "/app";
  const { profile } = useAuth();

  const [conversationId, setConversationId] = useState(routeId || null);
  const [messages, setMessages] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [scopeDocument, setScopeDocument] = useState(null);
  const [selectedSource, setSelectedSource] = useState(null);
  const [sourcePage, setSourcePage] = useState(1);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(Boolean(routeId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsReady, setDocsReady] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingChat, setDeletingChat] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  const skipLoad = useRef(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const initializedQuery = useRef(false);
  const recognitionRef = useRef(null);
  const voiceBaseRef = useRef("");
  const lastMessageLength = messages.length
    ? String(messages[messages.length - 1]?.text || "").length
    : 0;

  const validDocumentIds = useMemo(
    () =>
      new Set(
        documents
          .filter(
            (document) =>
              (document.status === "indexed" ||
                document.processing_status === "indexed" ||
                document.processingStatus === "indexed") &&
              document.active !== false,
          )
          .map((document) => document.id),
      ),
    [documents],
  );
  const viewMessages = useMemo(
    () =>
      messages.map((message) => ({
        ...message,
        sources:
          message.role === "assistant"
            ? dedupeSources(message.sources || [], docsReady ? validDocumentIds : null)
            : message.sources,
      })),
    [messages, docsReady, validDocumentIds],
  );

  function scrollToBottom(behavior = "smooth") {
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior, block: "end" });
    });
  }

  useEffect(() => {
    api("/api/documents")
      .then((items) => {
        setDocuments(items);
        setDocsReady(true);
        const scopedId = searchParams.get("documentId") || searchParams.get("doc");
        if (scopedId) {
          const match = items.find((document) => document.id === scopedId);
          if (match) setScopeDocument(match);
        }
      })
      .catch(() => setDocuments([]))
      .finally(() => setDocsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initializedQuery.current) return;
    const question = searchParams.get("q");
    if (question) {
      initializedQuery.current = true;
      setInput(question);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [searchParams]);

  useEffect(
    () => () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
    },
    [],
  );

  useEffect(() => {
    if (!routeId) {
      if (!skipLoad.current) {
        setConversationId(null);
        setMessages([]);
        setSelectedSource(null);
        setError("");
      }
      skipLoad.current = false;
      return;
    }
    if (skipLoad.current) {
      skipLoad.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setConversationId(routeId);
    Promise.all([api(`/api/conversations/${routeId}/messages`), api(`/api/conversations/${routeId}`)])
      .then(([items, conversation]) => {
        if (cancelled) return;
        // Keep raw citations here; they are de-duplicated against the loaded
        // document list at render time so a stale duplicate never hides the
        // working page entry.
        setMessages(items);
        const lastAssistant = [...items].reverse().find((message) => message.role === "assistant" && message.sources?.length);
        if (lastAssistant?.sources?.[0]) {
          setSelectedSource(lastAssistant.sources[0]);
          setSourcePage(lastAssistant.sources[0].page || 1);
        }
        if (!conversation?.ownerId) {
          /* ownership is enforced server-side */
        }
        scrollToBottom();
      })
      .catch((caught) => {
        if (!cancelled) setError(caught.message || "This conversation could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  useEffect(() => {
    if (!docsReady || !selectedSource) return;
    if (validDocumentIds.has(selectedSource.documentId)) return;
    const candidates = messages.flatMap((message) =>
      message.role === "assistant" ? dedupeSources(message.sources || [], validDocumentIds) : [],
    );
    const replacement =
      candidates.find(
        (source) =>
          source.documentName === selectedSource.documentName && source.page === selectedSource.page,
      ) || candidates[0];
    if (replacement) {
      setSelectedSource(replacement);
      setSourcePage(replacement.page || 1);
    } else {
      setSelectedSource(null);
    }
  }, [docsReady, validDocumentIds, messages, selectedSource]);

  useEffect(() => {
    scrollToBottom(busy ? "auto" : "smooth");
  }, [messages.length, busy, lastMessageLength]);

  function selectSource(source) {
    setSelectedSource(source);
    setSourcePage(source.page || 1);
    if (window.matchMedia("(max-width: 1279px)").matches) {
      setVerifyOpen(true);
    }
  }

  async function submit(questionOverride) {
    const question = String(questionOverride ?? input).trim();
    if (!question || busy) return;
    setError("");
    setBusy(true);
    setInput("");
    const temporaryId = nextPendingId();
    const replyId = nextPendingId();
    let replyCreated = false;
    let streamed = "";
    let finalPayload = null;
    let streamError = "";

    function patchReply(patch) {
      setMessages((current) =>
        current.map((message) => (message.id === replyId ? { ...message, ...patch } : message)),
      );
    }

    let pendingSources = [];

    function ensureReply(patch) {
      if (replyCreated) {
        patchReply(patch);
        return;
      }
      replyCreated = true;
      setMessages((current) => [
        ...current,
        {
          id: replyId,
          role: "assistant",
          text: "",
          sources: pendingSources,
          answered: true,
          streaming: true,
          createdAt: new Date().toISOString(),
          ...patch,
        },
      ]);
    }

    const temporary = {
      id: temporaryId,
      role: "user",
      text: question,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, temporary]);
    try {
      await apiStream(
        "/api/rag/query/stream",
        {
          body: {
            question,
            conversationId: conversationId || null,
            documentId: scopeDocument?.id || null,
          },
        },
        (event, data) => {
          if (event === "start") {
            pendingSources = dedupeSources(data.sources || []);
            // Keep loading indicator visible until answer text starts.
          } else if (event === "token") {
            streamed += data.content || "";
            ensureReply({ text: streamed, sources: pendingSources, streaming: true });
          } else if (event === "done") {
            finalPayload = { ...data, sources: dedupeSources(data.sources || []) };
          } else if (event === "error") {
            streamError = data.message || "Sentinel could not answer right now.";
          }
        },
      );

      if (streamError) throw new Error(streamError);

      if (finalPayload) {
        ensureReply({
          text: finalPayload.answer || streamed,
          sources: finalPayload.sources || [],
          answered: finalPayload.answered,
          responseTimeMs: finalPayload.responseTimeMs,
          streaming: false,
        });
        if (finalPayload.sources?.[0]) selectSource(finalPayload.sources[0]);
        else setSelectedSource(null);
        if (finalPayload.conversationId && !conversationId) {
          skipLoad.current = true;
          setConversationId(finalPayload.conversationId);
          navigate(`${basePath}/assistant/${finalPayload.conversationId}`, { replace: true });
        }
      } else {
        ensureReply({ text: streamed, streaming: false });
      }
    } catch (caught) {
      setMessages((current) =>
        current.filter((message) => message.id !== temporaryId && message.id !== replyId),
      );
      setInput(question);
      setError(caught.message || "Sentinel could not answer right now.");
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.text || "");
      setCopiedId(message.id);
      setTimeout(() => setCopiedId(""), 1600);
    } catch {
      /* ignore */
    }
  }

  function stopVoice() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }

  function toggleVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError("Voice input is not supported in this browser.");
      return;
    }
    if (listening) {
      stopVoice();
      return;
    }
    setVoiceError("");
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    voiceBaseRef.current = input.trim();
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      const base = voiceBaseRef.current;
      setInput(`${base ? `${base} ` : ""}${transcript.trim()}`);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed") setVoiceError("Microphone permission was denied.");
      else if (event.error !== "aborted") setVoiceError("Voice input stopped. Please try again.");
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
    } catch {
      setVoiceError("Voice input could not start.");
    }
  }

  async function deleteConversation() {
    setDeletingChat(true);
    try {
      if (conversationId) {
        await api(`/api/conversations/${conversationId}`, { method: "DELETE" });
      }
      stopVoice();
      setConfirmDelete(false);
      setMessages([]);
      setConversationId(null);
      setSelectedSource(null);
      setError("");
      setInput("");
      if (routeId) navigate(`${basePath}/assistant`, { replace: true });
    } catch (caught) {
      setError(caught.message || "Could not delete this conversation.");
    } finally {
      setDeletingChat(false);
    }
  }

  function newChat() {
    if (routeId) navigate(`${basePath}/assistant`);
    else {
      setMessages([]);
      setConversationId(null);
      setSelectedSource(null);
      setError("");
      setInput("");
    }
  }


  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
      <Card className="flex h-[calc(100dvh-116px)] min-h-[420px] flex-col overflow-hidden sm:min-h-[560px] sm:h-[calc(100dvh-136px)] xl:h-[calc(100vh-184px)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="grid h-9 w-9 shrink-0 place-items-center">
              <LogoMark size={34} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black">Sentinel Assistant</p>
              <p className="truncate text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                {conversationId ? `Conversation ${conversationId.slice(0, 8)}…` : "New private conversation"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Link to={`${basePath}/conversations`} className="nb-btn !px-2.5 !py-1.5 !text-[0.6rem]">
              <MessagesSquare size={13} /> History
            </Link>
            {conversationId ? (
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete conversation"
                title="Delete conversation"
              />
            ) : null}
            <Button size="sm" variant="accent" icon={MessageSquarePlus} onClick={newChat}>
              New
            </Button>
          </div>
        </div>

        {scopeDocument ? (
          <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--border-soft)] bg-[var(--cyan)]/20 px-3 py-1.5">
            <p className="truncate text-[0.68rem] font-bold">
              Scoped to <span className="font-black">{scopeDocument.name}</span>
            </p>
            <button
              type="button"
              onClick={() => setScopeDocument(null)}
              className="rounded-md border-2 border-[var(--border)] bg-[var(--surface)] p-0.5"
              aria-label="Clear document scope"
            >
              <X size={12} />
            </button>
          </div>
        ) : null}

        <div className="nb-scroll flex-1 overflow-y-auto bg-[var(--bg)] p-3 sm:p-4">
          {loading ? (
            <div className="grid h-full place-items-center"><Spinner label="Loading conversation" /></div>
          ) : error ? (
            <div className="grid h-full place-items-center">
              <ErrorState
                title="Conversation unavailable"
                description={error}
                onRetry={() => {
                  if (routeId) navigate(`${basePath}/assistant/${routeId}`, { replace: true });
                  else setError("");
                }}
              />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="grid h-20 w-20 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)]">
                <LogoMark size={52} />
              </div>
              <h2 className="display mt-4 text-2xl font-black">
                {profile?.name ? `Hi ${profile.name.split(" ")[0]}, ask away.` : "Ask Sentinel anything."}
              </h2>
              <p className="mt-1 max-w-md text-sm font-medium nb-muted">
                Answers come only from documents your role can access. Open any citation to verify the original PDF page.
              </p>
              <div className="mt-5 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                {START_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => submit(suggestion)}
                    className="group flex items-center gap-2 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface)] p-2.5 text-left text-xs font-bold transition-all hover:-translate-y-0.5 hover:border-[var(--border)] hover:shadow-[3px_3px_0_var(--shadow-color)]"
                  >
                    <Sparkles size={13} className="shrink-0 text-[var(--violet)]" />
                    <span className="flex-1">{suggestion}</span>
                    <ChevronRight size={13} className="shrink-0 opacity-0 group-hover:opacity-100" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {viewMessages.map((message, index) => {
                if (message.role === "user") {
                  return (
                    <div key={message.id || index} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md border-[3px] border-[var(--border)] bg-[var(--violet)] px-3.5 py-2.5 text-sm font-semibold text-white shadow-[3px_3px_0_var(--shadow-color)]">
                        <p className="whitespace-pre-wrap">{message.text}</p>
                      </div>
                    </div>
                  );
                }
                const isFresh = message.fresh && index === messages.length - 1;
                return (
                  <div key={message.id || index} className="flex gap-2.5">
                    <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--lime)] text-[#111]">
                      <Sparkles size={14} />
                    </div>
                    <div className="min-w-0 max-w-[90%] flex-1">
                      <div className="rounded-2xl rounded-tl-md border-[3px] border-[var(--border)] bg-[var(--surface)] p-3 shadow-[3px_3px_0_var(--shadow-color)]">
                        <div className="mb-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[0.62rem] font-black uppercase tracking-[0.14em]">Sentinel</span>
                          {message.answered ? (
                            <Badge tone="lime"><ShieldCheck size={10} /> Grounded</Badge>
                          ) : (
                            <Badge tone="yellow"><AlertTriangle size={10} /> Not found</Badge>
                          )}
                          {message.responseTimeMs ? (
                            <span className="text-[0.58rem] font-bold uppercase tracking-wide nb-muted">
                              {Math.round(Number(message.responseTimeMs) / 100) / 10}s
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => copyMessage(message)}
                            className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.58rem] font-black uppercase tracking-wide nb-muted hover:bg-[var(--surface-2)]"
                          >
                            {copiedId === message.id ? <Check size={11} /> : <Copy size={11} />}
                            {copiedId === message.id ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <div className="text-sm font-medium leading-relaxed">
                          <Typewriter text={message.text} animate={isFresh} />
                        </div>

                        {message.sources?.length ? (
                          <div className="mt-3 border-t-2 border-[var(--border-soft)] pt-2.5">
                            <p className="mb-1.5 text-[0.58rem] font-black uppercase tracking-[0.16em] nb-muted">
                              {message.sources.length} verified source{message.sources.length === 1 ? "" : "s"}
                            </p>
                            <div className="space-y-1.5 xl:hidden">
                              {message.sources.map((source, sourceIndex) => (
                                <SourceButton
                                  key={`${source.documentId}-${source.page}-${sourceIndex}`}
                                  source={source}
                                  active={selectedSource?.documentId === source.documentId && selectedSource?.page === source.page}
                                  onSelect={selectSource}
                                />
                              ))}
                            </div>
                            <div className="hidden flex-wrap gap-1.5 xl:flex">
                              {message.sources.map((source, sourceIndex) => (
                                <button
                                  key={`${source.documentId}-${source.page}-${sourceIndex}`}
                                  type="button"
                                  onClick={() => selectSource(source)}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md border-2 px-2 py-1 text-[0.6rem] font-black uppercase tracking-wide",
                                    selectedSource?.documentId === source.documentId && selectedSource?.page === source.page
                                      ? "border-[var(--border)] bg-[var(--lime)] text-[#111]"
                                      : "border-[var(--border)] bg-[var(--surface-2)]",
                                  )}
                                >
                                  <FileSearch size={11} /> p.{source.page}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {!message.answered ? (
                          <div className="mt-3 rounded-xl border-2 border-[var(--yellow)] bg-[var(--yellow)]/20 p-2.5">
                            <div className="flex items-start gap-2">
                              <BellRing size={15} className="mt-0.5 shrink-0" />
                              <p className="text-[0.7rem] font-bold leading-relaxed">
                                This question isn&apos;t covered by the documents you can access. I have intimated this
                                issue to the admin — the admin has been notified automatically and will update the
                                knowledge base soon.
                              </p>
                            </div>
                          </div>
                        ) : null}
                      </div>
                      <p className="mt-1 pl-1 text-[0.55rem] font-bold uppercase tracking-wide nb-muted">
                        {message.createdAt ? formatDateTime(message.createdAt) : ""}
                      </p>
                    </div>
                  </div>
                );
              })}
              {busy && !messages.some((message) => message.streaming) ? <ThinkingBubble /> : null}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="border-t-[3px] border-[var(--border)] bg-[var(--surface)] p-2.5 sm:p-3">
          {error && messages.length > 0 ? (
            <p className="mb-2 rounded-lg border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-2.5 py-1.5 text-[0.68rem] font-bold text-[var(--danger)]">
              {error}
            </p>
          ) : null}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={1}
              placeholder={listening ? "Listening… speak your question" : "Ask about a policy, benefit, or procedure…"}
              className="nb-textarea max-h-32 min-h-[46px] flex-1 resize-none !py-3"
            />
            <Button
              variant={listening ? "danger" : "ghost"}
              size="icon"
              icon={listening ? MicOff : Mic}
              onClick={toggleVoice}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
              title={listening ? "Stop voice input" : "Voice input"}
              className={cn("!h-[46px] !w-[46px]", listening && "nb-pulse")}
            />
            <Button
              variant="primary"
              size="icon"
              icon={Send}
              loading={busy}
              disabled={!input.trim()}
              onClick={() => submit()}
              aria-label="Send question"
              className="!h-[46px] !w-[46px]"
            />
          </div>
          {voiceError ? (
            <p className="mt-1.5 rounded-lg border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-2.5 py-1 text-[0.65rem] font-bold text-[var(--danger)]">
              {voiceError}
            </p>
          ) : listening ? (
            <p className="mt-1.5 text-[0.6rem] font-black uppercase tracking-wide text-[var(--violet)]">
              Listening… click the mic again to stop
            </p>
          ) : null}
          <p className="mt-1.5 hidden text-[0.58rem] font-bold uppercase tracking-wide nb-muted sm:block">
            Enter to send · Shift + Enter for a new line · Answers are limited to your authorized documents
          </p>
        </div>
      </Card>

      <aside className="hidden xl:block">
        <Card className="sticky top-[144px] flex max-h-[calc(100vh-176px)] flex-col overflow-hidden">
          <div className="border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
            <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Source verification</p>
            <h2 className="display text-lg font-black">Open the original page</h2>
          </div>
          <div className="nb-scroll flex-1 overflow-y-auto p-3">
            {docsLoading && !selectedSource ? (
              <Spinner label="Loading sources" />
            ) : selectedSource ? (
              <div className="space-y-2.5" style={{ touchAction: "pan-x pan-y" }}>
                <div className="rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="flex items-start gap-2">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--surface)]">
                      <FileText size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold">{selectedSource.documentName}</p>
                      <p className="text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                        Page {selectedSource.page}
                        {selectedSource.version ? ` · v${selectedSource.version}` : ""}
                        {selectedSource.score ? ` · ${Math.round(Number(selectedSource.score) * 100)}% match` : ""}
                      </p>
                    </div>
                  </div>
                </div>
                <PdfPageViewer
                  documentId={selectedSource.documentId}
                  page={sourcePage}
                  verification
                />
                <p className="flex items-start gap-1.5 text-[0.62rem] font-semibold leading-relaxed nb-muted">
                  <ShieldCheck size={12} className="mt-0.5 shrink-0" />
                  This image is rendered from the exact stored PDF page used to ground the answer.
                </p>
              </div>
            ) : (
              <EmptyState
                icon={FileSearch}
                title="No source selected"
                description="Ask a question or select a citation to render the verified PDF page here."
              />
            )}
          </div>
        </Card>
      </aside>

      <Modal
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        title="Source page verification"
        description={selectedSource ? `${selectedSource.documentName} · Page ${selectedSource.page}` : undefined}
        size="lg"
        panelStyle={{ touchAction: "pan-x pan-y" }}
      >
        {selectedSource ? (
          <PdfPageViewer documentId={selectedSource.documentId} page={sourcePage} verification />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this conversation?"
        description="This permanently removes the chat and its messages from your history. This cannot be undone."
        confirmLabel="Delete chat"
        loading={deletingChat}
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteConversation}
      />
    </div>
  );
}

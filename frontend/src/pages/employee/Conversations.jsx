import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  MessageSquarePlus,
  MessagesSquare,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, relativeTime } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Spinner,
} from "../../components/ui";

export default function Conversations() {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith("/admin") ? "/admin" : "/app";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await api("/api/conversations"));
    } catch (caught) {
      setError(caught.message || "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        String(item.title || "").toLowerCase().includes(needle) ||
        String(item.lastMessage || "").toLowerCase().includes(needle),
    );
  }, [items, search]);

  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      await api(`/api/conversations/${target.id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== target.id));
      setTarget(null);
    } catch (caught) {
      setError(caught.message || "Could not delete conversation.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Private history"
        title="Your conversations"
        description="Only you can see these chats. Reopen a thread to continue where you left off, or start a fresh one."
        actions={
          <Button variant="primary" icon={MessageSquarePlus} onClick={() => navigate(`${basePath}/assistant`)}>
            New conversation
          </Button>
        }
      />

      <Card className="p-3">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your conversations…"
            className="!pl-10"
          />
        </div>
      </Card>

      {error ? <ErrorState title="History unavailable" description={error} onRetry={load} /> : null}

      {loading ? (
        <Card className="grid place-items-center p-10"><Spinner label="Loading conversations" /></Card>
      ) : filtered.length === 0 ? (
        <Card className="p-5">
          <EmptyState
            icon={MessagesSquare}
            title={items.length === 0 ? "No conversations yet" : "No matching conversations"}
            description={
              items.length === 0
                ? "Ask Sentinel a question and your private conversation history will appear here."
                : "Try a different search phrase."
            }
            action={
              items.length === 0 ? (
                <Button icon={Sparkles} variant="primary" onClick={() => navigate(`${basePath}/assistant`)}>
                  Ask your first question
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((conversation, index) => (
            <Card key={conversation.id} className="flex flex-col p-4">
              <div className="flex items-start gap-2.5">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] ${
                  index % 3 === 0 ? "bg-[var(--violet)] text-white" : index % 3 === 1 ? "bg-[var(--cyan)]" : "bg-[var(--lime)]"
                }`}>
                  <MessagesSquare size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`${basePath}/assistant/${conversation.id}`}
                    className="line-clamp-2 text-sm font-extrabold leading-snug hover:text-[var(--violet)]"
                  >
                    {conversation.title || "Untitled conversation"}
                  </Link>
                  <p className="mt-1 text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                    {relativeTime(conversation.updatedAt || conversation.createdAt)}
                  </p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 flex-1 text-xs font-medium leading-relaxed nb-muted">
                {conversation.lastMessage || "No messages yet."}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-[var(--border-soft)] pt-2.5">
                <Badge tone="surface">{conversation.messageCount || 0} messages</Badge>
                <div className="flex gap-1.5">
                  <Button size="sm" onClick={() => navigate(`${basePath}/assistant/${conversation.id}`)}>
                    Open
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={Trash2}
                    onClick={() => setTarget(conversation)}
                    aria-label="Delete conversation"
                  />
                </div>
              </div>
              <p className="mt-2 text-[0.55rem] font-bold uppercase tracking-wide nb-muted">
                {formatDateTime(conversation.createdAt)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title="Delete this conversation?"
        description="This permanently deletes the conversation and all of its messages from your history. This cannot be undone."
        confirmLabel="Delete conversation"
        loading={deleting}
        onConfirm={remove}
        onClose={() => setTarget(null)}
      />
    </div>
  );
}

import React, { useEffect, useState } from "react";
import {
  Activity,
  Clock,
  FileCheck2,
  FlaskConical,
  Gauge,
  Quote,
  ShieldAlert,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, formatNumber, formatPercent, humanize } from "../../lib/format";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
} from "../../components/ui";

export default function AdminPerformance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await api("/api/admin/performance"));
    } catch (caught) {
      setError(caught.message || "Could not load retrieval performance.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return <div className="grid min-h-[50vh] place-items-center"><Spinner label="Loading performance metrics" /></div>;
  }

  const measured = data?.measured || {};
  const targets = data?.targets || {};
  const evaluation = data?.evaluation;
  const evaluationEntries = evaluation
    ? Object.entries(evaluation).filter(([key]) => !["createdAt", "generatedAt", "note"].includes(key))
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Retrieval quality"
        title="Retrieval performance"
        description="Measured behavior from real query events over the last 30 days. Research targets are listed separately and are never presented as achieved results."
        actions={<Badge tone="surface">Window {measured.windowDays || 30} days</Badge>}
      />

      {error ? <ErrorState title="Performance data unavailable" description={error} onRetry={load} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Queries measured" value={formatNumber(measured.queries)} sub="Recorded events" icon={Activity} tone="violet" />
        <StatCard label="Answer rate" value={formatPercent(measured.answerRate)} sub="Grounded answers" icon={TrendingUp} tone="lime" />
        <StatCard label="Avg response" value={`${(Math.round((measured.avgResponseMs || 0) / 100) / 10).toFixed(1)}s`} sub="End-to-end latency" icon={Clock} tone="cyan" />
        <StatCard label="Avg retrieval score" value={Number(measured.avgRetrievalScore || 0).toFixed(3)} sub="Top chunk cosine score" icon={Gauge} tone="yellow" />
        <StatCard label="Citation coverage" value={formatPercent(measured.citationCoverage)} sub="Answered with sources" icon={FileCheck2} tone="magenta" />
        <StatCard label="Sources per answer" value={Number(measured.avgSourcesPerAnswer || 0).toFixed(2)} sub="Average citations" icon={Quote} tone="surface" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <FlaskConical size={18} />
            <h2 className="display text-xl font-black">Offline evaluation</h2>
          </div>
          <p className="mt-1 text-xs font-medium nb-muted">
            Accuracy and ranking metrics require a labeled evaluation set. Sentinel only shows evaluation results when a
            report is written to MongoDB at <span className="font-bold">evaluations/latest</span>.
          </p>
          {!evaluation ? (
            <div className="mt-3">
              <EmptyState
                icon={FlaskConical}
                title="No evaluation recorded"
                description="No offline benchmark has been stored yet. The metrics above are observed runtime measurements, not benchmark accuracy."
              />
            </div>
          ) : (
            <div className="mt-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {evaluation.createdAt || evaluation.generatedAt ? (
                  <Badge tone="surface">Run {formatDateTime(evaluation.createdAt || evaluation.generatedAt)}</Badge>
                ) : null}
                {evaluation.note ? <Badge tone="cyan">{evaluation.note}</Badge> : null}
              </div>
              <div className="divide-y-2 divide-[var(--border-soft)]">
                {evaluationEntries.map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-[0.68rem] font-bold">{humanize(key)}</span>
                    <span className="text-[0.7rem] font-black">
                      {typeof value === "number" ? formatNumber(value) : String(value)}
                    </span>
                  </div>
                ))}
                {evaluationEntries.length === 0 ? (
                  <p className="py-2 text-xs font-semibold nb-muted">The evaluation document exists but has no metrics.</p>
                ) : null}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Target size={18} />
            <h2 className="display text-xl font-black">Research targets</h2>
          </div>
          <div className="mt-2 flex items-start gap-2 rounded-xl border-2 border-[var(--yellow)] bg-[var(--yellow)]/20 p-2.5">
            <ShieldAlert size={15} className="mt-0.5 shrink-0" />
            <p className="text-[0.66rem] font-bold leading-relaxed">
              These are project goals, not measured results. They must not be reported as achieved accuracy.
            </p>
          </div>
          <div className="mt-3 space-y-3">
            {[
              ["Answer accuracy", targets.answerAccuracy, "%", "Target accuracy on a labeled Q&A evaluation set."],
              ["nDCG@5", targets.ndcgAt5, "", "Target ranking quality at 5 retrieved chunks."],
              ["Extraction accuracy", targets.extractionAccuracy, "%", "Target correctness for extracted policy text and tables."],
            ].map(([label, value, suffix, description]) => (
              <div key={label}>
                <div className="flex items-center justify-between">
                  <p className="text-[0.68rem] font-black uppercase tracking-wide">{label}</p>
                  <Badge tone="surface">target {value ?? "—"}{suffix}</Badge>
                </div>
                <ProgressBar
                  value={value || 0}
                  tone="var(--surface-3)"
                  className="mt-1.5 !h-2.5"
                />
                <p className="mt-1 text-[0.6rem] font-semibold nb-muted">{description}</p>
              </div>
            ))}
          </div>
          {targets.note ? (
            <p className="mt-3 border-t-2 border-[var(--border-soft)] pt-2 text-[0.62rem] font-semibold leading-relaxed nb-muted">
              {targets.note}
            </p>
          ) : null}
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <h2 className="display text-lg font-black">How these measurements are produced</h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Query events", "Every assistant request records answered status, top retrieval score, source count, and latency."],
            ["Answer rate", "Answered questions divided by all recorded questions in the window."],
            ["Citation coverage", "Answered responses with at least one verified source divided by all answered responses."],
            ["Retrieval score", "Mean top chunk cosine similarity for queries that returned a usable score."],
          ].map(([title, text]) => (
            <div key={title} className="rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
              <p className="text-[0.62rem] font-black uppercase tracking-wide">{title}</p>
              <p className="mt-1 text-[0.64rem] font-medium leading-relaxed nb-muted">{text}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

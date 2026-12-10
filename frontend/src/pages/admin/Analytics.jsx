import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  FileText,
  HelpCircle,
  MessageSquareText,
  Search,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, formatDay, formatNumber, formatPercent } from "../../lib/format";
import { BarChart, DonutChart, LineChart, MiniBars } from "../../components/Charts";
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

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await api("/api/admin/analytics"));
    } catch (caught) {
      setError(caught.message || "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const daily = useMemo(
    () =>
      (data?.daily || []).map((item) => ({
        label: formatDay(item.date),
        total: item.total,
        answered: item.answered,
        unanswered: item.unanswered,
        rate: item.total ? (item.answered / item.total) * 100 : 0,
      })),
    [data],
  );

  const weekly = useMemo(
    () =>
      (data?.weekly || []).map((item) => ({
        label: formatDay(item.week),
        total: item.total,
        answered: item.answered,
      })),
    [data],
  );

  const uploadDaily = useMemo(
    () => (data?.uploads?.daily || []).map((item) => ({ label: formatDay(item.date), value: item.count })),
    [data],
  );

  if (loading && !data) {
    return <div className="grid min-h-[50vh] place-items-center"><Spinner label="Loading analytics" /></div>;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operational intelligence"
        title="Analytics"
        description="Measured usage from recorded query events and documents. Research targets are shown separately on the performance page."
        actions={<Badge tone="surface">Generated {formatDateTime(data?.generatedAt)}</Badge>}
      />

      {error ? <ErrorState title="Analytics unavailable" description={error} onRetry={load} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Queries" value={formatNumber(data?.totals?.queries)} sub={`${data?.windowDays || 30}-day window`} icon={MessageSquareText} tone="violet" />
        <StatCard label="Answered" value={formatNumber(data?.totals?.answered)} sub="Grounded responses" icon={TrendingUp} tone="lime" />
        <StatCard label="Unanswered" value={formatNumber(data?.totals?.unanswered)} sub="Knowledge gaps" icon={HelpCircle} tone="magenta" />
        <StatCard label="Answer rate" value={formatPercent(data?.totals?.answerRate)} sub="Measured" icon={BarChart3} tone="cyan" />
        <StatCard label="Avg response" value={`${(Math.round((data?.totals?.avgResponseMs || 0) / 100) / 10).toFixed(1)}s`} sub="End-to-end" icon={Search} tone="yellow" />
        <StatCard label="Avg top score" value={Number(data?.totals?.avgTopScore || 0).toFixed(3)} sub="Cosine similarity" icon={FileText} tone="surface" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_0.5fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Daily volume</p>
              <h2 className="display text-xl font-black">Questions over the last 14 days</h2>
            </div>
            <Badge tone="lime">Answer rate {formatPercent(data?.totals?.answerRate)}</Badge>
          </div>
          <div className="mt-4">
            <BarChart
              data={daily}
              series={[
                { key: "answered", label: "Answered", color: "var(--violet)" },
                { key: "unanswered", label: "Unanswered", color: "var(--danger)" },
              ]}
              height={230}
            />
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="display text-xl font-black">Outcome split</h2>
          <div className="mt-4">
            <DonutChart
              segments={[
                { label: "Answered", value: data?.totals?.answered || 0, color: "var(--lime)" },
                { label: "Unanswered", value: data?.totals?.unanswered || 0, color: "var(--danger)" },
              ]}
              centerLabel="queries"
              centerValue={formatNumber(data?.totals?.queries)}
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Quality trend</p>
              <h2 className="display text-xl font-black">Daily answer rate</h2>
            </div>
            <TrendingUp size={18} className="nb-muted" />
          </div>
          <div className="mt-4">
            <LineChart data={daily} valueKey="rate" color="var(--cyan)" height={190} />
          </div>
          <p className="mt-2 text-[0.62rem] font-semibold nb-muted">Percentage of that day's questions that produced a grounded answer.</p>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Weekly trend</p>
              <h2 className="display text-xl font-black">Weekly questions</h2>
            </div>
            <BarChart3 size={18} className="nb-muted" />
          </div>
          <div className="mt-4">
            <BarChart
              data={weekly}
              series={[
                { key: "total", label: "Total", color: "var(--violet)" },
                { key: "answered", label: "Answered", color: "var(--lime)" },
              ]}
              height={196}
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h2 className="display text-xl font-black">Top questions</h2>
          {(data?.topQuestions || []).length === 0 ? (
            <div className="mt-3"><EmptyState icon={MessageSquareText} title="No questions yet" description="Ask Sentinel a question to populate demand analytics." /></div>
          ) : (
            <div className="mt-3 space-y-2">
              {data.topQuestions.map((item, index) => (
                <div key={item.question} className="flex items-start gap-2.5 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface)] text-[0.58rem] font-black">{index + 1}</span>
                  <p className="line-clamp-2 flex-1 text-xs font-bold">{item.question}</p>
                  <Badge tone="surface">{item.count}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="display text-xl font-black">Most searched documents</h2>
          {(data?.mostSearchedDocuments || []).length === 0 ? (
            <div className="mt-3"><EmptyState icon={FileText} title="No citation usage yet" description="Document demand appears when answers cite sources." /></div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.mostSearchedDocuments.map((item) => (
                <div key={item.document} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs font-bold">{item.document}</span>
                  <div className="w-24"><ProgressBar value={(item.count / Math.max(1, data.mostSearchedDocuments[0].count)) * 100} tone="var(--violet)" className="!h-2" /></div>
                  <span className="w-6 text-right text-[0.62rem] font-black">{item.count}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h2 className="display text-xl font-black">Most searched categories</h2>
          {(data?.mostSearchedCategories || []).length === 0 ? (
            <p className="mt-2 text-xs font-semibold nb-muted">No category citations recorded yet.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {data.mostSearchedCategories.map((item) => (
                <span key={item.category} className="rounded-lg border-2 border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[0.66rem] font-black uppercase tracking-wide">
                  {item.category} · {item.count}
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-xl font-black">Missing knowledge</h2>
            <Link to="/admin/unanswered" className="text-[0.62rem] font-black uppercase tracking-wide text-[var(--violet)] hover:underline">Review</Link>
          </div>
          {(data?.missingKnowledge || []).length === 0 ? (
            <p className="mt-2 text-xs font-semibold nb-muted">No recurring unanswered questions in this window.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {data.missingKnowledge.map((item) => (
                <div key={item.question} className="rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5">
                  <p className="line-clamp-2 text-xs font-bold">{item.question}</p>
                  <p className="mt-1 text-[0.58rem] font-black uppercase tracking-wide nb-muted">
                    Asked {item.count} time{item.count === 1 ? "" : "s"}{item.department ? ` · ${item.department}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-xl font-black">Uploads per day</h2>
            <UploadCloud size={18} className="nb-muted" />
          </div>
          <div className="mt-4">
            <MiniBars data={uploadDaily} height={150} />
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h2 className="display text-xl font-black">Library composition</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[0.6rem] font-black uppercase tracking-wide nb-muted">By category</p>
              <div className="mt-2 space-y-1.5">
                {(data?.uploads?.byCategory || []).map((item) => (
                  <div key={item.category} className="flex justify-between gap-2 text-[0.66rem] font-bold">
                    <span className="truncate">{item.category}</span>
                    <span>{item.count}</span>
                  </div>
                ))}
                {(data?.uploads?.byCategory || []).length === 0 ? <p className="text-[0.66rem] font-semibold nb-muted">No documents.</p> : null}
              </div>
            </div>
            <div>
              <p className="text-[0.6rem] font-black uppercase tracking-wide nb-muted">By status</p>
              <div className="mt-2 space-y-1.5">
                {(data?.uploads?.byStatus || []).map((item) => (
                  <div key={item.status} className="flex justify-between gap-2 text-[0.66rem] font-bold">
                    <span className="truncate">{item.status}</span>
                    <span>{item.count}</span>
                  </div>
                ))}
                {(data?.uploads?.byStatus || []).length === 0 ? <p className="text-[0.66rem] font-semibold nb-muted">No documents.</p> : null}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

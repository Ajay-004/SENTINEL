import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  GitBranch,
  LifeBuoy,
  MessageSquareText,
  ShieldCheck,
  TrendingUp,
  UploadCloud,
  Users,
  XCircle,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDay, formatNumber, formatPercent, relativeTime } from "../../lib/format";
import { BarChart, DonutChart } from "../../components/Charts";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
} from "../../components/ui";

const QUICK_ACTIONS = [
  { to: "/admin/upload", label: "Upload documents", icon: UploadCloud, tone: "violet" },
  { to: "/admin/documents", label: "Manage library", icon: FileText, tone: "cyan" },
  { to: "/admin/employees", label: "Employee management", icon: Users, tone: "lime" },
  { to: "/admin/unanswered", label: "Review gaps", icon: LifeBuoy, tone: "yellow" },
];

export default function AdminOverview() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [openQueries, setOpenQueries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [overviewData, analyticsData, unanswered] = await Promise.all([
        api("/api/admin/overview"),
        api("/api/admin/analytics"),
        api("/api/admin/unanswered?status=open"),
      ]);
      setOverview(overviewData);
      setAnalytics(analyticsData);
      setOpenQueries(unanswered.slice(0, 5));
    } catch (caught) {
      setError(caught.message || "Could not load the admin overview.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const daily = useMemo(
    () =>
      (analytics?.daily || []).map((item) => ({
        label: formatDay(item.date),
        total: item.total,
        answered: item.answered,
        unanswered: item.unanswered,
      })),
    [analytics],
  );

  const statusBreakdown = analytics?.uploads?.byStatus || [];
  const totalStatus = statusBreakdown.reduce((sum, item) => sum + (Number(item.count) || 0), 0);

  if (loading && !overview) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner label="Loading admin overview" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Command center"
        title="Knowledge operations overview"
        description="Live operational state across employees, documents, retrieval volume, and unresolved knowledge gaps."
        actions={
          <>
            <Button icon={UploadCloud} onClick={() => navigate("/admin/upload")}>Upload</Button>
            <Button variant="primary" icon={BarChart3} onClick={() => navigate("/admin/analytics")}>
              Full analytics
            </Button>
          </>
        }
      />

      {error ? <ErrorState title="Overview unavailable" description={error} onRetry={load} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Employees" value={formatNumber(overview?.totalEmployees)} sub={`${overview?.totalAdmins || 0} admins`} icon={Users} tone="cyan" />
        <StatCard label="Documents" value={formatNumber(overview?.totalDocuments)} sub={`${overview?.processedDocuments || 0} indexed`} icon={FileText} tone="violet" />
        <StatCard label="Questions asked" value={formatNumber(overview?.totalQuestions)} sub="All recorded queries" icon={MessageSquareText} tone="lime" />
        <StatCard label="Answer rate" value={formatPercent(overview?.answerRate)} sub={`${overview?.answeredQuestions || 0} answered`} icon={TrendingUp} tone="yellow" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pending processing" value={formatNumber(overview?.pendingDocuments)} sub="Queued or processing" icon={Clock} tone="yellow" />
        <StatCard label="Failed documents" value={formatNumber(overview?.failedDocuments)} sub="Need attention" icon={XCircle} tone="danger" />
        <StatCard label="Unanswered" value={formatNumber(overview?.unansweredQuestions)} sub="Knowledge gaps" icon={LifeBuoy} tone="magenta" />
        <StatCard label="Vector chunks" value={formatNumber(overview?.vectorChunks)} sub="Across active documents" icon={Database} tone="cyan" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Last 14 days</p>
              <h2 className="display text-xl font-black">Retrieval activity</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="surface">Window: 30 days</Badge>
              <Badge tone="lime">Answer rate {formatPercent(analytics?.totals?.answerRate)}</Badge>
            </div>
          </div>
          <div className="mt-4">
            <BarChart
              data={daily}
              series={[
                { key: "answered", label: "Answered", color: "var(--violet)" },
                { key: "unanswered", label: "Unanswered", color: "var(--magenta)" },
              ]}
              height={210}
            />
          </div>
          <div className="mt-4 grid gap-2 border-t-2 border-[var(--border-soft)] pt-3 min-[420px]:grid-cols-3">
            <div>
              <p className="text-[0.58rem] font-black uppercase tracking-wide nb-muted">Queries</p>
              <p className="display text-xl font-black">{formatNumber(analytics?.totals?.queries)}</p>
            </div>
            <div>
              <p className="text-[0.58rem] font-black uppercase tracking-wide nb-muted">Avg response</p>
              <p className="display text-xl font-black">{formatNumber(Math.round((analytics?.totals?.avgResponseMs || 0) / 100) / 10)}s</p>
            </div>
            <div>
              <p className="text-[0.58rem] font-black uppercase tracking-wide nb-muted">Avg top score</p>
              <p className="display text-xl font-black">{Number(analytics?.totals?.avgTopScore || 0).toFixed(3)}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Answer outcomes</p>
          <h2 className="display text-xl font-black">Grounded vs. gaps</h2>
          <div className="mt-4">
            <DonutChart
              segments={[
                { label: "Answered", value: analytics?.totals?.answered || 0, color: "var(--lime)" },
                { label: "Unanswered", value: analytics?.totals?.unanswered || 0, color: "var(--danger)" },
              ]}
              centerLabel="queries"
              centerValue={formatNumber(analytics?.totals?.queries)}
            />
          </div>
          <div className="mt-4 space-y-2 border-t-2 border-[var(--border-soft)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[0.62rem] font-black uppercase tracking-wide nb-muted">Indexed</span>
              <span className="text-xs font-black">{overview?.processedDocuments || 0}</span>
            </div>
            <ProgressBar
              value={overview?.totalDocuments ? (overview.processedDocuments / overview.totalDocuments) * 100 : 0}
              tone="var(--lime)"
            />
            <p className="text-[0.62rem] font-semibold nb-muted">
              {overview?.pendingDocuments || 0} pending · {overview?.failedDocuments || 0} failed
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 sm:p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">Needs review</p>
              <h2 className="display text-xl font-black">Latest unanswered queries</h2>
            </div>
            <Link to="/admin/unanswered" className="text-xs font-black uppercase tracking-wide text-[var(--violet)] hover:underline">
              View all
            </Link>
          </div>
          {openQueries.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={CheckCircle2}
                title="No open knowledge gaps"
                description="Every recorded question has been answered or resolved."
              />
            </div>
          ) : (
            <div className="mt-3 divide-y-2 divide-[var(--border-soft)]">
              {openQueries.map((item) => (
                <div key={item.id} className="flex items-start gap-3 py-2.5">
                  <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-[var(--border)] bg-[var(--yellow)]">
                    <LifeBuoy size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-bold">{item.question}</p>
                    <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide nb-muted">
                      {item.userName || item.userEmail || "Employee"}
                      {item.department ? ` · ${item.department}` : ""} · {relativeTime(item.createdAt)}
                    </p>
                  </div>
                  <Badge tone={item.notified ? "cyan" : "yellow"}>{item.notified ? "Notified" : "Open"}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="display text-lg font-black">Quick actions</h2>
              <Activity size={18} className="nb-muted" />
            </div>
            <div className="mt-3 grid gap-2">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="group flex items-center gap-2.5 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2.5 transition-all hover:-translate-y-0.5 hover:border-[var(--border)] hover:shadow-[3px_3px_0_var(--shadow-color)]"
                  >
                    <span className={`grid h-8 w-8 place-items-center rounded-lg border-2 border-[var(--border)] ${
                      action.tone === "violet" ? "bg-[var(--violet)] text-white" : action.tone === "cyan" ? "bg-[var(--cyan)]" : action.tone === "lime" ? "bg-[var(--lime)]" : "bg-[var(--yellow)]"
                    }`}>
                      <Icon size={14} />
                    </span>
                    <span className="flex-1 text-xs font-extrabold">{action.label}</span>
                    <ArrowRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                );
              })}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="display text-lg font-black">Document status</h2>
              <BookOpenCheck size={18} className="nb-muted" />
            </div>
            {statusBreakdown.length === 0 ? (
              <p className="mt-2 text-xs font-semibold nb-muted">Upload a handbook to see pipeline status.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {statusBreakdown.map((item) => (
                  <div key={item.status}>
                    <div className="flex items-center justify-between text-[0.62rem] font-black uppercase tracking-wide">
                      <span>{item.status}</span>
                      <span>{item.count}</span>
                    </div>
                    <ProgressBar
                      value={totalStatus ? (item.count / totalStatus) * 100 : 0}
                      tone={
                        item.status === "indexed"
                          ? "var(--lime)"
                          : item.status === "failed"
                            ? "var(--danger)"
                            : item.status === "processing"
                              ? "var(--cyan)"
                              : "var(--yellow)"
                      }
                      className="mt-1 !h-2"
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="flex items-center gap-3 p-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--violet)] text-white">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold">Security controls active</p>
              <p className="text-[0.65rem] font-medium nb-muted">Server-side RBAC, ACL retrieval, audit logging.</p>
              <Link to="/admin/security" className="text-[0.62rem] font-black uppercase tracking-wide text-[var(--violet)] hover:underline">
                Review settings
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg font-black">Most asked questions</h2>
            <BarChart3 size={18} className="nb-muted" />
          </div>
          {(analytics?.topQuestions || []).length === 0 ? (
            <p className="mt-2 text-xs font-semibold nb-muted">Questions will appear after employees use the assistant.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {analytics.topQuestions.map((item, index) => (
                <div key={item.question} className="flex items-start gap-2.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-[var(--border)] bg-[var(--surface-2)] text-[0.58rem] font-black">
                    {index + 1}
                  </span>
                  <p className="line-clamp-2 flex-1 text-xs font-bold">{item.question}</p>
                  <Badge tone="surface">{item.count}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="display text-lg font-black">Top categories in answers</h2>
            <GitBranch size={18} className="nb-muted" />
          </div>
          {(analytics?.mostSearchedCategories || []).length === 0 ? (
            <p className="mt-2 text-xs font-semibold nb-muted">Category usage appears once answers are cited.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {analytics.mostSearchedCategories.map((item) => (
                <div key={item.category} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs font-bold">{item.category}</span>
                  <div className="w-24">
                    <ProgressBar
                      value={(item.count / Math.max(1, analytics.mostSearchedCategories[0].count)) * 100}
                      tone="var(--cyan)"
                      className="!h-2"
                    />
                  </div>
                  <span className="w-6 text-right text-[0.62rem] font-black">{item.count}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

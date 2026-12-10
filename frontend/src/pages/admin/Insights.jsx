import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, LifeBuoy, Percent, TrendingUp } from "lucide-react";
import { api } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { BarChart, LineChart } from "../../components/Charts";
import {
  Badge,
  Card,
  ErrorState,
  PageHeader,
  Spinner,
  StatCard,
  cn,
} from "../../components/ui";
import AdminUnanswered from "./Unanswered";

const TABS = [
  { key: "issues", label: "Issues", icon: LifeBuoy },
  { key: "monthly", label: "Monthly accuracy", icon: BarChart3 },
];

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthLabel(value) {
  const text = String(value || "");
  const parts = text.split("-");
  if (parts.length >= 2) {
    const month = Number(parts[1]) - 1;
    if (month >= 0 && month < 12) {
      return `${MONTH_LABELS[month]}${parts[0] ? ` '${parts[0].slice(2)}` : ""}`;
    }
  }
  return text || "—";
}

export default function AdminInsights() {
  const [tab, setTab] = useState("issues");
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setAnalytics(await api("/api/admin/analytics"));
    } catch (caught) {
      setError(caught.message || "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const monthly = useMemo(() => analytics?.monthly || [], [analytics]);

  const chartData = useMemo(
    () =>
      monthly.map((item) => ({
        label: monthLabel(item.month),
        answered: Number(item.answered) || 0,
        unanswered: Number(item.unanswered) || 0,
      })),
    [monthly],
  );

  const rateData = useMemo(
    () => monthly.map((item) => ({ label: monthLabel(item.month), value: Number(item.answerRate) || 0 })),
    [monthly],
  );

  const totals = analytics?.totals || {};
  const answerRate = Number(totals.answerRate) || 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Admin insights"
        title="Issues & monthly accuracy"
        description="Review the questions Sentinel could not answer and track how answer accuracy moves month over month. Unanswered questions are intimated to admins automatically."
        actions={<Badge tone="surface">{formatNumber(monthly.length)} months tracked</Badge>}
      />

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-2 text-[0.66rem] font-black uppercase tracking-wide transition-colors",
                active
                  ? "border-[var(--border)] bg-[var(--violet)] text-white"
                  : "border-[var(--border-soft)] bg-[var(--surface-2)] hover:border-[var(--border)]",
              )}
            >
              <Icon size={13} /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === "issues" ? (
        <AdminUnanswered />
      ) : loading ? (
        <Card className="grid place-items-center p-10">
          <Spinner label="Loading monthly analytics" />
        </Card>
      ) : error ? (
        <ErrorState title="Analytics unavailable" description={error} onRetry={load} />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <StatCard label="Answer accuracy" value={`${answerRate.toFixed(1)}%`} sub="Across the last 30 days" icon={Percent} tone="lime" />
            <StatCard label="Questions answered" value={formatNumber(totals.answered || 0)} sub={`${formatNumber(totals.total || 0)} total asked`} icon={TrendingUp} tone="cyan" />
            <StatCard label="Unanswered gaps" value={formatNumber(totals.unanswered || 0)} sub="Auto-intimated to admins" icon={LifeBuoy} tone="yellow" />
          </div>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] nb-muted">Last 6 months</p>
                <h2 className="display text-lg font-black">Answered vs. unanswered</h2>
              </div>
              <Badge tone="violet">Monthly</Badge>
            </div>
            <div className="mt-3">
              <BarChart
                data={chartData}
                height={220}
                series={[
                  { key: "answered", label: "Answered", color: "var(--lime)" },
                  { key: "unanswered", label: "Unanswered", color: "var(--yellow)" },
                ]}
              />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] nb-muted">Accuracy trend</p>
                <h2 className="display text-lg font-black">Monthly answer rate</h2>
              </div>
              <Badge tone="cyan">{answerRate.toFixed(1)}% now</Badge>
            </div>
            <div className="mt-3">
              <LineChart data={rateData} height={190} color="var(--violet)" />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="grid grid-cols-4 gap-1 border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] px-2 py-2.5 text-[0.52rem] font-black uppercase tracking-[0.08em] nb-muted sm:gap-2 sm:px-4 sm:text-[0.56rem] sm:tracking-[0.14em]">
              <span>Month</span>
              <span className="text-right">Asked</span>
              <span className="text-right">Answered</span>
              <span className="text-right">Accuracy</span>
            </div>
            {monthly.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs font-bold nb-muted">No monthly activity recorded yet.</p>
            ) : (
              monthly.map((item) => (
                <div
                  key={item.month}
                  className="grid grid-cols-4 gap-1 border-b border-[var(--border-soft)] px-2 py-2.5 text-[0.68rem] font-bold last:border-b-0 sm:gap-2 sm:px-4 sm:text-xs"
                >
                  <span>{monthLabel(item.month)}</span>
                  <span className="text-right">{formatNumber(item.total || 0)}</span>
                  <span className="text-right">{formatNumber(item.answered || 0)}</span>
                  <span className="text-right text-[var(--violet)]">{Number(item.answerRate || 0).toFixed(1)}%</span>
                </div>
              ))
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

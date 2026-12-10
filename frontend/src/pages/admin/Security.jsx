import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileLock2,
  Lock,
  Save,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  UploadCloud,
  UserCheck,
} from "lucide-react";
import { api } from "../../lib/api";
import { formatDateTime, formatNumber } from "../../lib/format";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Spinner,
  Toggle,
} from "../../components/ui";

const DEFAULTS = {
  retentionDays: 365,
  allowEmployeeUpload: false,
  ocrEnabled: true,
  minRelevance: 0.12,
};

export default function AdminSecurity() {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api("/api/admin/settings");
      setSettings(data);
      setForm({
        retentionDays: data.retentionDays ?? DEFAULTS.retentionDays,
        allowEmployeeUpload: Boolean(data.allowEmployeeUpload),
        ocrEnabled: Boolean(data.ocrEnabled),
        minRelevance: Number(data.minRelevance ?? DEFAULTS.minRelevance),
      });
    } catch (caught) {
      setError(caught.message || "Could not load security settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const dirty = useMemo(() => {
    if (!settings) return false;
    return (
      Number(form.retentionDays) !== Number(settings.retentionDays ?? DEFAULTS.retentionDays) ||
      Boolean(form.allowEmployeeUpload) !== Boolean(settings.allowEmployeeUpload) ||
      Boolean(form.ocrEnabled) !== Boolean(settings.ocrEnabled) ||
      Number(form.minRelevance) !== Number(settings.minRelevance ?? DEFAULTS.minRelevance)
    );
  }, [form, settings]);

  async function save() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: {
          retentionDays: Math.max(7, Math.min(3650, Math.round(Number(form.retentionDays) || DEFAULTS.retentionDays))),
          allowEmployeeUpload: Boolean(form.allowEmployeeUpload),
          ocrEnabled: Boolean(form.ocrEnabled),
          minRelevance: Math.max(0, Math.min(1, Number(form.minRelevance) || 0)),
        },
      });
      setNotice("Security settings saved. New queries use the updated threshold immediately.");
      await load();
      setTimeout(() => setNotice(""), 5000);
    } catch (caught) {
      setError(caught.message || "Could not save security settings.");
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    if (!settings) return;
    setForm({
      retentionDays: settings.retentionDays ?? DEFAULTS.retentionDays,
      allowEmployeeUpload: Boolean(settings.allowEmployeeUpload),
      ocrEnabled: Boolean(settings.ocrEnabled),
      minRelevance: Number(settings.minRelevance ?? DEFAULTS.minRelevance),
    });
    setError("");
  }

  if (loading && !settings) {
    return <div className="grid min-h-[50vh] place-items-center"><Spinner label="Loading security settings" /></div>;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Governance"
        title="Security settings"
        description="Runtime guardrails for retrieval, retention, ingestion, and employee uploads. Changes are applied immediately and recorded in the audit trail."
        actions={<Badge tone={dirty ? "yellow" : "lime"}>{dirty ? "Unsaved changes" : "All changes saved"}</Badge>}
      />

      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/20 px-3 py-2 text-xs font-bold">
          <CheckCircle2 size={14} /> {notice}
        </div>
      ) : null}
      {error ? <ErrorState title="Settings error" description={error} onRetry={load} /> : null}

      <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--violet)] text-white">
                <SlidersHorizontal size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="display text-lg font-black">Retrieval relevance threshold</h2>
                  <Badge tone="violet">{Number(form.minRelevance).toFixed(2)}</Badge>
                </div>
                <p className="mt-0.5 text-[0.68rem] font-medium nb-muted">
                  Chunks scoring below this cosine similarity are discarded before the answer is generated. Raise it to reduce
                  speculation, lower it to answer more questions from weaker matches.
                </p>
                <div className="mt-3">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={form.minRelevance}
                    onChange={(event) => setForm((current) => ({ ...current, minRelevance: Number(event.target.value) }))}
                    className="w-full accent-[var(--violet)]"
                    aria-label="Minimum relevance threshold"
                  />
                  <div className="mt-1 flex justify-between text-[0.58rem] font-black uppercase tracking-wide nb-muted">
                    <span>Broader recall · 0.00</span>
                    <span>Stricter precision · 1.00</span>
                  </div>
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                  {[
                    ["0.00 – 0.10", "High recall, more noise"],
                    ["0.10 – 0.25", "Balanced default"],
                    ["0.25 – 0.50", "Strict, more unanswered"],
                  ].map(([range, label]) => (
                    <div key={range} className="rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-2 py-1.5">
                      <p className="text-[0.58rem] font-black">{range}</p>
                      <p className="text-[0.54rem] font-semibold nb-muted">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--cyan)]">
                <Timer size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="display text-lg font-black">Conversation retention</h2>
                <p className="mt-0.5 text-[0.68rem] font-medium nb-muted">
                  Number of days employee conversations and query history are kept before cleanup. Minimum 7 days, maximum 3650.
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Field label="Retention window" hint="Days">
                    <Input
                      type="number"
                      min={7}
                      max={3650}
                      value={form.retentionDays}
                      onChange={(event) => setForm((current) => ({ ...current, retentionDays: event.target.value }))}
                      className="!w-32"
                    />
                  </Field>
                  <div className="flex gap-1.5 pb-1">
                    {[30, 90, 365].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setForm((current) => ({ ...current, retentionDays: preset }))}
                        className="rounded-md border-2 border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[0.6rem] font-black hover:bg-[var(--surface-3)]"
                      >
                        {preset}d
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-1 text-[0.58rem] font-semibold nb-muted">
                  Currently {formatNumber(Number(form.retentionDays) || 0)} days
                  {Number(form.retentionDays) > 365 ? " · long retention" : ""}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--yellow)]">
                <UploadCloud size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="display text-lg font-black">Employee document uploads</h2>
                <p className="mt-0.5 text-[0.68rem] font-medium nb-muted">
                  Allow employees to add PDFs to the shared handbook library. When disabled, only admins can publish documents.
                </p>
                <div className="mt-2 rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <Toggle
                    checked={Boolean(form.allowEmployeeUpload)}
                    onChange={(value) => setForm((current) => ({ ...current, allowEmployeeUpload: value }))}
                    label="Allow employee uploads"
                    description={form.allowEmployeeUpload ? "Employees can upload; new documents default to employee-visible ACL." : "Restricted to admins. Recommended for controlled policy content."}
                  />
                </div>
                {form.allowEmployeeUpload ? (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border-2 border-[var(--magenta)] bg-[var(--magenta)]/10 p-2">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    <p className="text-[0.62rem] font-bold leading-relaxed">
                      Employee uploads widen the ingestion surface. Review department scopes and document ACLs regularly.
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--lime)]">
                <ScanText size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="display text-lg font-black">Scanned PDF text extraction</h2>
                <p className="mt-0.5 text-[0.68rem] font-medium nb-muted">
                  Use OCR fallback for scanned pages that contain no embedded text layer. Slower, but recovers content from image-only PDFs.
                </p>
                <div className="mt-2 rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <Toggle
                    checked={Boolean(form.ocrEnabled)}
                    onChange={(value) => setForm((current) => ({ ...current, ocrEnabled: value }))}
                    label="Enable OCR fallback"
                    description={form.ocrEnabled ? "Pages without selectable text are processed with OCR." : "Only embedded text is indexed. Scanned pages may be skipped."}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="text-[0.6rem] font-semibold nb-muted">
              {settings?.updatedAt ? (
                <>Last updated {formatDateTime(settings.updatedAt)}{settings?.updatedBy ? ` by ${settings.updatedBy}` : ""}.</>
              ) : (
                "Using environment defaults. Saving stores overrides in MongoDB."
              )}
            </div>
            <div className="flex gap-2">
              <Button onClick={reset} disabled={!dirty || saving}>Discard</Button>
              <Button variant="primary" icon={Save} onClick={save} loading={saving} disabled={!dirty}>Save settings</Button>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} />
              <h2 className="display text-lg font-black">Enforced controls</h2>
            </div>
            <p className="mt-0.5 text-[0.64rem] font-semibold nb-muted">Always-on protections, not configurable from the UI.</p>
            <div className="mt-3 space-y-2">
              {[
                ["Firebase ID token verification", "Every API call verifies the bearer token server-side before role checks.", Lock],
                ["Server-authoritative RBAC", "Roles come from MongoDB; client-supplied roles are ignored.", UserCheck],
                ["ACL-filtered retrieval", "Chroma queries apply employee/admin ACL filters before matching chunks.", FileLock2],
                ["Department scoping", "Employee retrieval is limited to ALL plus their own department.", Database],
                ["Audit logging", "Role, document, security, and knowledge-gap actions are written to audit_logs.", ShieldCheck],
                ["Private file access", "PDFs are streamed only after ownership and ACL checks.", FileLock2],
              ].map(([title, text, Icon]) => (
                <div key={title} className="flex items-start gap-2 rounded-lg border-2 border-[var(--border-soft)] bg-[var(--surface-2)] p-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border-2 border-[var(--border)] bg-[var(--lime)]">
                    <Icon size={10} />
                  </span>
                  <div>
                    <p className="text-[0.64rem] font-black">{title}</p>
                    <p className="text-[0.58rem] font-medium leading-relaxed nb-muted">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="display text-lg font-black">Operational guidance</h2>
            <ul className="mt-2 space-y-1.5 text-[0.64rem] font-medium leading-relaxed nb-muted">
              <li>Keep employee uploads disabled unless your policy allows user-contributed content.</li>
              <li>Set the threshold between 0.10 and 0.25 for the best balance of recall and groundedness.</li>
              <li>Review unresolved knowledge-gap queries before turning down the threshold.</li>
              <li>Retain conversations only as long as required by your data-retention policy.</li>
            </ul>
            <div className="mt-3 flex items-center gap-1.5">
              <Badge tone="surface">Admin only</Badge>
              <Badge tone="surface">Audited</Badge>
              <Badge tone="surface">Server enforced</Badge>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

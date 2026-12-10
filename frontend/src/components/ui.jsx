import React, { useEffect } from "react";
import { AlertCircle, Inbox, Loader2, X } from "lucide-react";
import { initials } from "../lib/format";

export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

const BUTTON_VARIANTS = {
  default: "",
  primary: "nb-btn-primary",
  accent: "nb-btn-accent",
  cyan: "nb-btn-cyan",
  magenta: "nb-btn-magenta",
  danger: "nb-btn-danger",
  ghost: "nb-btn-ghost",
};

const BUTTON_SIZES = {
  sm: "!px-3 !py-1.5 !text-[0.66rem] !rounded-lg",
  md: "",
  lg: "!px-6 !py-3.5 !text-[0.84rem]",
  icon: "!p-2.5",
};

export function Button({
  variant = "default",
  size = "md",
  loading = false,
  icon: Icon,
  className,
  children,
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={cn("nb-btn", BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  );
}

const TONES = {
  default: "",
  violet: "bg-[var(--violet)] text-white",
  lime: "bg-[var(--lime)] text-[#111]",
  cyan: "bg-[var(--cyan)] text-[#111]",
  magenta: "bg-[var(--magenta)] text-[#111]",
  yellow: "bg-[var(--yellow)] text-[#111]",
  danger: "bg-[var(--danger)] text-white",
  surface: "bg-[var(--surface-2)]",
};

export function Card({ tone = "default", className, children, ...props }) {
  return (
    <div className={cn("nb-card", TONES[tone], className)} {...props}>
      {children}
    </div>
  );
}

export function Badge({ tone = "default", className, children }) {
  return <span className={cn("nb-chip", TONES[tone], className)}>{children}</span>;
}

export function Field({ label, hint, error, required, children, className }) {
  return (
    <label className={cn("block", className)}>
      {label ? (
        <span className="nb-label">
          {label}
          {required ? <span className="text-[var(--danger)]"> *</span> : null}
        </span>
      ) : null}
      {children}
      {hint && !error ? <span className="mt-1 block text-xs font-medium nb-muted">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs font-bold text-[var(--danger)]">{error}</span> : null}
    </label>
  );
}

export function Input({ className, ...props }) {
  return <input className={cn("nb-input", className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn("nb-select", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn("nb-textarea", className)} {...props} />;
}

export function Spinner({ label = "Loading", className }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm font-bold nb-muted", className)}>
      <Loader2 size={16} className="animate-spin" />
      {label ? <span>{label}</span> : null}
    </span>
  );
}

export function FullScreenLoader({ label = "Preparing your workspace…" }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--bg)] px-6">
      <div className="nb-grid-bg absolute inset-0 opacity-40" />
      <div className="relative w-full max-w-md rounded-3xl border-[3px] border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow)]">
        <div className="flex items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--lime)]">
            <img src="/logo.svg" alt="Sentinel" className="h-10 w-10" />
            <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-[var(--border)] bg-[var(--cyan)] animate-pulse" />
          </div>
          <div className="min-w-0">
            <p className="text-[0.58rem] font-black uppercase tracking-[0.2em] nb-muted">Sentinel AI</p>
            <p className="display mt-1 text-xl font-black leading-tight">{label}</p>
            <p className="mt-1 text-xs font-semibold nb-muted">Verifying session and loading secure workspace.</p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <div className="h-2.5 overflow-hidden rounded-full border-2 border-[var(--border)] bg-[var(--surface-2)]">
            <div className="h-full w-1/2 rounded-full bg-[var(--violet)] animate-[pulse_1.2s_ease-in-out_infinite]" style={{ animationName: "nb-loadbar" }} />
          </div>
          <div className="flex items-center justify-between text-[0.58rem] font-black uppercase tracking-[0.14em] nb-muted">
            <span className="inline-flex items-center gap-1.5"><Loader2 size={11} className="animate-spin" /> Loading</span>
            <span>Please wait</span>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {["Checking account & permissions", "Connecting to knowledge services", "Opening your dashboard"].map((step, index) => (
            <div key={step} className="flex items-center gap-2.5 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-3 py-2">
              <span className={cn(
                "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-[var(--border)] text-[0.55rem] font-black",
                index === 0 ? "bg-[var(--lime)] text-[#111]" : "bg-[var(--surface)] text-[var(--ink-soft)]",
              )}>
                {index === 0 ? "✓" : index + 1}
              </span>
              <span className="text-[0.68rem] font-bold">{step}</span>
              {index === 0 ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--lime)]" /> : <Loader2 size={12} className="ml-auto animate-spin nb-muted" />}
            </div>
          ))}
        </div>
      </div>
      <style>{`@keyframes nb-loadbar{0%{transform:translateX(-120%)}100%{transform:translateX(260%)}}`}</style>
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", description, onRetry }) {
  return (
    <div className="nb-card flex flex-col items-center gap-3 px-6 py-10 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--danger)] text-white">
        <AlertCircle size={22} />
      </div>
      <h3 className="display text-lg font-black">{title}</h3>
      {description ? <p className="max-w-md text-sm font-medium nb-muted">{description}</p> : null}
      {onRetry ? (
        <Button size="sm" onClick={onRetry} className="mt-2">
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = "Nothing here yet", description, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-soft)] px-6 py-10 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border-[3px] border-[var(--border)] bg-[var(--surface-2)]">
        <Icon size={22} />
      </div>
      <h3 className="display text-lg font-black">{title}</h3>
      {description ? <p className="max-w-md text-sm font-medium nb-muted">{description}</p> : null}
      {action}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions, className }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div>
        {eyebrow ? (
          <p className="mb-1 text-[0.68rem] font-black uppercase tracking-[0.22em] text-[var(--violet)]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="display text-2xl font-black sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm font-medium nb-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({ label, value, sub, icon: Icon, tone = "violet", className }) {
  const iconTone = TONES[tone] || TONES.violet;
  return (
    <div className={cn("nb-card-sm relative overflow-hidden p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] nb-muted">{label}</p>
          <p className="display mt-1 text-xl font-black leading-none sm:text-2xl">{value}</p>
          {sub ? <p className="mt-2 text-xs font-semibold nb-muted">{sub}</p> : null}
        </div>
        {Icon ? (
          <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)]", iconTone)}>
            <Icon size={18} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ProgressBar({ value = 0, tone = "var(--violet)", className }) {
  const width = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div className={cn("h-3 w-full overflow-hidden rounded-full border-2 border-[var(--border)] bg-[var(--surface-2)]", className)}>
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${width}%`, background: tone }}
      />
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        {label ? <p className="text-sm font-extrabold">{label}</p> : null}
        {description ? <p className="text-xs font-medium nb-muted">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-8 w-14 shrink-0 rounded-full border-[3px] border-[var(--border)] transition-colors",
          checked ? "bg-[var(--lime)]" : "bg-[var(--surface-3)]",
          disabled && "opacity-50",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] transition-all",
            checked ? "left-[1.55rem]" : "left-0.5",
          )}
        />
      </button>
    </div>
  );
}

export function Avatar({ name, email, size = "md", className }) {
  const sizes = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-lg",
  };
  return (
    <div
      className={cn(
        "grid shrink-0 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--lime)] font-black text-[#111]",
        sizes[size],
        className,
      )}
    >
      {initials(name, email)}
    </div>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = "md", panelStyle }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        className={cn("nb-card nb-fade-up flex max-h-[92vh] w-full flex-col overflow-hidden", widths[size])}
        style={panelStyle}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b-[3px] border-[var(--border)] p-4 sm:p-5">
          <div>
            <h2 className="display text-xl font-black">{title}</h2>
            {description ? <p className="mt-1 text-sm font-medium nb-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border-[3px] border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--danger)] hover:text-white"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>
        <div className="nb-scroll flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer ? <div className="border-t-[3px] border-[var(--border)] bg-[var(--surface-2)] p-4">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "danger",
  loading,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button size="sm" variant={tone} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-sm font-medium nb-muted">{description}</p>
    </Modal>
  );
}

const STATUS_TONES = {
  indexed: "lime",
  processing: "cyan",
  queued: "yellow",
  failed: "danger",
  active: "lime",
  inactive: "surface",
  open: "yellow",
  resolved: "lime",
  answered: "lime",
  unanswered: "danger",
  paged: "cyan",
};

export function StatusBadge({ status }) {
  const normalized = String(status || "").toLowerCase();
  return <Badge tone={STATUS_TONES[normalized] || "surface"}>{normalized || "unknown"}</Badge>;
}

import React from "react";
import { cn } from "./ui";

export function MiniBars({ data = [], height = 160, valueFormatter = (value) => value, className }) {
  const max = Math.max(1, ...data.map((item) => Number(item.value) || 0));
  return (
    <div className={cn("flex items-end gap-1.5", className)} style={{ height }}>
      {data.length === 0 ? (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold nb-muted">
          No data yet
        </div>
      ) : (
        data.map((item, index) => {
          const value = Number(item.value) || 0;
          return (
            <div key={`${item.label}-${index}`} className="group flex h-full flex-1 flex-col justify-end gap-1">
              <div className="relative flex flex-1 items-end">
                <div
                  className="w-full rounded-t-md border-2 border-[var(--border)] bg-[var(--violet)] transition-all group-hover:bg-[var(--cyan)]"
                  style={{ height: `${Math.max(3, (value / max) * 100)}%` }}
                  title={`${item.label}: ${valueFormatter(value)}`}
                />
              </div>
              <span className="truncate text-center text-[0.55rem] font-bold uppercase tracking-wide nb-muted">
                {item.label}
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}

export function BarChart({ data = [], series = [], height = 220, labelEvery = 1, className }) {
  const max = Math.max(
    1,
    ...data.flatMap((item) => series.map((entry) => Number(item[entry.key]) || 0)),
  );
  const showLabels = labelEvery > 1 ? labelEvery : data.length <= 7 ? 1 : 2;
  return (
    <div className={cn("w-full", className)}>
      <div className="relative" style={{ height }}>
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((line) => (
            <div key={line} className="border-t border-dashed border-[var(--border-soft)]" />
          ))}
        </div>
        <div className="relative flex h-full items-end gap-1.5">
          {data.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center text-xs font-bold nb-muted">
              No activity recorded yet
            </div>
          ) : (
            data.map((item, index) => (
              <div key={item.label || index} className="flex h-full flex-1 items-end justify-center gap-0.5">
                {series.map((entry) => {
                  const value = Number(item[entry.key]) || 0;
                  return (
                    <div
                      key={entry.key}
                      className="w-full max-w-[26px] rounded-t-md border-2 border-[var(--border)] transition-all hover:opacity-80"
                      style={{
                        height: `${Math.max(2, (value / max) * 100)}%`,
                        background: entry.color,
                      }}
                      title={`${item.label} · ${entry.label}: ${value}`}
                    />
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
      <div className="mt-2 flex gap-1.5">
        {data.map((item, index) => (
          <span
            key={`label-${item.label || index}`}
            className="flex-1 truncate text-center text-[0.5rem] font-bold uppercase tracking-wide nb-muted sm:text-[0.55rem]"
          >
            {index % showLabels === 0 ? item.label : ""}
          </span>
        ))}
      </div>
      {series.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          {series.map((entry) => (
            <span key={entry.key} className="inline-flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-wide nb-muted">
              <span
                className="h-3 w-3 rounded-sm border-2 border-[var(--border)]"
                style={{ background: entry.color }}
              />
              {entry.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DonutChart({ segments = [], size = 168, centerLabel, centerValue }) {
  const total = segments.reduce((sum, segment) => sum + (Number(segment.value) || 0), 0);
  let cursor = 0;
  const stops = segments.map((segment) => {
    const start = cursor;
    cursor += total > 0 ? ((Number(segment.value) || 0) / total) * 100 : 0;
    return `${segment.color} ${start}% ${cursor}%`;
  });
  const background =
    total > 0 ? `conic-gradient(${stops.join(", ")})` : "var(--surface-3)";
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div
        className="relative grid shrink-0 place-items-center rounded-full border-[3px] border-[var(--border)]"
        style={{ width: size, height: size, background }}
      >
        <div className="grid h-2/3 w-2/3 place-items-center rounded-full border-[3px] border-[var(--border)] bg-[var(--surface)] text-center">
          <div>
            <p className="display text-xl font-black leading-none">{centerValue ?? total}</p>
            {centerLabel ? (
              <p className="mt-1 text-[0.58rem] font-black uppercase tracking-[0.14em] nb-muted">
                {centerLabel}
              </p>
            ) : null}
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {segments.map((segment) => (
          <div key={segment.label} className="flex items-center gap-2 text-xs font-bold">
            <span
              className="h-3.5 w-3.5 rounded-sm border-2 border-[var(--border)]"
              style={{ background: segment.color }}
            />
            <span className="min-w-[80px]">{segment.label}</span>
            <span className="nb-muted">{segment.value ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineChart({ data = [], valueKey = "value", height = 180, color = "var(--violet)", labelEvery = 1 }) {
  const values = data.map((item) => Number(item[valueKey]) || 0);
  const max = Math.max(1, ...values);
  const hasData = values.length > 1;
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100;
      const y = 100 - (value / max) * 92 - 4;
      return `${x},${y}`;
    })
    .join(" ");
  const showLabels = labelEvery > 1 ? labelEvery : data.length <= 7 ? 1 : 2;
  return (
    <div className="w-full">
      <div className="relative w-full" style={{ height }}>
        {hasData ? (
          <svg className="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" role="img">
            <defs>
              <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.45" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={`0,100 ${points} 100,100`} fill="url(#lineFill)" />
            <polyline
              points={points}
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {values.map((value, index) => {
              const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100;
              const y = 100 - (value / max) * 92 - 4;
              return <circle key={index} cx={x} cy={y} r="1.6" fill={color} vectorEffect="non-scaling-stroke" />;
            })}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-xs font-bold nb-muted">
            Not enough data to draw a trend yet
          </div>
        )}
      </div>
      <div className="mt-2 flex gap-1">
        {data.map((item, index) => (
          <span
            key={`${item.label}-${index}`}
            className="flex-1 truncate text-center text-[0.5rem] font-bold uppercase tracking-wide nb-muted sm:text-[0.55rem]"
          >
            {index % showLabels === 0 ? item.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

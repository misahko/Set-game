function formatClock(ms) {
  const secs = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Countdown({
  ms,
  mode = "clock",
  urgentBelowMs = 0,
  prefix = null,
  variant = "neutral",
  testId,
  className = "",
}) {
  if (ms === null || ms === undefined) return null;

  if (mode === "seconds") {
    if (ms <= 0) return null;
    const secStr = `${(ms / 1000).toFixed(1)} с`;
    const variantClass =
      variant === "danger"
        ? "px-3.5 py-1 rounded-control bg-danger/15 border border-danger/30 text-red-400 text-xs font-black"
        : "px-3.5 py-1 rounded-control bg-surface-glass border border-edge text-white/60 text-xs font-semibold";

    return (
      <div
        data-testid={testId}
        className={`tabular-nums whitespace-nowrap ${variantClass} ${className}`}
      >
        {prefix ? `${prefix} ` : ""}
        {secStr}
      </div>
    );
  }

  const isUrgent = urgentBelowMs > 0 && ms < urgentBelowMs;

  return (
    <span
      data-testid={testId}
      className={`font-mono text-xl font-bold tabular-nums transition-colors ${
        isUrgent ? "text-urgent" : "text-white/60"
      } ${className}`}
    >
      {prefix ?? "⏱"} {formatClock(ms)}
    </span>
  );
}

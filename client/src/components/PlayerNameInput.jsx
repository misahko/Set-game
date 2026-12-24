export default function PlayerNameInput({
  value,
  onChange,
  compact = false,
  id,
}) {
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className={`${
          compact ? "text-xs" : "text-sm"
        } font-medium text-brand-muted tracking-wide`}
      >
        Твоє ім&apos;я
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Введи ім'я гравця…"
        maxLength={20}
        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-control bg-surface-elevated border border-edge-strong text-white text-sm placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-brand-soft focus:border-transparent transition-all duration-200"
      />
      {!value.trim() && (
        <p className="text-xs text-brand-muted/70">
          Введи ім&apos;я, щоб грати
        </p>
      )}
    </div>
  );
}
